#!/usr/bin/env python3
"""Index the functions of a C++ code base with libclang: the facts of the text.

For every function defined in the project's files, the index records what
Ariane needs to unfold it: its stable identifier (clang's USR, the same in every
translation unit), its name and qualified name, its file and lines, the comment
that precedes it (or its declaration), and the calls of its body in the order of
the text. Each call carries its position, the identifier of the function it
names, where that name is written (`at`, when it is not where the call starts),
and the conditions that guard it: the `if`, loops, `switch` and `?:`
around it, as written in the source. A call to `startTiming("...")` or
`endTiming("...")` also records its literal: the -time marker that opens or
closes a phase.

Nothing is inferred beyond what clang resolves. A call clang cannot resolve (a
call through a pointer, a dependent call in a template) is kept with no target.
A call to a virtual method names the declared method; the methods that override
it are found from the index (`overrides`), not chosen. A function named without
being called (passed as a pointer, to a thread for instance) is kept as a step
marked `reference`: the text says it will be called, not when. A member call
on the object itself (`f()` or `this->f()`) is marked `self`, and the index
lists the classes with their bases: with them, a virtual call on the object
itself is resolved once the class of the object is known.

The declarations, too: each class of the project with its place, its
comment, its bases, its fields (name, type as written, line; the class of the
type when it is one of the project) and the methods it declares; the global
variables (`gGlobal`; the declaration that carries the comment, else the
definition); the typedefs, the enumerations with their constants, the macros.

And the names (ariane-code/2): every name of every file of the project that
libclang resolves to one of these, or to a function, a field, a local variable
or a parameter, with where it is written and what it names. The whole tree of
each file is walked: every cursor that names a declaration (a reference, a
call, a macro expanded, a declaration itself), kept when the identifier written
where it stands is the name of that declaration (a constructor: the name of its
class). The name of a class in the call of its constructor (`Foo(x)`, `new
Foo(x)`) names the class; the call itself is a step. A name of an instance of
a template (`P<AudioType>`, `max<int>`) names the template, whose text is the
one written. A field of an instance of a class template names the field of the template.
Where two cursors stand at one place, the innermost one is the name. A name
given to a macro (`TWICE(n)`) is where it is written, though clang places its
cursor at the macro. In the body of a macro, the name of a macro names it (its
last definition, as clang_annotateTokens has it); another name has no cursor
there, each use of the macro may resolve it otherwise. A name in a branch of
`#if` that the compilation did not keep has no cursor.
Each is marked `write` when the text assigns it: the left of an `=`
or of a compound assignment, the operand of `++` or `--`, or the base of a
`[]` assigned so. A method called on a field is a use, not a write: the text
does not say what the method changes.

And the branches of `#if` that no unit kept (`skipped`): for each file, the line of the directive that
opens the branch and the line of the one that closes it. A branch that one unit keeps and another does not
is kept; so is one where a name was resolved (a file included several times, each time otherwise).

  codeindex.py --compile-commands build/compile_commands.json --root FAUST_ROOT \
               --project compiler/ --out index.json [--jobs 4]

The translation units are parsed in parallel. What several units show is kept once, from the first of them that has no error:
an error hides names, and changes the types of the functions around it. When all of them have errors (a library that is not
there), a function comes from the first, and a name of a file is kept as soon as one of them resolves it.
"""

import argparse
import json
import multiprocessing
import os
import re
import shlex
import sys
import time
from collections import defaultdict

import clang.cindex as ci

# The macros too; and a header that is not there does not stop clang (CXTranslationUnit_KeepGoing): otherwise it gives up the
# templates, and with them most of the names that follow.
WHOLE = ci.TranslationUnit.PARSE_DETAILED_PROCESSING_RECORD | 0x200
LIBCLANG = os.environ.get("ARIANE_LIBCLANG", "/usr/lib/llvm-18/lib/libclang.so.1")
RESOURCE_INCLUDE = os.environ.get("ARIANE_CLANG_RESOURCE", "/usr/lib/llvm-18/lib/clang/18/include")

K = ci.CursorKind
FUNCTION_KINDS = {K.FUNCTION_DECL, K.CXX_METHOD, K.CONSTRUCTOR, K.DESTRUCTOR,
                  K.CONVERSION_FUNCTION, K.FUNCTION_TEMPLATE}
CONTAINER_KINDS = {K.NAMESPACE, K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.UNION_DECL,
                   K.CLASS_TEMPLATE_PARTIAL_SPECIALIZATION, K.LINKAGE_SPEC, K.UNEXPOSED_DECL}
LOOP_KINDS = {K.FOR_STMT, K.WHILE_STMT, K.CXX_FOR_RANGE_STMT}
LOCAL_CLASS_KINDS = {K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.UNION_DECL}
CLASS_KINDS = {K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.CLASS_TEMPLATE_PARTIAL_SPECIALIZATION, K.UNION_DECL}
TYPEDEF_KINDS = {K.TYPEDEF_DECL, K.TYPE_ALIAS_DECL, K.TYPE_ALIAS_TEMPLATE_DECL}
SCOPE_KINDS = {K.NAMESPACE, K.TRANSLATION_UNIT, K.LINKAGE_SPEC, K.UNEXPOSED_DECL}

# Set in each worker.
_overridden = None
ROOT = None
PROJECT = None
_sources = {}
_named = set()      # the files whose names this worker has taken already


def source_of(path):
    """The bytes of a source file, cached per worker."""
    if path not in _sources:
        try:
            with open(path, "rb") as fh:
                _sources[path] = fh.read()
        except OSError:
            _sources[path] = b""
    return _sources[path]


def text(cursor_or_extent_start, end, path):
    """The source text between two offsets of a file, on one line."""
    raw = source_of(path)[cursor_or_extent_start:end].decode("utf-8", "replace")
    return " ".join(raw.split())


def in_project(cursor):
    f = cursor.location.file
    return f is not None and os.path.realpath(f.name).startswith(PROJECT)


def rel(path):
    return os.path.relpath(os.path.realpath(path), ROOT)


def usr_of(c):
    """The identifier of a declaration: the USR of clang. A `main` has its file too: a project
    may have several programs, and clang gives the same USR to the main of each."""
    usr = c.get_usr()
    if usr == "c:@F@main" or usr.startswith("c:@F@main#"):
        f = c.location.file
        return usr + "@" + rel(f.name) if f is not None else usr
    return usr


def qualified(cursor):
    parts = []
    c = cursor.semantic_parent
    while c is not None and c.kind != K.TRANSLATION_UNIT:
        if c.spelling:
            parts.append(c.spelling)
        c = c.semantic_parent
    return "::".join(reversed(parts + [])) + ("::" if parts else "") + cursor.spelling


def comment_of(cursor):
    """The comment that libclang gives to a declaration, and where it begins (a file and a
    line): it may be the one of another declaration of the same thing."""
    try:
        raw = cursor.raw_comment
    except Exception:
        return {}
    if not raw:
        return {}
    range_of = ci.conf.lib.clang_Cursor_getCommentRange         # the Python bindings do not declare it
    range_of.argtypes, range_of.restype = [ci.Cursor], ci.SourceRange
    start = range_of(cursor).start
    return {"comment": raw, "comment_at": [rel(start.file.name), start.line]} if start.file else {"comment": raw}


def guard_texts(stmt, child_index, children, path):
    """The guard that `stmt` puts on its child number `child_index`, or None."""
    kind = stmt.kind
    s0 = stmt.extent.start.offset
    if kind == K.IF_STMT:
        # Children: [init], [condition variable], condition, then, [else].
        has_else = len(children) >= 3 and "else" in text(children[-2].extent.end.offset,
                                                          children[-1].extent.start.offset, path).split()
        then_i = len(children) - 2 if has_else else len(children) - 1
        head = text(s0, children[then_i].extent.start.offset, path)
        if child_index == then_i:
            return head
        if has_else and child_index == len(children) - 1:
            return "else de " + head
        return None
    if kind in LOOP_KINDS:
        if child_index == len(children) - 1:
            return text(s0, children[-1].extent.start.offset, path)
        return None
    if kind == K.DO_STMT:
        if child_index == 0 and len(children) > 1:
            return "do … while (" + text(children[1].extent.start.offset, children[1].extent.end.offset, path) + ")"
        return None
    if kind == K.SWITCH_STMT:
        if child_index == len(children) - 1:
            return text(s0, children[-1].extent.start.offset, path)
        return None
    if kind == K.CASE_STMT:
        if child_index == len(children) - 1:
            return text(s0, children[-1].extent.start.offset, path)
        return None
    if kind == K.DEFAULT_STMT:
        return "default:"
    if kind == K.CONDITIONAL_OPERATOR and len(children) == 3:
        cond = text(children[0].extent.start.offset, children[0].extent.end.offset, path)
        if child_index == 1:
            return cond + " ?"
        if child_index == 2:
            return "non (" + cond + ") :"
        return None
    if kind == K.LAMBDA_EXPR:
        return "dans une lambda"
    if kind == K.CXX_CATCH_STMT and child_index == len(children) - 1:
        return text(s0, children[-1].extent.start.offset, path)
    return None


def marker_literal(call):
    """The string literal of startTiming("...") or endTiming("..."), if this call is one."""
    if call.spelling not in ("startTiming", "endTiming"):
        return None
    for c in call.walk_preorder():
        if c.kind == K.STRING_LITERAL:
            s = c.spelling
            return s[1:-1] if s.startswith('"') and s.endswith('"') else s
    return None


def type_class(t):
    """The class of the project a type is or points to (through pointers,
    references, typedefs), as its USR; None for any other type."""
    t = t.get_canonical()
    while t.kind in (ci.TypeKind.POINTER, ci.TypeKind.LVALUEREFERENCE, ci.TypeKind.RVALUEREFERENCE):
        t = t.get_pointee().get_canonical()
    d = t.get_declaration()
    if d is None or d.kind not in CLASS_KINDS or not in_project(d):
        return None
    d = d.get_definition() or d
    return usr_of(d)


def unwrap(c):
    while c is not None and c.kind in (K.UNEXPOSED_EXPR, K.PAREN_EXPR):
        c = next(iter(c.get_children()), None)
    return c


def written_by(node, path):
    """The reference a node assigns, as its position, or None: the left of `=` or
    of a compound assignment, the operand of `++`/`--`; through `[]`, its base."""
    children = list(node.get_children())
    if node.kind == K.COMPOUND_ASSIGNMENT_OPERATOR and children:
        target = children[0]
    elif node.kind == K.BINARY_OPERATOR and len(children) == 2:
        a, b = children[0].extent, children[1].extent
        if a.end.file is None or a.end.file.name != path or b.start.file is None or b.start.file.name != path:
            return None
        if text(a.end.offset, b.start.offset, path) != "=":
            return None
        target = children[0]
    elif node.kind == K.UNARY_OPERATOR and len(children) == 1:
        e, o = node.extent, children[0].extent
        if e.start.file is None or e.start.file.name != path:
            return None
        op = text(e.start.offset, o.start.offset, path) + text(o.end.offset, e.end.offset, path)
        if op not in ("++", "--"):
            return None
        target = children[0]
    else:
        return None
    target = unwrap(target)
    if target is not None and (target.kind == K.ARRAY_SUBSCRIPT_EXPR
                               or (target.kind == K.CALL_EXPR and target.spelling == "operator[]")):
        target = unwrap(next(iter(target.get_children()), None))
    if target is not None and target.kind in (K.MEMBER_REF_EXPR, K.DECL_REF_EXPR):
        return (target.location.line, target.location.column)
    return None


def calls_of(body, path, local_classes, written):
    """The calls of a function body, in the order of the text, with their guards.
    A class defined in the body is not part of it: its methods are functions of
    their own, run when the body calls them. It goes to `local_classes`. The
    positions of the names the body assigns go to `written`."""
    steps = []
    callees = set()     # the name expressions of the calls: references that are calls

    def mark_callee(call):
        """Find the expression that names the function of a call: record it, so it
        is not taken for a reference, and return its position, where the name is
        written (the call itself starts at its object: `x->f(...)` starts at x).
        For an operator it is not the first child: libclang visits the operands of
        an infix operator in source order."""
        target = call.referenced
        if target is None:
            return None
        for c in call.get_children():
            while c is not None and c.kind == K.UNEXPOSED_EXPR:
                c = next(iter(c.get_children()), None)
            if c is not None and c.kind in (K.DECL_REF_EXPR, K.MEMBER_REF_EXPR) and c.referenced == target:
                at = (c.location.line, c.location.column)
                callees.add(at)
                return at, c.kind == K.MEMBER_REF_EXPR and on_this(c)
        return None

    def on_this(member):
        """A member call on the object itself: `f()` or `this->f()`."""
        base = next(iter(member.get_children()), None)
        while base is not None and base.kind == K.UNEXPOSED_EXPR:
            base = next(iter(base.get_children()), None)
        return base is None or base.kind == K.CXX_THIS_EXPR

    def walk(node, guards):
        children = list(node.get_children())
        for i, child in enumerate(children):
            if child.kind in LOCAL_CLASS_KINDS:
                local_classes.append(child)
                continue
            g = guard_texts(node, i, children, path)
            inner = guards + [g] if g else guards
            w = written_by(child, path)
            if w:
                written.add(w)
            callee = mark_callee(child) if child.kind == K.CALL_EXPR else None
            at, self_call = callee if callee else (None, False)
            if (child.kind == K.DECL_REF_EXPR
                    and (child.location.line, child.location.column) not in callees):
                ref = child.referenced
                if ref is not None and ref.kind in FUNCTION_KINDS:
                    # A function passed as a value: called later, through a pointer.
                    step = {"name": child.spelling, "line": child.location.line,
                            "col": child.location.column, "target": usr_of(ref), "reference": True}
                    if inner:
                        step["guards"] = list(inner)
                    steps.append(step)
            if child.kind == K.CALL_EXPR and child.spelling:
                ref = child.referenced
                target = usr_of(ref) if ref is not None and ref.kind in FUNCTION_KINDS else None
                step = {
                    "name": child.spelling,
                    "line": child.location.line,
                    "col": child.location.column,
                    "target": target,
                }
                if at is not None and at != (step["line"], step["col"]):
                    step["at"] = list(at)
                if self_call:
                    step["self"] = True
                if inner:
                    step["guards"] = list(inner)
                if ref is not None and ref.kind == K.CXX_METHOD and ref.is_virtual_method():
                    step["virtual"] = True
                m = marker_literal(child)
                if m is not None:
                    step["marker" if child.spelling == "startTiming" else "marker_end"] = m
                steps.append(step)
            walk(child, inner)

    walk(body, [])
    steps.sort(key=lambda s: (s["line"], s["col"]))
    return steps


def function_record(cursor, local_classes, written):
    path = cursor.location.file.name
    body = next((c for c in cursor.get_children() if c.kind == K.COMPOUND_STMT), None)
    rec = {
        "usr": usr_of(cursor),
        "name": cursor.spelling,
        "qname": qualified(cursor),
        "kind": cursor.kind.name.lower(),
        "file": rel(path),
        "line": cursor.extent.start.line,
        "end": cursor.extent.end.line,
        "steps": calls_of(body, path, local_classes, written[os.path.realpath(path)]) if body is not None else [],
    }
    rec.update(comment_of(cursor))
    if cursor.kind == K.CXX_METHOD:
        if cursor.is_virtual_method():
            rec["virtual"] = True
        over = _overridden(cursor)
        if over:
            rec["overrides"] = over
    parent = cursor.semantic_parent
    if parent is not None and parent.kind in CLASS_KINDS:
        rec["class"] = usr_of(parent)
    return rec


def record_class(c, classes):
    """A class: its direct bases (what a virtual call needs to be resolved once
    the class of the object is known), its place, its comment, its fields and
    the methods it declares (where their names are written)."""
    if c.is_definition() and usr_of(c) not in classes:
        bases = [usr_of(b.referenced.get_definition() or b.referenced) for b in c.get_children()
                 if b.kind == K.CXX_BASE_SPECIFIER and b.referenced is not None]
        rec = {"qname": qualified(c), "bases": bases, "kind": c.kind.name.lower(),
               "file": rel(c.location.file.name), "line": c.extent.start.line, "end": c.extent.end.line,
               "fields": [], "methods": []}
        rec.update(comment_of(c))
        for f in c.get_children():
            if f.kind in FUNCTION_KINDS:
                rec["methods"].append({"usr": usr_of(f), "name": f.spelling, "line": f.location.line})
                continue
            if f.kind not in (K.FIELD_DECL, K.VAR_DECL):
                continue
            fd = {"usr": usr_of(f), "name": f.spelling, "type": f.type.spelling,
                  "line": f.location.line, "col": f.location.column}
            if f.kind == K.VAR_DECL:
                fd["static"] = True
            tc = type_class(f.type)
            if tc:
                fd["class"] = tc
            rec["fields"].append(fd)
        classes[usr_of(c)] = rec


def with_declared(functions, decl_comments):
    """A definition without a comment takes the one of its declaration. One whose unit does not
    show the declaration keeps its own, and has the other one beside it (`declared`)."""
    for usr, rec in functions.items():
        d = decl_comments.get(usr)
        if d and "comment" not in rec:
            rec.update(d)
        elif d and d["comment"] != rec["comment"]:
            rec["declared"] = d


def var_rank(rec):
    """Which declaration of a global variable is its definition for Ariane: the
    one that carries its comment, else its definition, else the first seen."""
    return ("comment" in rec, rec.get("definition", False))


def record_var(c, variables):
    """A global variable of the project: its declaration (lines), its type, the class of its type."""
    usr = usr_of(c)
    rec = {"name": c.spelling, "qname": qualified(c), "type": c.type.spelling,
           "file": rel(c.location.file.name), "line": c.extent.start.line, "end": c.extent.end.line}
    if c.is_definition():
        rec["definition"] = True
    tc = type_class(c.type)
    if tc:
        rec["class"] = tc
    rec.update(comment_of(c))
    if usr not in variables or var_rank(rec) > var_rank(variables[usr]):
        variables[usr] = rec


def record_decl(c, table, extra=None):
    """A typedef, an enumeration or a macro: its name, its place (its lines), its comment."""
    usr = usr_of(c)
    if usr in table:
        return
    rec = {"name": c.spelling, "qname": qualified(c) if c.kind != K.MACRO_DEFINITION else c.spelling,
           "file": rel(c.location.file.name), "line": c.extent.start.line, "end": c.extent.end.line}
    if c.kind != K.MACRO_DEFINITION:
        rec.update(comment_of(c))
    if extra:
        rec.update(extra)
    table[usr] = rec


def visit(cursor, out):
    for c in cursor.get_children():
        if not in_project(c):
            continue
        if c.kind in CLASS_KINDS:
            record_class(c, out["classes"])
        elif c.kind in TYPEDEF_KINDS:
            record_decl(c, out["typedefs"])
        elif c.kind == K.ENUM_DECL and c.is_definition():
            record_decl(c, out["enums"], {"constants": [{"usr": usr_of(k), "name": k.spelling, "line": k.location.line}
                                                        for k in c.get_children() if k.kind == K.ENUM_CONSTANT_DECL]})
        elif c.kind == K.MACRO_DEFINITION:
            record_decl(c, out["macros"])
        if c.kind == K.VAR_DECL and c.semantic_parent is not None and c.semantic_parent.kind in SCOPE_KINDS:
            record_var(c, out["variables"])     # not the definition of a static field, out of its class
        if c.kind in FUNCTION_KINDS:
            usr = usr_of(c)
            if c.is_definition():
                if usr not in out["functions"]:
                    local_classes = []
                    out["functions"][usr] = function_record(c, local_classes, out["written"])
                    for lc in local_classes:
                        record_class(lc, out["classes"])
                        visit(lc, out)
            else:
                com = comment_of(c)
                if com and usr not in out["decl_comments"]:
                    out["decl_comments"][usr] = com
        elif c.kind in CONTAINER_KINDS:
            visit(c, out)


# ---- the names ------------------------------------------------------------------------------

_template_of = None
_spelling = None


def spelled_at(loc):
    """Where the text of a location is written: (path, line, column, offset).
    For a name given to a macro, the place of the name, where libclang's own
    location (the expansion) is the place of the macro."""
    global _spelling
    from ctypes import POINTER, byref, c_uint
    if _spelling is None:
        lib = ci.conf.lib
        lib.clang_getSpellingLocation.argtypes = [ci.SourceLocation, POINTER(ci.c_object_p), POINTER(c_uint),
                                                  POINTER(c_uint), POINTER(c_uint)]
        lib.clang_getSpellingLocation.restype = None
        _spelling = lib
    f, line, col, off = ci.c_object_p(), c_uint(), c_uint(), c_uint()
    _spelling.clang_getSpellingLocation(loc, byref(f), byref(line), byref(col), byref(off))
    if not f:
        return None
    return ci.File(f).name, line.value, col.value, off.value


def template_of(r):
    """The template an implicit instance of a class or function template comes
    from (clang_getSpecializedCursorTemplate; it stands where the template, or
    its definition, is written: a method defined out of its class template
    stands at its definition), else the declaration itself (an explicit
    specialization, which has its own text)."""
    global _template_of
    if _template_of is None:
        lib = ci.conf.lib
        lib.clang_getSpecializedCursorTemplate.argtypes = [ci.Cursor]
        lib.clang_getSpecializedCursorTemplate.restype = ci.Cursor
        _template_of = lib.clang_getSpecializedCursorTemplate
    t = _template_of(r)
    if t is None or t.kind.is_invalid() or t == ci.conf.lib.clang_getNullCursor():
        return r
    t._tu = r._tu
    a = r.location
    if a.file is None:
        return r
    for c in (t, t.get_definition()):
        b = c.location if c is not None else None
        if b is not None and b.file is not None and (a.file.name, a.line, a.column) == (b.file.name, b.line, b.column):
            return t
    return r


def template_member(r):
    """A field, a static member, a type or a constant of an instance of a class
    template: the one of the template, where its name is written; else the
    declaration itself."""
    p = r.semantic_parent
    if r.kind == K.ENUM_CONSTANT_DECL and p is not None:
        e = template_member(p)
        return r if e == p else next((c for c in e.get_children() if c.spelling == r.spelling), r)
    if p is None or p.kind not in CLASS_KINDS:
        return r
    t = template_of(p)
    if t == p:
        return r
    for c in t.get_children():
        if c.kind == r.kind and c.spelling == r.spelling:
            return c
    return r


def in_body(c):
    """Declared in a function (a lambda included: in its operator())."""
    p = c.semantic_parent if c is not None else None
    return p is not None and p.kind in FUNCTION_KINDS


def entity(r, real):
    """What a declaration of the project is, for the names: (kind, key), or None.
    f a function or a method (its USR: the same for its declarations and its
    definition), c a class, t a typedef, e an enumeration, k one of its
    constants, v a global variable, m a field (a static one too), x a macro;
    l a local variable or parameter (or a typedef, an enumeration declared in a
    body), its key the line of its declaration in the same file. None for what
    is not one: a namespace, a template parameter, a label."""
    k = r.kind

    def local():
        f = r.location.file
        return ("l", r.location.line) if f is not None and os.path.realpath(f.name) == real else None
    if k in FUNCTION_KINDS:
        return "f", usr_of(r)
    if k in CLASS_KINDS:
        return "c", usr_of(r.get_definition() or r)
    if k == K.ENUM_DECL:
        return local() if in_body(r) else ("e", usr_of(r.get_definition() or r))
    if k == K.ENUM_CONSTANT_DECL:
        return local() if in_body(r.semantic_parent) else ("k", usr_of(r))
    if k in TYPEDEF_KINDS:
        return local() if in_body(r) else ("t", usr_of(r))
    if k == K.FIELD_DECL:
        return "m", usr_of(r)
    if k == K.VAR_DECL:
        p = r.semantic_parent
        if p is not None and p.kind in CLASS_KINDS:
            return "m", usr_of(r)
        if p is not None and p.kind in SCOPE_KINDS:
            return "v", usr_of(r)
        return local()
    if k == K.PARM_DECL or (k == K.UNEXPOSED_DECL and in_body(r)):     # a parameter; a structured binding
        return local()
    if k == K.MACRO_DEFINITION:
        return "x", usr_of(r)
    return None


REFERENCE_KINDS = {K.DECL_REF_EXPR, K.MEMBER_REF_EXPR, K.TYPE_REF, K.TEMPLATE_REF, K.MEMBER_REF, K.VARIABLE_REF,
                   K.OVERLOADED_DECL_REF, K.MACRO_INSTANTIATION, K.CALL_EXPR}
DECLARATION_KINDS = FUNCTION_KINDS | CLASS_KINDS | TYPEDEF_KINDS | {
    K.VAR_DECL, K.PARM_DECL, K.FIELD_DECL, K.ENUM_DECL, K.ENUM_CONSTANT_DECL, K.MACRO_DEFINITION, K.UNEXPOSED_DECL}
IDENTIFIER = re.compile(rb"[A-Za-z_][A-Za-z_0-9]*")
_lines = {}


def line_of(path, line):
    """A line of a source file, as bytes."""
    if path not in _lines:
        _lines[path] = source_of(path).split(b"\n")
    ls = _lines[path]
    return ls[line - 1] if 0 < line <= len(ls) else b""


def names_of(tu, todo, written):
    """Every name written in the files `todo` (real paths) that libclang resolves
    to an entity of the project: {path: [[line, column (bytes, from 1), kind,
    key] and 1 when the text assigns it there]}, in the order of the text."""
    out = {p: {} for p in todo}
    real = {}

    def real_of_name(name):
        if name not in real:
            real[name] = os.path.realpath(name)
        return real[name]

    def real_of(f):
        return real_of_name(f.name)
    for top in tu.cursor.get_children():
        if top.location.file is None or real_of(top.location.file) not in out:
            continue
        for d in top.walk_preorder():
            loc = d.location
            if loc.file is None:
                continue
            path = real_of(loc.file)
            if path not in out:
                continue
            if d.kind in REFERENCE_KINDS:
                r = d.referenced
            elif d.kind in DECLARATION_KINDS:
                r = d
            else:
                continue
            if r is None or r.kind.is_invalid() or not in_project(r):
                continue
            if d.kind == K.CALL_EXPR and r.kind == K.CONSTRUCTOR:
                r = r.semantic_parent             # Foo(x): the class; the call is a step
                if r is None:
                    continue
            if r.kind in CLASS_KINDS or r.kind in FUNCTION_KINDS:
                r = template_of(r)
            elif r.kind in TYPEDEF_KINDS or r.kind in (K.FIELD_DECL, K.VAR_DECL, K.ENUM_DECL, K.ENUM_CONSTANT_DECL):
                r = template_member(r)
            # The identifier written there (after the ~ of a destructor) must be its name.
            line, col = loc.line, loc.column
            text = line_of(path, line)
            if text[col - 1:col] == b"~":
                col += 1
            m = IDENTIFIER.match(text, col - 1)
            if not m or m.group().decode() != r.spelling.lstrip("~"):
                # A name given to a macro: written after the macro, in the same
                # file (the body of a macro is written before any use of it).
                s = spelled_at(loc)
                if s is None or real_of_name(s[0]) != path or s[3] <= loc.offset:
                    continue
                line, col = s[1], s[2]
                text = line_of(path, line)
                m = IDENTIFIER.match(text, col - 1)
                if not m or m.group().decode() != r.spelling.lstrip("~"):
                    continue
            e = entity(r, path)
            if e is None:
                continue
            rec = [line, col, e[0], e[1]]
            if (line, col) in written.get(path, ()):
                rec.append(1)
            out[path][(line, col)] = rec              # the innermost cursor at a place is the name
    # In the body of a macro, the names of macros (not those of its parameters).
    macros = {}
    for top in tu.cursor.get_children():
        if top.kind == K.MACRO_DEFINITION:
            macros[top.spelling] = top                   # its last definition
    for top in tu.cursor.get_children():
        if top.kind != K.MACRO_DEFINITION or top.location.file is None or real_of(top.location.file) not in out:
            continue
        path = real_of(top.location.file)
        toks = list(top.get_tokens())
        params, i = set(), 1
        if len(toks) > 1 and toks[1].spelling == "(" and toks[1].extent.start.offset == toks[0].extent.end.offset:
            i = 2
            while i < len(toks) and toks[i].spelling != ")":
                params.add(toks[i].spelling)
                i += 1
            i += 1
        for tk in toks[i:]:
            m = macros.get(tk.spelling)
            if tk.kind != ci.TokenKind.IDENTIFIER or tk.spelling in params or m is None or not in_project(m):
                continue
            line, col = tk.location.line, tk.location.column
            out[path].setdefault((line, col), [line, col, "x", usr_of(m)])
    return {rel(p): [v for _, v in sorted(names.items())] for p, names in out.items()}


def compile_args(entry):
    args = entry.get("arguments") or shlex.split(entry["command"])
    out = []
    skip = False
    src = os.path.realpath(os.path.join(entry["directory"], entry["file"]))
    for a in args[1:]:
        if skip:
            skip = False
            continue
        if a in ("-o", "-MF", "-MT", "-MQ"):
            skip = True
            continue
        if a in ("-c", "-MD", "-MMD") or os.path.realpath(os.path.join(entry["directory"], a)) == src:
            continue
        out.append(a)
    return out + ["-fparse-all-comments", "-isystem", RESOURCE_INCLUDE, "-Wno-everything"]


def init_worker(root, project):
    global ROOT, PROJECT, _overridden, _skipped
    ROOT = root
    PROJECT = project
    ci.Config.set_library_file(LIBCLANG)
    _overridden = overridden_reader()
    _skipped = skipped_reader()


def overridden_reader():
    """clang_getOverriddenCursors, which the Python bindings of clang 18 do not expose."""
    from ctypes import POINTER, byref, c_uint
    lib = ci.conf.lib
    lib.clang_getOverriddenCursors.argtypes = [ci.Cursor, POINTER(POINTER(ci.Cursor)), POINTER(c_uint)]
    lib.clang_getOverriddenCursors.restype = None
    lib.clang_disposeOverriddenCursors.argtypes = [POINTER(ci.Cursor)]
    lib.clang_disposeOverriddenCursors.restype = None

    def read(cursor):
        array, count = POINTER(ci.Cursor)(), c_uint()
        lib.clang_getOverriddenCursors(cursor, byref(array), byref(count))
        usrs = [usr_of(array[i]) for i in range(count.value)]
        if count.value:
            lib.clang_disposeOverriddenCursors(array)
        return usrs
    return read


def skipped_reader():
    """clang_getSkippedRanges, which the Python bindings do not expose: the branches of `#if` not kept in a file, as
    [line of the directive that opens the branch, line of the one that closes it]."""
    from ctypes import POINTER, Structure, c_uint

    class Ranges(Structure):
        _fields_ = [("count", c_uint), ("ranges", POINTER(ci.SourceRange))]
    lib = ci.conf.lib
    lib.clang_getSkippedRanges.argtypes = [ci.TranslationUnit, ci.File]
    lib.clang_getSkippedRanges.restype = POINTER(Ranges)
    lib.clang_disposeSourceRangeList.argtypes = [POINTER(Ranges)]
    lib.clang_disposeSourceRangeList.restype = None

    def read(tu, path):
        found = lib.clang_getSkippedRanges(tu, tu.get_file(path))
        ranges = [found.contents.ranges[i] for i in range(found.contents.count)]
        lines = [[r.start.line, r.end.line] for r in ranges]
        lib.clang_disposeSourceRangeList(found)
        return [x for x in lines if x[1] > x[0] + 1]
    return read


def in_both(a, b):
    """The branches that two units both skip: the innermost directives."""
    both = {(max(x[0], y[0]), min(x[1], y[1])) for x in a for y in b}
    return [list(x) for x in sorted(both) if x[1] > x[0] + 1]


def parse_unit(entry):
    t0 = time.time()
    index = ci.Index.create()
    path = os.path.join(entry["directory"], entry["file"])
    out = {"functions": {}, "decl_comments": {}, "classes": {}, "variables": {}, "typedefs": {}, "enums": {},
           "macros": {}, "names": {}, "skipped": {}}
    try:
        tu = index.parse(path, args=compile_args(entry), options=WHOLE)
    except ci.TranslationUnitLoadError as e:
        return rel(path), out, str(e), time.time() - t0
    out["written"] = defaultdict(set)
    visit(tu.cursor, out)
    errors = sum(1 for d in tu.diagnostics if d.severity >= ci.Diagnostic.Error)
    # The names of the unit's file and of the files of the project it includes,
    # those this worker has not taken already from another unit without error.
    files = [os.path.realpath(path)] + sorted({os.path.realpath(i.include.name) for i in tu.get_includes()
                                               if i.include is not None})
    todo = {p for p in files if p.startswith(PROJECT) and p not in _named}
    if not errors:
        _named.update(todo)
    out["names"] = names_of(tu, todo, out["written"])
    out["skipped"] = {rel(p): _skipped(tu, p) for p in files if p.startswith(PROJECT)}
    del out["written"]
    return rel(path), out, errors, time.time() - t0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--compile-commands", required=True)
    ap.add_argument("--root", required=True, help="the repository root (paths are relative to it)")
    ap.add_argument("--project", default="compiler/", help="the part of the root whose functions are indexed")
    ap.add_argument("--describe", default="", help="free text: repository, branch, commit")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    ap.add_argument("--limit", type=int, default=0, help="index only the first N units (for trials)")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    root = os.path.realpath(args.root)
    project = os.path.realpath(os.path.join(root, args.project))
    with open(args.compile_commands) as fh:
        entries = json.load(fh)
    entries = [e for e in entries
               if os.path.realpath(os.path.join(e["directory"], e["file"])).startswith(project)]
    if args.limit:
        entries = entries[:args.limit]

    functions, decl_comments, classes, variables, units = {}, {}, {}, {}, []
    typedefs, enums, macros, names, skipped = {}, {}, {}, {}, {}
    late = []                                                           # what the units with errors show

    def merge(out):
        for table, part in ((functions, "functions"), (decl_comments, "decl_comments"), (classes, "classes"),
                            (typedefs, "typedefs"), (enums, "enums"), (macros, "macros")):
            for key, rec in out[part].items():
                table.setdefault(key, rec)
        for usr, d in out["variables"].items():
            if usr not in variables or var_rank(d) > var_rank(variables[usr]):
                variables[usr] = d

    with multiprocessing.Pool(args.jobs, initializer=init_worker, initargs=(root, project)) as pool:
        for n, (unit, out, errors, secs) in enumerate(pool.imap(parse_unit, entries), 1):
            units.append({"file": unit, "errors": errors, "seconds": round(secs, 2)})
            for path, ranges in out["skipped"].items():
                skipped[path] = in_both(skipped[path], ranges) if path in skipped else ranges
            if errors:
                late.append(out)
            else:
                merge(out)
                for path, recs in out["names"].items():
                    if recs:
                        names.setdefault(path, recs)
            print(f"\r{n}/{len(entries)} units, {len(functions)} functions", end="", file=sys.stderr)
    print(file=sys.stderr)

    unsure = {}                                         # path -> {(line, column): name}, where no unit is without error
    for out in late:
        merge(out)
        for path, recs in out["names"].items():
            if path not in names:
                for rec in recs:
                    unsure.setdefault(path, {}).setdefault((rec[0], rec[1]), rec)
    names.update((path, list(places.values())) for path, places in unsure.items())
    with_declared(functions, decl_comments)

    # The keys of the names (USRs) written once, in a table; a name gives its rank there.
    usrs, rank = [], {}
    for path in sorted(names):
        for rec in names[path]:
            if rec[2] != "l":
                if rec[3] not in rank:
                    rank[rec[3]] = len(usrs)
                    usrs.append(rec[3])
                rec[3] = rank[rec[3]]
        names[path].sort(key=lambda r: (r[0], r[1]))

    for path in list(skipped):
        named = {r[0] for r in names.get(path, [])}
        skipped[path] = [x for x in skipped[path] if not any(n in named for n in range(x[0] + 1, x[1]))]
        if not skipped[path]:
            del skipped[path]

    index = {
        "format": "ariane-code/2",
        "source": {"describe": args.describe, "project": args.project, "units": len(units),
                   "units_with_errors": sum(1 for u in units if u["errors"])},
        "units": sorted(units, key=lambda u: u["file"]),
        "functions": functions,
        "classes": classes,
        "variables": variables,
        "typedefs": typedefs,
        "enums": enums,
        "macros": macros,
        "usrs": usrs,
        "names": names,
        "skipped": skipped,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False)
    print(f"{args.out}: {len(functions)} functions, {sum(map(len, names.values()))} names in {len(names)} files, "
          f"from {len(units)} units", file=sys.stderr)


if __name__ == "__main__":
    main()

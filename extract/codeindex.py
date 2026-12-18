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

The data, too: each class of the project with its place, its comment, its
bases and its fields (name, type as written, line; the class of the type when
it is one of the project); the global variables of the project (`gGlobal`);
and in each body the references to them, in the order of the text: a field
(`gGlobal->gNormalForms`, `fClass`), a global variable, a class named in a
type. A reference is marked `write` when the text assigns it: the left of an
`=` or of a compound assignment, the operand of `++` or `--`, or the base of a
`[]` assigned so. A method called on a field is a use, not a write: the text
does not say what the method changes.

  codeindex.py --compile-commands build/compile_commands.json --root FAUST_ROOT \
               --project compiler/ --out index.json [--jobs 4]

The translation units are parsed in parallel; a function defined in a header
parsed by several units is kept once.
"""

import argparse
import json
import multiprocessing
import os
import shlex
import sys
import time

import clang.cindex as ci

LIBCLANG = os.environ.get("ARIANE_LIBCLANG", "/usr/lib/llvm-18/lib/libclang.so.1")
RESOURCE_INCLUDE = os.environ.get("ARIANE_CLANG_RESOURCE", "/usr/lib/llvm-18/lib/clang/18/include")

K = ci.CursorKind
FUNCTION_KINDS = {K.FUNCTION_DECL, K.CXX_METHOD, K.CONSTRUCTOR, K.DESTRUCTOR,
                  K.CONVERSION_FUNCTION, K.FUNCTION_TEMPLATE}
CONTAINER_KINDS = {K.NAMESPACE, K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.UNION_DECL,
                   K.CLASS_TEMPLATE_PARTIAL_SPECIALIZATION, K.LINKAGE_SPEC, K.UNEXPOSED_DECL}
LOOP_KINDS = {K.FOR_STMT, K.WHILE_STMT, K.CXX_FOR_RANGE_STMT}
LOCAL_CLASS_KINDS = {K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.UNION_DECL}
CLASS_KINDS = {K.CLASS_DECL, K.STRUCT_DECL, K.CLASS_TEMPLATE, K.CLASS_TEMPLATE_PARTIAL_SPECIALIZATION}

# Set in each worker.
_overridden = None
ROOT = None
PROJECT = None
_sources = {}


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


def qualified(cursor):
    parts = []
    c = cursor.semantic_parent
    while c is not None and c.kind != K.TRANSLATION_UNIT:
        if c.spelling:
            parts.append(c.spelling)
        c = c.semantic_parent
    return "::".join(reversed(parts + [])) + ("::" if parts else "") + cursor.spelling


def comment_of(cursor):
    try:
        return cursor.raw_comment
    except Exception:
        return None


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
    return d.get_usr()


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


def data_ref(c):
    """A reference to data of the project, as (kind, target, name), or None."""
    r = c.referenced
    if r is None or not in_project(r):
        return None
    parent = r.semantic_parent
    in_class = parent is not None and parent.kind in CLASS_KINDS
    if c.kind == K.MEMBER_REF_EXPR and r.kind in (K.FIELD_DECL, K.VAR_DECL):
        return "field", r.get_usr(), r.spelling
    if c.kind == K.DECL_REF_EXPR and r.kind == K.VAR_DECL:
        if in_class:
            return "field", r.get_usr(), r.spelling
        if parent is not None and parent.kind in (K.NAMESPACE, K.TRANSLATION_UNIT):
            return "var", r.get_usr(), r.spelling
        return None
    if c.kind == K.TYPE_REF and r.kind in CLASS_KINDS:
        d = r.get_definition() or r
        return "class", d.get_usr(), r.spelling
    return None


def calls_of(body, path, local_classes, refs=None):
    """The calls of a function body, in the order of the text, with their guards.
    A class defined in the body is not part of it: its methods are functions of
    their own, run when the body calls them. It goes to `local_classes`.
    With `refs`, the references of the body to data of the project go there."""
    steps = []
    callees = set()     # the name expressions of the calls: references that are calls
    written = set()     # the positions of the references the body assigns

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
            if refs is not None:
                w = written_by(child, path)
                if w:
                    written.add(w)
                d = data_ref(child) if child.kind in (K.MEMBER_REF_EXPR, K.DECL_REF_EXPR, K.TYPE_REF) else None
                if d and child.location.file is not None and child.location.file.name == path:
                    kind, target, name = d
                    ref = {"kind": kind, "target": target, "name": name,
                           "line": child.location.line, "col": child.location.column}
                    if (ref["line"], ref["col"]) in written:
                        ref["write"] = True
                    refs.append(ref)
            callee = mark_callee(child) if child.kind == K.CALL_EXPR else None
            at, self_call = callee if callee else (None, False)
            if (child.kind == K.DECL_REF_EXPR
                    and (child.location.line, child.location.column) not in callees):
                ref = child.referenced
                if ref is not None and ref.kind in FUNCTION_KINDS:
                    # A function passed as a value: called later, through a pointer.
                    step = {"name": child.spelling, "line": child.location.line,
                            "col": child.location.column, "target": ref.get_usr(), "reference": True}
                    if inner:
                        step["guards"] = list(inner)
                    steps.append(step)
            if child.kind == K.CALL_EXPR and child.spelling:
                ref = child.referenced
                target = ref.get_usr() if ref is not None and ref.kind in FUNCTION_KINDS else None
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
    if refs is not None:
        refs.sort(key=lambda r: (r["line"], r["col"]))
    return steps


def function_record(cursor, local_classes):
    path = cursor.location.file.name
    body = next((c for c in cursor.get_children() if c.kind == K.COMPOUND_STMT), None)
    refs = []
    rec = {
        "usr": cursor.get_usr(),
        "name": cursor.spelling,
        "qname": qualified(cursor),
        "kind": cursor.kind.name.lower(),
        "file": rel(path),
        "line": cursor.extent.start.line,
        "end": cursor.extent.end.line,
        "steps": calls_of(body, path, local_classes, refs) if body is not None else [],
    }
    # The types named in the signature (parameters, result) are data of the function too.
    for c in cursor.get_children():
        if c.kind == K.COMPOUND_STMT:
            break
        for d in c.walk_preorder():
            r = data_ref(d) if d.kind == K.TYPE_REF else None
            if r and d.location.file is not None and d.location.file.name == path:
                refs.append({"kind": r[0], "target": r[1], "name": r[2], "line": d.location.line, "col": d.location.column})
    if refs:
        refs.sort(key=lambda r: (r["line"], r["col"]))
        rec["refs"] = refs
    c = comment_of(cursor)
    if c:
        rec["comment"] = c
    if cursor.kind == K.CXX_METHOD:
        if cursor.is_virtual_method():
            rec["virtual"] = True
        over = _overridden(cursor)
        if over:
            rec["overrides"] = over
    parent = cursor.semantic_parent
    if parent is not None and parent.kind in CLASS_KINDS:
        rec["class"] = parent.get_usr()
    return rec


def record_class(c, classes):
    """A class: its direct bases (what a virtual call needs to be resolved once
    the class of the object is known), its place, its comment and its fields."""
    if c.is_definition() and c.get_usr() not in classes:
        bases = [(b.referenced.get_definition() or b.referenced).get_usr() for b in c.get_children()
                 if b.kind == K.CXX_BASE_SPECIFIER and b.referenced is not None]
        rec = {"qname": qualified(c), "bases": bases, "kind": c.kind.name.lower(),
               "file": rel(c.location.file.name), "line": c.extent.start.line, "end": c.extent.end.line,
               "fields": []}
        com = comment_of(c)
        if com:
            rec["comment"] = com
        for f in c.get_children():
            if f.kind not in (K.FIELD_DECL, K.VAR_DECL):
                continue
            fd = {"usr": f.get_usr(), "name": f.spelling, "type": f.type.spelling,
                  "line": f.location.line, "col": f.location.column}
            if f.kind == K.VAR_DECL:
                fd["static"] = True
            tc = type_class(f.type)
            if tc:
                fd["class"] = tc
            rec["fields"].append(fd)
        classes[c.get_usr()] = rec


def record_var(c, variables):
    """A global variable of the project: its place, its type, the class of its type."""
    usr, com = c.get_usr(), comment_of(c)
    if usr in variables and (not com or "comment" in variables[usr]):
        return                      # the first place seen, unless a later one has a comment
    rec = {"name": c.spelling, "qname": qualified(c), "type": c.type.spelling,
           "file": rel(c.location.file.name), "line": c.location.line}
    tc = type_class(c.type)
    if tc:
        rec["class"] = tc
    if com:
        rec["comment"] = com
    variables[usr] = rec


def visit(cursor, functions, decl_comments, classes, variables):
    for c in cursor.get_children():
        if not in_project(c):
            continue
        if c.kind in CLASS_KINDS:
            record_class(c, classes)
        if c.kind == K.VAR_DECL and cursor.kind in (K.NAMESPACE, K.TRANSLATION_UNIT, K.LINKAGE_SPEC, K.UNEXPOSED_DECL):
            record_var(c, variables)
        if c.kind in FUNCTION_KINDS:
            usr = c.get_usr()
            if c.is_definition():
                if usr not in functions:
                    local_classes = []
                    functions[usr] = function_record(c, local_classes)
                    for lc in local_classes:
                        record_class(lc, classes)
                        visit(lc, functions, decl_comments, classes, variables)
            else:
                com = comment_of(c)
                if com and usr not in decl_comments:
                    decl_comments[usr] = {"comment": com, "file": rel(c.location.file.name),
                                          "line": c.extent.start.line}
        elif c.kind in CONTAINER_KINDS:
            visit(c, functions, decl_comments, classes, variables)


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
    global ROOT, PROJECT, _overridden
    ROOT = root
    PROJECT = project
    ci.Config.set_library_file(LIBCLANG)
    _overridden = overridden_reader()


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
        usrs = [array[i].get_usr() for i in range(count.value)]
        if count.value:
            lib.clang_disposeOverriddenCursors(array)
        return usrs
    return read


def parse_unit(entry):
    t0 = time.time()
    index = ci.Index.create()
    path = os.path.join(entry["directory"], entry["file"])
    try:
        tu = index.parse(path, args=compile_args(entry))
    except ci.TranslationUnitLoadError as e:
        return rel(path), {}, {}, {}, {}, str(e), time.time() - t0
    functions, decl_comments, classes, variables = {}, {}, {}, {}
    visit(tu.cursor, functions, decl_comments, classes, variables)
    errors = sum(1 for d in tu.diagnostics if d.severity >= ci.Diagnostic.Error)
    return rel(path), functions, decl_comments, classes, variables, errors, time.time() - t0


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
    with multiprocessing.Pool(args.jobs, initializer=init_worker, initargs=(root, project)) as pool:
        for n, (unit, fns, decls, cls, vs, errors, secs) in enumerate(pool.imap_unordered(parse_unit, entries), 1):
            units.append({"file": unit, "errors": errors, "seconds": round(secs, 2)})
            for usr, rec in fns.items():
                functions.setdefault(usr, rec)
            for usr, d in decls.items():
                decl_comments.setdefault(usr, d)
            for usr, d in cls.items():
                classes.setdefault(usr, d)
            for usr, d in vs.items():
                if usr not in variables or ("comment" in d and "comment" not in variables[usr]):
                    variables[usr] = d
            print(f"\r{n}/{len(entries)} units, {len(functions)} functions", end="", file=sys.stderr)
    print(file=sys.stderr)

    # A definition without its own comment takes the comment of its declaration.
    for usr, rec in functions.items():
        if "comment" not in rec and usr in decl_comments:
            rec["comment"] = decl_comments[usr]["comment"]
            rec["comment_at"] = decl_comments[usr]["file"] + ":" + str(decl_comments[usr]["line"])

    index = {
        "format": "ariane-code/1",
        "source": {"describe": args.describe, "project": args.project, "units": len(units),
                   "units_with_errors": sum(1 for u in units if u["errors"])},
        "units": sorted(units, key=lambda u: u["file"]),
        "functions": functions,
        "classes": classes,
        "variables": variables,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False)
    print(f"{args.out}: {len(functions)} functions from {len(units)} units", file=sys.stderr)


if __name__ == "__main__":
    main()

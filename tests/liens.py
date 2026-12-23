#!/usr/bin/env python3
"""Judge of the systematicity of the links: in the texts of a code model
(ariane-model/3, or /4, the one of the page), every name that libclang resolves to an entity of the
project is a link to that entity, and no other name is one.

A second view of libclang, apart from the extraction. The extraction walks
the tree of each file and keeps the cursors that name a declaration where its
name is written; this judge takes the text instead: every identifier of every
file, with the cursor clang_annotateTokens gives it, judged when that cursor
stands at the identifier itself (a token of a branch of `#if` not compiled, or
one that clang could only give to the declaration around it, cannot be judged
so; one given to a whole expression is looked for inside it), and resolved when the cursor names a declaration of the
project that bears that name (the class, for the name in a call of its
constructor; the template, for an instance of it). It says what each names by its
identity: the USR of a function, the qualified name of a class, a typedef, an
enumeration, a global variable; the class and the name of a field or of a
method declared without a body; the enumeration and the name of a constant;
the name of a macro; the line of the declaration of a local.

Each place of the texts of the model is judged once, from the first unit that
includes its file and has no error; when they all have errors, a name is
resolved as soon as one of them resolves it, the first that does. A name is missing when the token is resolved and the model
has no link there; extra when the model has a link on a token that libclang
resolves to nothing of the project, or to nothing at all; wrong when the link
names something else. The gap is their sum; it must be zero. A link on a token
that clang gives only to the declaration around it cannot be judged so: it is
counted apart.

  liens.py --model model.json --compile-commands compile_commands.json \
           --root FAUST_ROOT [--project compiler/]... [--units SUFFIX ...] [--jobs 4]

The project is what is in the folders given (compiler/ when none is): what is defined elsewhere under the root is not of
the project, as for the reader.

Exit code 1 when the gap is not zero.
"""

import argparse
import json
import multiprocessing
import os
import shlex
import sys
from collections import Counter, defaultdict

import clang.cindex as ci

LIBCLANG = os.environ.get("ARIANE_LIBCLANG", "/usr/lib/llvm-18/lib/libclang.so.1")
RESOURCE_INCLUDE = os.environ.get("ARIANE_CLANG_RESOURCE", "/usr/lib/llvm-18/lib/clang/18/include")
K = ci.CursorKind
FUNCTIONS = {K.FUNCTION_DECL, K.CXX_METHOD, K.CONSTRUCTOR, K.DESTRUCTOR, K.CONVERSION_FUNCTION, K.FUNCTION_TEMPLATE}
RECORDS = {K.CLASS_DECL, K.STRUCT_DECL, K.UNION_DECL, K.CLASS_TEMPLATE, K.CLASS_TEMPLATE_PARTIAL_SPECIALIZATION}
ALIASES = {K.TYPEDEF_DECL, K.TYPE_ALIAS_DECL, K.TYPE_ALIAS_TEMPLATE_DECL}
MACROS = {K.MACRO_DEFINITION, K.MACRO_INSTANTIATION}
SCOPES = {K.NAMESPACE, K.TRANSLATION_UNIT, K.LINKAGE_SPEC, K.UNEXPOSED_DECL}

# Set in each worker.
ROOT = PROJECT = None
SPANS = None          # file -> [(first, last)]: the lines of the texts of the model
FUNCTION_USRS = None  # the USRs of the functions of the model
CLASSES = None        # the qualified names of its classes
_done = set()


def init(root, project, spans, usrs, classes):
    global ROOT, PROJECT, SPANS, FUNCTION_USRS, CLASSES
    ROOT, PROJECT, SPANS, FUNCTION_USRS, CLASSES = root, project, spans, usrs, classes
    ci.Config.set_library_file(LIBCLANG)


def rel(path):
    return os.path.relpath(os.path.realpath(path), ROOT)


def mine(cursor):
    f = cursor.location.file
    return f is not None and os.path.realpath(f.name).startswith(PROJECT)


def qname(c):
    parts = [c.spelling]
    p = c.semantic_parent
    while p is not None and p.kind != K.TRANSLATION_UNIT:
        if p.spelling:
            parts.append(p.spelling)
        p = p.semantic_parent
    return plain("::".join(reversed(parts)), ROOT + "/")


def plain(name, root):
    """A qualified name; what has no name is told by its place, from the root."""
    return name.replace(" at " + root, " at ")


def in_function(c):
    p = c.semantic_parent if c is not None else None
    return p is not None and p.kind in FUNCTIONS


def identity(r, path):
    """What a declaration is, as the model must say it; None for what is not an entity."""
    k = r.kind
    local = ("local", r.location.line) if r.location.file is not None and rel(r.location.file.name) == path else None
    if k in FUNCTIONS:
        usr = r.get_usr()
        if r.spelling == "main" and usr.startswith("c:@F@main"):     # each program of a project has its own
            usr += "@" + rel(r.location.file.name)
        if usr in FUNCTION_USRS:
            return ("fn", usr)
        p = r.semantic_parent
        if p is not None and p.kind in RECORDS:
            return ("method", qname(p), r.spelling, r.location.line)
        return None
    if k in RECORDS:                 # one that is only declared (a friend, defined in no unit read) has no text to lead to
        return ("class", qname(r)) if r.get_definition() is not None or qname(r) in CLASSES else None
    if k == K.ENUM_DECL:
        return local if in_function(r) else ("enum", qname(r))
    if k == K.ENUM_CONSTANT_DECL:
        e = r.semantic_parent
        return local if in_function(e) else ("const", qname(e), r.spelling)
    if k in ALIASES:
        return local if in_function(r) else ("typedef", qname(r))
    if k == K.FIELD_DECL:
        return ("field", qname(r.semantic_parent), r.spelling)
    if k == K.VAR_DECL:
        p = r.semantic_parent
        if p is not None and p.kind in RECORDS:
            return ("field", qname(p), r.spelling)
        if p is not None and p.kind in SCOPES:
            return ("var", qname(r))
        return local
    if k == K.PARM_DECL or (k == K.UNEXPOSED_DECL and in_function(r)):
        return local
    if k == K.MACRO_DEFINITION:
        return ("macro", r.spelling)
    return None


def in_texts(path, line):
    return any(a <= line <= b for a, b in SPANS.get(path, ()))


def template(r):
    """The template of an implicit instance (it stands where the template, or its definition, is written)."""
    lib = ci.conf.lib
    lib.clang_getSpecializedCursorTemplate.argtypes = [ci.Cursor]
    lib.clang_getSpecializedCursorTemplate.restype = ci.Cursor
    t = lib.clang_getSpecializedCursorTemplate(r)
    if t is None or t.kind.is_invalid() or t == lib.clang_getNullCursor():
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


def tokens(tu, path):
    """The identifiers of a file, each with the cursor libclang gives it:
    (line, column in bytes, spelling, cursor)."""
    from ctypes import POINTER, byref, c_uint
    lib = ci.conf.lib
    with open(path, "rb") as fh:
        size = len(fh.read())
    f = ci.File.from_name(tu, path)
    rng = ci.SourceRange.from_locations(ci.SourceLocation.from_offset(tu, f, 0),
                                        ci.SourceLocation.from_offset(tu, f, size))
    toks, count = POINTER(ci.Token)(), c_uint()
    lib.clang_tokenize(tu, rng, byref(toks), byref(count))
    out = []
    try:
        cursors = (ci.Cursor * count.value)()
        lib.clang_annotateTokens(tu, toks, count, cursors)
        for i in range(count.value):
            t = toks[i]
            t._tu = tu
            c = cursors[i]
            c._tu = tu
            # A reserved word may be the name of a macro too (#define register).
            if t.kind == ci.TokenKind.IDENTIFIER or (t.kind == ci.TokenKind.KEYWORD and c.kind in MACROS and c.location == t.location):
                out.append((t.location.line, t.location.column, t.spelling, c))
    finally:
        lib.clang_disposeTokens(tu, toks, count)
    return out


def at_token(loc, path, line, col, raw):
    """Whether a cursor stands at a token (or at the ~ just before it)."""
    if loc.file is None or os.path.realpath(loc.file.name) != os.path.join(ROOT, path) or loc.line != line:
        return False
    return loc.column == col or (loc.column + 1 == col and raw[line - 1][loc.column - 1:loc.column] == b"~")


def spelled_at(loc):
    """Where the text of a location is written (clang_getSpellingLocation):
    (path, line, column), or None."""
    from ctypes import POINTER, byref, c_uint
    lib = ci.conf.lib
    lib.clang_getSpellingLocation.argtypes = [ci.SourceLocation, POINTER(ci.c_object_p), POINTER(c_uint),
                                              POINTER(c_uint), POINTER(c_uint)]
    lib.clang_getSpellingLocation.restype = None
    f, line, col, off = ci.c_object_p(), c_uint(), c_uint(), c_uint()
    lib.clang_getSpellingLocation(loc, byref(f), byref(line), byref(col), byref(off))
    if not f:
        return None
    return ci.File(f).name, line.value, col.value


def within(c, line, col):
    """The name at this place inside an expression that clang gave whole: in C++20, `a != b` may be rewritten as
    `!(a == b)`, and all the tokens of its left side get the cursor of the whole. The expression itself when there is none."""
    if c.kind == K.UNEXPOSED_EXPR:
        for d in c.walk_preorder():
            at, spelled = d.location, spelled_at(d.location)           # in the argument of a macro, they differ
            if (line, col) in ((at.line, at.column), spelled and spelled[1:]) and d.kind.is_expression() and d.kind not in (K.UNEXPOSED_EXPR, K.CALL_EXPR) and d.referenced is not None:
                return d
    return c


def judge_unit(entry):
    """Whether the unit has errors, and the tokens of its files that this worker
    has not judged yet, in a unit without error: {path: {(line, char column):
    identity, or None (resolved to nothing of the project), or "?" (given to the
    declaration around it)}}."""
    index = ci.Index.create()
    src = os.path.join(entry["directory"], entry["file"])
    args = entry.get("arguments") or shlex.split(entry["command"])
    keep, skip = [], False
    for a in args[1:]:
        if skip:
            skip = False
            continue
        if a in ("-o", "-MF", "-MT", "-MQ"):
            skip = True
            continue
        if a in ("-c", "-MD", "-MMD") or os.path.realpath(os.path.join(entry["directory"], a)) == os.path.realpath(src):
            continue
        keep.append(a)
    try:
        tu = index.parse(src, args=keep + ["-isystem", RESOURCE_INCLUDE, "-Wno-everything"],
                         options=ci.TranslationUnit.PARSE_DETAILED_PROCESSING_RECORD | 0x200)       # after a header that is not there too
    except ci.TranslationUnitLoadError:
        return True, {}
    errors = any(d.severity >= ci.Diagnostic.Error for d in tu.diagnostics)
    files = {rel(src)} | {rel(i.include.name) for i in tu.get_includes() if i.include is not None}
    todo = {p for p in files if p in SPANS and p not in _done}
    if not errors:
        _done.update(todo)
    out = {}
    for path in todo:
        raw = None
        places = out[path] = {}
        for line, col, word, c in tokens(tu, os.path.join(ROOT, path)):
            if not in_texts(path, line):
                continue
            if raw is None:
                with open(os.path.join(ROOT, path), "rb") as fh:
                    raw = fh.read().split(b"\n")
            place = (line, len(raw[line - 1][:col - 1].decode("utf-8", errors="replace")))
            c = within(c, line, col)
            here = at_token(c.location, path, line, col, raw)
            if not here and c.location.file is not None:
                s = spelled_at(c.location)               # a name given to a macro
                here = s is not None and os.path.realpath(s[0]) == os.path.join(ROOT, path) and (s[1], s[2]) == (line, col)
            if not here:
                places[place] = "?"
                continue
            r = c if c.kind.is_declaration() or c.kind == K.MACRO_DEFINITION else c.referenced
            if r is not None and not r.kind.is_invalid() and c.kind == K.CALL_EXPR and r.kind == K.CONSTRUCTOR:
                r = r.semantic_parent
            if c.kind == K.OVERLOADED_DECL_REF:          # using Base::Base: the constructors, so the class
                decls = [ci.conf.lib.clang_getOverloadedDecl(c, i) for i in range(ci.conf.lib.clang_getNumOverloadedDecls(c))]
                if decls and all(d.kind == K.CONSTRUCTOR for d in decls):
                    r = decls[0].semantic_parent
            if r is not None and not r.kind.is_invalid() and (r.kind in RECORDS or r.kind in FUNCTIONS):
                r = template(r)
            if r is None or r.kind.is_invalid() or not mine(r) or r.spelling.lstrip("~") != word:
                places[place] = None
                continue
            places[place] = identity(r, path)
    return errors, out


def model_links(m):
    """The links of the model, by file and place, with their identities."""
    C, FD, V, F = m["classes"], m["fields"], m["variables"], m["functions"]
    T, E, KS, X, G = m["typedefs"], m["enums"], m["constants"], m["macros"], m["methods"]
    ident = [
        lambda t, line: ("field", C[FD[t]["k"]]["q"], FD[t]["n"]),
        lambda t, line: ("var", V[t]["q"]),
        lambda t, line: ("class", C[t]["q"]),
        lambda t, line: ("fn", F[t]["u"]),
        lambda t, line: ("method", C[G[t]["k"]]["q"], G[t]["n"], G[t]["l"]),
        lambda t, line: ("typedef", T[t]["q"]),
        lambda t, line: ("enum", E[t]["q"]),
        lambda t, line: ("const", E[KS[t]["e"]]["q"], KS[t]["n"]),
        lambda t, line: ("macro", X[t]["n"]),
        lambda t, line: ("local", line + t),
    ]
    out = {}
    for fi, flat in m["names"]:
        path, line, links = m["files"][fi], 0, {}
        for i in range(0, len(flat), 4):
            dl, col, code, t = flat[i:i + 4]
            line += dl
            links[(line, col)] = ident[code >> 1](t, line)
        out[path] = links
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--model", required=True)
    ap.add_argument("--compile-commands", required=True)
    ap.add_argument("--root", required=True)
    ap.add_argument("--project", action="append", help="a folder of the root; may be given several times")
    ap.add_argument("--units", nargs="*", help="only the units whose file ends so")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    ap.add_argument("--show", type=int, default=12, help="how many places of each gap to show")
    args = ap.parse_args()

    with open(args.model, encoding="utf-8") as fh:
        m = json.load(fh)
    if m.get("format") not in ("ariane-model/3", "ariane-model/4"):
        raise SystemExit("this judge reads a model ariane-model/3 or /4")
    root = os.path.realpath(args.root)
    project = tuple(os.path.join(os.path.realpath(os.path.join(root, p)), "") for p in args.project or ["compiler/"])
    for kind in ("classes", "variables", "typedefs", "enums"):
        for r in m[kind]:
            r["q"] = plain(plain(r["q"], "/p/"), root + "/")           # /p: the root of the project in the page
    spans = defaultdict(list)
    for kind in ("functions", "classes", "variables", "typedefs", "enums", "macros"):
        for r in m[kind]:
            spans[m["files"][r["f"]]].append((r["l"], r["e"]))
    usrs = {f["u"] for f in m["functions"]}
    with open(args.compile_commands) as fh:
        entries = [e for e in json.load(fh)
                   if os.path.realpath(os.path.join(e["directory"], e["file"])).startswith(project)]
    if args.units:
        entries = [e for e in entries if any(e["file"].endswith(u) for u in args.units)]

    judged, sure = {}, set()
    with multiprocessing.Pool(args.jobs, initializer=init, initargs=(root, project, dict(spans), usrs, {c["q"] for c in m["classes"]})) as pool:
        for n, (errors, part) in enumerate(pool.imap(judge_unit, entries), 1):
            for path, names in part.items():
                if path in sure:
                    continue
                if not errors:
                    judged[path] = names
                    sure.add(path)
                    continue
                known = judged.setdefault(path, {})
                for place, ident in names.items():
                    if known.get(place) in (None, "?") and (ident is not None or place not in known):
                        known[place] = ident
            print(f"\r{n}/{len(entries)} units", end="", file=sys.stderr)
    print(file=sys.stderr)

    links = model_links(m)
    count = Counter()
    gaps = defaultdict(list)
    for path, places in judged.items():
        have = links.get(path, {})
        for place, ident in places.items():
            got = have.get(place)
            if ident == "?":
                if got is not None:
                    count[got[0], "unjudged"] += 1
                continue
            if ident is None:
                if got is not None:
                    count[got[0], "extra"] += 1
                    gaps["extra"].append((path, place, got))
                continue
            kind = ident[0]
            count[kind, "tree"] += 1
            if got is None:
                count[kind, "missing"] += 1
                gaps["missing"].append((path, place, ident))
            elif got != ident:
                count[kind, "wrong"] += 1
                gaps["wrong"].append((path, place, got, ident))
            else:
                count[kind, "ok"] += 1
        for place, got in have.items():
            if place not in places:
                count[got[0], "extra"] += 1
                gaps["extra"].append((path, place, got))
    unjudged = sum(len(v) for p, v in links.items() if p not in judged)

    kinds = sorted({k for k, _ in count})
    print("| ce que le nom désigne | noms (jetons) | liens justes | manquants | en trop | faux | non jugeables |")
    print("| :--- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for k in kinds:
        print(f"| {k} | {count[k, 'tree']} | {count[k, 'ok']} | {count[k, 'missing']} | {count[k, 'extra']} "
              f"| {count[k, 'wrong']} | {count[k, 'unjudged']} |")
    gap = sum(count[k, g] for k in kinds for g in ("missing", "extra", "wrong"))
    total = sum(count[k, "tree"] for k in kinds)
    print(f"\n{len(judged)} fichiers jugés ; {total} noms ; écart {gap} ; "
          f"{unjudged} liens du modèle dans des fichiers qu'aucune unité n'inclut (non jugés)")
    for g, items in gaps.items():
        shown = Counter()
        for it in items:
            kind = it[-1][0] if g != "extra" else it[2][0]
            if shown[kind] < args.show:
                shown[kind] += 1
                print(g, *it)
    sys.exit(1 if gap else 0)


if __name__ == "__main__":
    main()

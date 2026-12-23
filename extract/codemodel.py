#!/usr/bin/env python3
"""Build the code model of Ariane: the unfolding of the text, from an entry point.

Reads the index that codeindex.py writes and keeps the functions reachable from
the entry point (by default `main`). A function is reachable when a reachable
body calls it, names it as a value (a function given to a thread), or calls a
virtual method that it overrides. Functions of the infrastructure (a versioned
list of path prefixes, infrastructure.txt) are not steps; calls to them stay in
the lines.

The functions are numbered in the model (their USR is kept as `u`, the identifier
that survives a change of the code); a step names its callee by that number,
and its guards by their numbers in a table: an `else if` chain repeats them.
A method names its class (`k`), and the classes their bases, so that a page
can resolve a virtual call on the object itself (`s`) once it knows the class
of the object.

The model is closed under the names (ariane-model/3): every name of a text of
the model that libclang resolves (see codeindex.py) leads to a text that the
model holds, the definition of what it names: the body of a function, the
declaration of a class (for a field, or a method without a body in the
project), of an enumeration (for one of its constants), of a typedef, of a
global variable, of a macro; for a local, the text that declares it (the text
itself, or for a class declared in a body, that body). From the bodies of the
slice, the texts are added
until no name leads out; so the model also holds functions out of the slice,
those of the infrastructure and those that a declaration names (`o`: 1 out of
the slice, 2 of the infrastructure); they come after those of the slice, and
their calls to functions out of the infrastructure are steps too.

A class has its fields (`d`), its methods (`m`), its bases; a field (`fields`)
its class, its type as written, its line, the place of its name in the lines
of its class, the class of its type, the functions of the slice that assign it
(`w`) and those that use it without assigning it (`r`): a function that does
both is in both lists. The lines of the files are written once (`src`: runs of
lines that the texts show; a text is a file and its first and last lines), and
so are their names (`names`, by file: the line from the previous name, the
column in characters, the kind times two plus one when the text assigns it
there, and the target: its rank in the table of its kind, or for a local the
line of its declaration from the name; see KINDS). With them, the branches of `#if` that
no unit kept (`skipped`, by file: the line of the directive that opens the branch, the
line of the next one, and the directives that lead to it, each its line and its text).
For each function the model holds what the page shows: its name, its
place, its comment (`c`, the one of its definition; and `c2`, the one of another
declaration when each says something of its own: its text, its file, its line) and
whether it says what the function is for (its pourquoi),
its steps in the order of the text with their guards, and the position of
every call so that the page can make the name a link.

  codemodel.py --index index.json --root FAUST_ROOT --out code.json [--html ariane-code.html]

The page builds the unfolding itself, lazily: the tree of the text is too wide
to be written out (each call unfolds the whole body of its callee). A call to a
function already on the path is a recursion: the page shows it and does not
unfold it again.
"""

import argparse
import json
import os
import re
import sys
from bisect import bisect_left, bisect_right
from collections import defaultdict, deque

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from page import standalone_page  # noqa: E402

# A pourquoi says what a function is for: at least this many words. A banner such
# as "// accessors" or "// printing" names a group, not a purpose.
POURQUOI_MIN_WORDS = 3


def read_infrastructure(path):
    prefixes = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.split("#", 1)[0].strip()
            if line:
                prefixes.append(line)
    return prefixes


# A block of comment: one /* */, or a run of // lines.
COMMENT_BLOCK = re.compile(r"/\*.*?\*/|//[^\n]*(?:\n[ \t]*//[^\n]*)*", re.S)


def clean_comment(raw):
    """The text of the comment of a declaration. libclang gives as one the blocks that
    follow each other above it; its own is the last one that has a text, the one that
    touches it: the others are titles of sections, or were left there by another one."""
    return last_block(raw)[0]


def last_block(raw):
    """The text of the last block of a comment that has one, and the number of lines before it."""
    blocks = [(clean_block(b.group()), raw.count("\n", 0, b.start())) for b in COMMENT_BLOCK.finditer(raw)]
    return next((b for b in reversed(blocks or [(clean_block(raw), 0)]) if b[0]), ("", 0))


def clean_block(raw):
    """The text of a block of comment, without its markers and decorations."""
    lines = []
    for line in raw.splitlines():
        s = line.strip()
        s = re.sub(r"^/\*+!?|\*+/$", "", s).strip()
        s = re.sub(r"^(///?!?<?|\*+)\s?", "", s)
        if re.fullmatch(r"[-=*_#~/ ]*", s):
            s = ""
        lines.append(s.rstrip())
    while lines and not lines[0]:
        lines.pop(0)
    while lines and not lines[-1]:
        lines.pop()
    out = []
    for s in lines:          # at most one empty line in a row
        if s or (out and out[-1]):
            out.append(s)
    return "\n".join(out)


def has_pourquoi(text):
    return len(re.findall(r"[A-Za-z]{2,}", text)) >= POURQUOI_MIN_WORDS


# What may hold the markers of a comment without being one (strings, characters), and comments.
LEXEME = re.compile(r"""R"(\w*)\(.*?\)\1"|"(?:\\.|[^"\\\n])*"|(?<!\d)'(?:\\.|[^'\\\n])*'|/\*.*?\*/|//[^\n]*""", re.S)
REST_OF_LINE = re.compile(r"[ \t\r]*\n")
CONDITIONAL = re.compile(r"^[ \t]*(#[ \t]*(if|ifdef|ifndef|elif|elifdef|elifndef|else|endif)\b(?:\\\r?\n|[^\n])*)", re.M | re.A)


def directives_of(text):
    """For each line of a text with an #if, an #elif or an #else: the directives that lead there,
    each [line, its text without comments], from the #if to that one."""
    def blank(m):
        x = m.group()
        return re.sub(r"[^\n]", " ", x) if x.startswith(("/*", "//")) or "\n" in x else x
    bare, at, opened = LEXEME.sub(blank, text), {}, []
    line, end = 1, 0
    for m in CONDITIONAL.finditer(bare):
        line += bare.count("\n", end, m.start())
        end = m.start()
        if m.group(2) == "endif":
            if opened:
                opened.pop()
            continue
        said = [line, re.sub(r"^# ", "#", re.sub(r"\s+", " ", re.sub(r"\\\r?\n", " ", m.group(1)))).strip()]
        if m.group(2).startswith("if"):
            opened.append([said])
        elif opened:
            opened.append(opened.pop() + [said])
        else:
            continue
        at[line] = opened[-1]
    return at


def branches(ranges, at):
    """The ranges that clang skipped, cut at the #elif and the #else of the same #if, each with the
    directives that lead to it."""
    out = []
    for a, b in ranges:
        first = at[a][0][0] if a in at else 0
        cuts = [a] + sorted(n for n, chain in at.items() if first and a < n < b and chain[0][0] == first)
        out += [[n, m, at.get(n, [])] for n, m in zip(cuts, cuts[1:] + [b]) if m > n + 1]
    return out


def comments_of(text):
    """The comments of a file, by the number of a line: those that stand on lines of their
    own, just above it, and those that begin at its end. As for libclang, comments with no
    empty line between them are one; one that begins at the end of a line of code goes on
    with those that begin at the same column, the others are for what comes next."""
    def column(at):
        return at - text.rfind("\n", 0, at)

    above, beside, line, end, start, own = {}, {}, 1, None, 0, 0
    for x in LEXEME.finditer(text):
        if not x.group().startswith(("/*", "//")):
            continue
        a, b = x.span()
        lines = 0 if end is None else text.count("\n", end, a)
        if end is None or text[end:a].strip() or lines > 1 or own and lines and column(a) != column(start):
            start = a
            own = line + text.count("\n", end or 0, a) if text[text.rfind("\n", 0, a) + 1:a].strip() else 0
        line += text.count("\n", end or 0, b)
        end = b
        if REST_OF_LINE.match(text, b):
            if own:
                beside[own] = text[start:b]
            else:
                above[line + 1] = text[start:b]
    return above, beside


def holds(text, other):
    """Whether a text has every word of another one, in the same order."""
    words = iter(re.findall(r"\w+", text.lower()))
    return all(w in words for w in re.findall(r"\w+", other.lower()))


def comments_shown(own, other):
    """What is shown of the comment that touches a definition and of the one that libclang
    gives, which may be the one of another declaration (a prototype): both, the one of the
    definition first; only one when it holds the other, or when the other is only a title."""
    if not own or not other:
        return own or other, ""
    if not has_pourquoi(own) or not has_pourquoi(other):
        return own if has_pourquoi(own) or not has_pourquoi(other) else other, ""
    if holds(own, other):
        return own, ""
    return (other, "") if holds(other, own) else (own, other)


def overriders_of(functions):
    """For each method, the methods that override it, directly or not."""
    direct = defaultdict(list)
    for usr, f in functions.items():
        for o in f.get("overrides", []):
            direct[o].append(usr)
    closure = {}
    for m in direct:
        seen, stack, out = {m}, [m], []
        while stack:
            for y in direct.get(stack.pop(), []):
                if y not in seen:
                    seen.add(y)
                    out.append(y)
                    stack.append(y)
        closure[m] = out
    return closure


def targets(step, functions, overriders):
    """The functions a step may run: its callee, if it has a body, and the overriders
    of a virtual callee (a pure virtual method has no body, only overriders)."""
    t = step.get("target")
    out = [t] if t in functions else []
    if t and step.get("virtual"):
        out += overriders.get(t, [])
    return out


def reachable(entry, functions, overriders, is_infra):
    seen = {entry}
    queue = deque([entry])
    while queue:
        for step in functions[queue.popleft()]["steps"]:
            for t in targets(step, functions, overriders):
                if t not in seen and not is_infra(functions[t]):
                    seen.add(t)
                    queue.append(t)
    return seen


class Sources:
    def __init__(self, root):
        self.root = root
        self.files = {}
        self.comments = {}

    def lines(self, path):
        if path not in self.files:
            with open(os.path.join(self.root, path), "rb") as fh:
                self.files[path] = fh.read().split(b"\n")
        return self.files[path]

    def touching(self, path, first, last, variable):
        """The comment that touches the lines of a definition, or nothing: just above them, or
        for a variable, and before that, at their end."""
        if path not in self.comments:
            self.comments[path] = comments_of(b"\n".join(self.lines(path)).decode("utf-8", errors="replace"))
        above, beside = self.comments[path]
        return variable and beside.get(last) or above.get(first, "")


# The kinds of the names, as the model numbers them: a field, a global variable,
# a class, a function, a method declared without a body, a typedef, an
# enumeration, one of its constants, a macro, a local variable or parameter.
KINDS = {"m": 0, "v": 1, "c": 2, "f": 3, "g": 4, "t": 5, "e": 6, "k": 7, "x": 8, "l": 9}
IDENT = re.compile(rb"~?[A-Za-z_][A-Za-z_0-9]*")


def char_col(raw_line, byte_col):
    """libclang counts columns in bytes; the page counts characters."""
    return len(raw_line[:byte_col - 1].decode("utf-8", errors="replace"))


def name_position(step, raw_lines, first):
    """Where the name of the callee is written, as (line offset in the body, char column),
    or None when the text does not show it there (a macro, an implicit constructor)."""
    line, col = step.get("at") or (step["line"], step["col"])
    if not first <= line < first + len(raw_lines):
        return None
    raw = raw_lines[line - first]
    name = step["name"].encode()
    if raw[col - 1:col - 1 + len(name)] != name:
        i = raw.find(name, col - 1)
        if i < 0:
            return None
        col = i + 1
    return [line - first, char_col(raw, col), len(step["name"])]


def build(index, root, entry_name, infra, link, describe):
    functions = index["functions"]
    overriders = overriders_of(functions)
    index_classes = index.get("classes", {})
    index_vars = index.get("variables", {})
    index_typedefs, index_enums, index_macros = index.get("typedefs", {}), index.get("enums", {}), index.get("macros", {})
    usrs, index_names = index.get("usrs", []), index.get("names", {})

    def is_infra(f):
        return f["file"].startswith(tuple(infra))

    entries = [u for u, f in functions.items() if f["qname"] == entry_name or f["name"] == entry_name]
    if len(entries) != 1:
        raise SystemExit(f"entry {entry_name!r}: {len(entries)} functions of that name")
    entry = entries[0]
    kept = reachable(entry, functions, overriders, is_infra)
    sources = Sources(root)

    # What holds a field, a method declared without a body, a constant.
    field_owner, field_rec, method_owner, const_owner = {}, {}, {}, {}
    for c, rec in index_classes.items():
        for fd in rec.get("fields", []):
            field_owner[fd["usr"]] = c
            field_rec[fd["usr"]] = fd
        for md in rec.get("methods", []):
            if md["usr"] not in functions:
                method_owner.setdefault(md["usr"], (c, md))
    for e, rec in index_enums.items():
        for k in rec.get("constants", []):
            const_owner[k["usr"]] = (e, k)
    tables = {"f": functions, "c": index_classes, "t": index_typedefs, "e": index_enums, "v": index_vars, "x": index_macros}

    def definition(kind, key):
        """The text a name leads to, as (table, usr): a body, the declaration of
        a class (for a field, a method without a body), of an enumeration (for a
        constant), of a typedef, a global variable, a macro. None for a local (its
        definition is in the text itself) and for what the index does not hold."""
        if kind == "l":
            return None
        usr = usrs[key]
        if kind == "f":
            if usr in functions:
                return "f", usr
            return ("c", method_owner[usr][0]) if usr in method_owner else None
        if kind == "m":
            return ("c", field_owner[usr]) if usr in field_owner else None
        if kind == "k":
            return ("e", const_owner[usr][0]) if usr in const_owner else None
        return (kind, usr) if usr in tables.get(kind, ()) else None

    # The names of each file, by line.
    name_lines = {path: [r[0] for r in rs] for path, rs in index_names.items()}

    def names_in(path, first, last):
        rs = index_names.get(path, [])
        lines = name_lines.get(path, [])
        return rs[bisect_left(lines, first):bisect_right(lines, last)]

    def place(table, usr):
        rec = tables[table][usr]
        return rec["file"], rec["line"], rec.get("end", rec["line"])

    # A local named in a text nested in the body that declares it (a class
    # declared in a body, a method of that class): the innermost function whose
    # text holds both its declaration and the name.
    fn_spans = defaultdict(list)
    for u, f in functions.items():
        fn_spans[f["file"]].append((f["line"], f["end"], u))

    def enclosing(path, a, b):
        best = None
        for first, last, u in fn_spans.get(path, ()):
            if first <= min(a, b) and max(a, b) <= last and (best is None or last - first < best[1] - best[0]):
                best = (first, last, u)
        return best[2] if best else None

    # The model is closed under the names: from the bodies of the slice, every
    # text named in a text of the model is in it; and with a body, its class and
    # the functions its calls may run (a virtual call: the methods that override).
    texts = {k: set() for k in tables}
    queue = deque(("f", u) for u in sorted(kept))
    while queue:
        table, usr = queue.popleft()
        if usr in texts[table]:
            continue
        texts[table].add(usr)
        path, first, last = place(table, usr)
        for r in names_in(path, first, last):
            if r[2] == "l" and not first <= r[3] <= last:
                u = enclosing(path, r[3], r[0])
                if u is not None and u not in texts["f"]:
                    queue.append(("f", u))
                continue
            d = definition(r[2], r[3])
            if d is not None and d[1] not in texts[d[0]]:
                queue.append(d)
        if table == "f":
            f = functions[usr]
            if f.get("class") in index_classes:
                queue.append(("c", f["class"]))
            for s in f["steps"]:
                for t in targets(s, functions, overriders):
                    if not is_infra(functions[t]):
                        queue.append(("f", t))
        elif table == "c":
            queue.extend(("c", b) for b in index_classes[usr]["bases"] if b in index_classes)

    files, file_index = [], {}

    def file_no(path):
        if path not in file_index:
            file_index[path] = len(files)
            files.append(path)
        return file_index[path]

    # The functions: those of the slice first (the unfolding), then the others.
    slice_order = sorted(kept, key=lambda u: (functions[u]["file"], functions[u]["line"], u))
    other_order = sorted(texts["f"] - kept, key=lambda u: (functions[u]["file"], functions[u]["line"], u))
    order = slice_order + other_order
    number = {u: i for i, u in enumerate(order)}   # a function is its rank in the model
    guards, guard_index = [], {}                     # a guard is its rank in the table of guards

    def guard(text):
        if text not in guard_index:
            guard_index[text] = len(guards)
            guards.append(text)
        return guard_index[text]

    def by_name(table):
        return sorted(texts[table], key=lambda u: (tables[table][u]["qname"], u))
    class_order = by_name("c")
    class_number = {c: i for i, c in enumerate(class_order)}
    var_order, typedef_order, enum_order, macro_order = by_name("v"), by_name("t"), by_name("e"), by_name("x")
    var_number = {v: i for i, v in enumerate(var_order)}
    typedef_number = {v: i for i, v in enumerate(typedef_order)}
    enum_number = {v: i for i, v in enumerate(enum_order)}
    macro_number = {v: i for i, v in enumerate(macro_order)}
    field_order = [fd["usr"] for c in class_order for fd in index_classes[c].get("fields", [])]
    field_number = {fu: i for i, fu in enumerate(field_order)}
    methods, method_number, constants, constant_number = [], {}, [], {}

    def declared(rec, table):
        """The common part of a text: its file, its first and last lines, its comment (a
        macro has none in the index, and gets none here)."""
        out = {"f": file_no(rec["file"]), "l": rec["line"], "e": rec.get("end", rec["line"])}
        other = rec.get("declared", rec)
        given, before = last_block(other.get("comment") or "")
        own = sources.touching(rec["file"], out["l"], out["e"], table == "v") if table != "x" else ""
        if not own and other is not rec:
            own = rec["comment"]                        # behind an empty line
        first, second = comments_shown(clean_comment(own), given)
        if first:
            out["c"] = first
        if second:
            path, line = other["comment_at"]
            out["c2"] = [second, file_no(path), line + before]
        return out

    # Each name, as the model writes it: its kind and its target (see KINDS).
    def target(r):
        kind, key = r[2], r[3]
        if kind == "l":
            return KINDS["l"], key - r[0]               # the line of its declaration, from the name
        usr = usrs[key]
        if kind == "f":
            if usr in number:
                return KINDS["f"], number[usr]
            if usr in method_owner and method_owner[usr][0] in class_number:
                if usr not in method_number:
                    c, md = method_owner[usr]
                    method_number[usr] = len(methods)
                    methods.append({"n": md["name"], "k": class_number[c], "l": md["line"]})
                return KINDS["g"], method_number[usr]
            return None
        if kind == "m":
            return (KINDS["m"], field_number[usr]) if usr in field_number else None
        if kind == "k":
            if usr not in const_owner or const_owner[usr][0] not in enum_number:
                return None
            if usr not in constant_number:
                e, k = const_owner[usr]
                constant_number[usr] = len(constants)
                constants.append({"n": k["name"], "e": enum_number[e], "l": k["line"]})
            return KINDS["k"], constant_number[usr]
        numbers = {"c": class_number, "t": typedef_number, "e": enum_number, "v": var_number, "x": macro_number}[kind]
        return (KINDS[kind], numbers[usr]) if usr in numbers else None

    # The functions of the slice that assign a field, and those that name it
    # without assigning it: from the names of their bodies (a body nested in
    # another, a method of a local class, is its own).
    readers, writers = defaultdict(set), defaultdict(set)
    by_file = defaultdict(list)
    for u in order:
        by_file[functions[u]["file"]].append(u)
    for path, us in by_file.items():
        owner = {}
        for u in sorted(us, key=lambda u: -(functions[u]["end"] - functions[u]["line"])):
            for r in names_in(path, functions[u]["line"], functions[u]["end"]):
                owner[(r[0], r[1])] = u
        for r in index_names.get(path, []):
            u = owner.get((r[0], r[1]))
            if u in kept and r[2] == "m" and usrs[r[3]] in field_number:
                (writers if len(r) > 4 else readers)[usrs[r[3]]].add(number[u])

    out = []
    for usr in order:
        f = functions[usr]
        raw_lines = sources.lines(f["file"])[f["line"] - 1:f["end"]]
        rec = {"u": usr, "n": f["name"], "q": f["qname"]}
        rec.update(declared(f, "f"))
        if usr not in kept:
            rec["o"] = 2 if is_infra(f) else 1
        if f.get("class") in class_number:
            rec["k"] = class_number[f["class"]]
        rec["p"] = 1 if has_pourquoi(rec.get("c", "")) else 0
        steps = []
        for s in f["steps"]:
            ts = [number[t] for t in targets(s, functions, overriders) if t in number and not is_infra(functions[t])]
            marker = s.get("marker") or s.get("marker_end")
            if not ts and marker is None:
                continue
            step = {"n": s["name"], "l": s["line"]}
            if ts:
                step["t"] = ts if len(ts) > 1 else ts[0]
                at = name_position(s, raw_lines, f["line"])
                if at:
                    step["a"] = at
            if s.get("reference"):
                step["r"] = 1
            if s.get("self"):
                step["s"] = 1
            if s.get("guards"):
                step["g"] = [guard(g) for g in s["guards"]]
            if s.get("marker"):
                step["m"] = s["marker"]
            if s.get("marker_end"):
                step["me"] = s["marker_end"]
            steps.append(step)
        rec["s"] = steps
        out.append(rec)

    classes = []
    for c in class_order:
        ic = index_classes[c]
        rec = {"q": ic["qname"], "b": [class_number[b] for b in ic["bases"] if b in class_number]}
        rec.update(declared(ic, "c"))
        rec["p"] = 1 if has_pourquoi(rec.get("c", "")) else 0
        rec["d"] = [field_number[fd["usr"]] for fd in ic.get("fields", [])]
        rec["m"] = sorted(number[u] for u in order if functions[u].get("class") == c)
        classes.append(rec)
    fields = []
    for fu in field_order:
        fd, c = field_rec[fu], field_owner[fu]
        ic = index_classes[c]
        rec = {"n": fd["name"], "k": class_number[c], "t": fd["type"], "l": fd["line"]}
        raw_lines = sources.lines(ic["file"])[ic["line"] - 1:ic["end"]]
        at = name_position({"name": fd["name"], "line": fd["line"], "col": fd["col"]}, raw_lines, ic["line"])
        if at:
            rec["a"] = at
        if fd.get("class") in class_number:
            rec["y"] = class_number[fd["class"]]
        if fd.get("static"):
            rec["s"] = 1
        if writers.get(fu):
            rec["w"] = sorted(writers[fu])
        if readers.get(fu):
            rec["r"] = sorted(readers[fu])
        fields.append(rec)
    variables = []
    for v in var_order:
        iv = index_vars[v]
        rec = {"n": iv["name"], "q": iv["qname"], "t": iv["type"]}
        rec.update(declared(iv, "v"))
        if iv.get("class") in class_number:
            rec["k"] = class_number[iv["class"]]
        variables.append(rec)

    def plain(order_, table):
        recs = []
        for u in order_:
            r = tables[table][u]
            rec = {"n": r["name"], "q": r["qname"]}
            rec.update(declared(r, table))
            recs.append(rec)
        return recs
    typedefs, enums, macros = plain(typedef_order, "t"), plain(enum_order, "e"), plain(macro_order, "x")

    # The lines of the files that the texts of the model show, each once (a
    # method defined in its class is in the text of both): runs of lines.
    spans = defaultdict(list)
    for table, done in texts.items():
        for u in done:
            path, first, last = place(table, u)
            spans[path].append((first, last))
    src, names, skipped = [], [], []
    for path in sorted(spans, key=file_no):
        raw = sources.lines(path)
        runs = []
        for first, last in sorted(spans[path]):
            if runs and first <= runs[-1][1] + 1:
                runs[-1][1] = max(runs[-1][1], last)
            else:
                runs.append([first, last])
        for first, last in runs:
            src.append([file_no(path), first, [ln.decode("utf-8", errors="replace") for ln in raw[first - 1:last]]])
        # Its names in those lines: [line, from the previous name; char column; kind * 2 + write; target].
        flat, prev = [], 0
        for first, last in runs:
            for r in names_in(path, first, last):
                t = target(r)
                text = raw[r[0] - 1] if r[0] - 1 < len(raw) else b""
                if t is None or not IDENT.match(text, r[1] - 1):
                    continue
                flat += [r[0] - prev, char_col(text, r[1]), t[0] * 2 + (1 if len(r) > 4 else 0), t[1]]
                prev = r[0]
        names.append([file_no(path), flat])
        ranges = index.get("skipped", {}).get(path)
        if ranges:
            at = directives_of(b"\n".join(raw).decode("utf-8", errors="replace"))
            off = [x for x in branches(ranges, at) if any(x[0] < last and x[1] > first for first, last in runs)]
            if off:
                skipped.append([file_no(path), off])

    commented = sum(r["p"] for r in out[:len(slice_order)])
    return {
        "format": "ariane-model/3",
        "kind": "code",
        "source": {
            "describe": describe,
            "link": link,
            "entry": number[entry],
            "functions": len(slice_order),
            "with_pourquoi": commented,
            "infrastructure": infra,
            "indexed": len(functions),
        },
        "files": files,
        "guards": guards,
        "classes": classes,
        "fields": fields,
        "variables": variables,
        "typedefs": typedefs,
        "enums": enums,
        "constants": constants,
        "macros": macros,
        "methods": methods,
        "functions": out,
        "src": src,
        "names": names,
        "skipped": skipped,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--index", required=True, help="index JSON written by codeindex.py")
    ap.add_argument("--root", required=True, help="root of the sources the index was made from")
    ap.add_argument("--entry", default="main", help="the function the unfolding starts from")
    ap.add_argument("--infrastructure", default=os.path.join(os.path.dirname(__file__), "infrastructure.txt"))
    ap.add_argument("--link", default="", help="URL prefix of the sources, for links to a line (FILE#Lnn is appended)")
    ap.add_argument("--describe", default="", help="free text: repository, branch, commit")
    ap.add_argument("--out", required=True)
    ap.add_argument("--html", help="also write a standalone page embedding the model")
    ap.add_argument("--page", default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "index.html"),
                    help="the page to make standalone (default web/index.html; a maquette's index.html)")
    args = ap.parse_args()

    with open(args.index, encoding="utf-8") as fh:
        index = json.load(fh)
    model = build(index, args.root, args.entry, read_infrastructure(args.infrastructure),
                  args.link, args.describe or index.get("source", {}).get("describe", ""))
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(model, fh, ensure_ascii=False, separators=(",", ":"))
    s = model["source"]
    print(f"{args.out}: {s['functions']} functions reachable from {args.entry} "
          f"({s['with_pourquoi']} with a pourquoi), of {s['indexed']} indexed", file=sys.stderr)
    if args.html:
        with open(args.html, "w", encoding="utf-8") as fh:
            fh.write(standalone_page(model, args.page))


if __name__ == "__main__":
    main()

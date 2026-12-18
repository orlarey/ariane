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

The data of the slice (ariane-model/2): the classes its bodies name, whose
fields they touch, or of the global variables they use (`gGlobal`), with their
bases; each with its lines
(its declaration), its comment, its fields. A field (`fields`) has its class,
its type as written, its line, the place of its name in the lines of its
class, the class of its type when the model has it, the functions of the
slice that assign it (`w`) and those that use it without assigning it (`r`): a
function that does both is in both lists. Each function lists its
references to data (`d`): where the name is written in its lines, and what it
names (a field, a global variable, a class), assigned or not.
For each kept function the model holds what the page shows: its name, its
place, its comment and whether it says what the function is for (its pourquoi),
its steps in the order of the text with their guards, and its lines, with the
position of every call so that the page can make the name a link.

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


def clean_comment(raw):
    """The text of a comment, without its markers and decorations."""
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

    def lines(self, path):
        if path not in self.files:
            with open(os.path.join(self.root, path), "rb") as fh:
                self.files[path] = fh.read().split(b"\n")
        return self.files[path]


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

    def is_infra(f):
        return f["file"].startswith(tuple(infra))

    entries = [u for u, f in functions.items() if f["qname"] == entry_name or f["name"] == entry_name]
    if len(entries) != 1:
        raise SystemExit(f"entry {entry_name!r}: {len(entries)} functions of that name")
    entry = entries[0]
    kept = reachable(entry, functions, overriders, is_infra)

    sources = Sources(root)
    files, file_index = [], {}
    order = sorted(kept, key=lambda u: (functions[u]["file"], functions[u]["line"]))
    number = {u: i for i, u in enumerate(order)}   # a function is its rank in the model
    guards, guard_index = [], {}                     # a guard is its rank in the table of guards

    def guard(text):
        if text not in guard_index:
            guard_index[text] = len(guards)
            guards.append(text)
        return guard_index[text]

    # The classes of the kept methods, with their ancestors: a virtual call on the
    # object itself is resolved by walking up from the class of the object. And
    # the data of the slice: the classes its bodies name, whose fields they touch,
    # or of the global variables they use; with their bases.
    index_classes = index.get("classes", {})
    index_vars = index.get("variables", {})
    field_owner, field_rec = {}, {}
    for c, rec in index_classes.items():
        for fd in rec.get("fields", []):
            field_owner[fd["usr"]] = c
            field_rec[fd["usr"]] = fd
    used_vars = set()
    start = {functions[u]["class"] for u in kept if functions[u].get("class") in index_classes}
    for u in kept:
        for r in functions[u].get("refs", []):
            if r["kind"] == "field" and r["target"] in field_owner:
                start.add(field_owner[r["target"]])
            elif r["kind"] == "class" and r["target"] in index_classes:
                start.add(r["target"])
            elif r["kind"] == "var" and r["target"] in index_vars:
                used_vars.add(r["target"])
                if index_vars[r["target"]].get("class") in index_classes:
                    start.add(index_vars[r["target"]]["class"])
    class_order, seen_classes = [], set()
    stack = sorted(start)
    while stack:
        c = stack.pop()
        if c in seen_classes or c not in index_classes:
            continue
        seen_classes.add(c)
        class_order.append(c)
        stack.extend(index_classes[c]["bases"])
    class_order.sort(key=lambda c: (index_classes[c]["qname"], c))
    class_number = {c: i for i, c in enumerate(class_order)}
    var_order = sorted(used_vars, key=lambda v: (index_vars[v]["qname"], v))
    var_number = {v: i for i, v in enumerate(var_order)}
    field_order = [fd["usr"] for c in class_order for fd in index_classes[c].get("fields", [])]
    field_number = {fu: i for i, fu in enumerate(field_order)}
    readers, writers = defaultdict(set), defaultdict(set)
    for u in kept:
        for r in functions[u].get("refs", []):
            if r["kind"] == "field" and r["target"] in field_number:
                (writers if r.get("write") else readers)[r["target"]].add(number[u])
    classes = []
    for c in class_order:
        ic = index_classes[c]
        rec = {"q": ic["qname"], "b": [class_number[b] for b in ic["bases"] if b in class_number]}
        if "file" in ic:
            if ic["file"] not in file_index:
                file_index[ic["file"]] = len(files)
                files.append(ic["file"])
            raw_lines = sources.lines(ic["file"])[ic["line"] - 1:ic["end"]]
            rec["f"] = file_index[ic["file"]]
            rec["l"] = ic["line"]
            rec["x"] = [ln.decode("utf-8", errors="replace") for ln in raw_lines]
            comment = clean_comment(ic.get("comment") or "")
            if comment:
                rec["c"] = comment
            rec["p"] = 1 if has_pourquoi(comment) else 0
            rec["d"] = [field_number[fd["usr"]] for fd in ic.get("fields", [])]
            rec["m"] = sorted(number[u] for u in kept if functions[u].get("class") == c)
        classes.append(rec)
    fields = []
    for fu in field_order:
        fd, c = field_rec[fu], field_owner[fu]
        ic = index_classes[c]
        rec = {"n": fd["name"], "k": class_number[c], "t": fd["type"], "l": fd["line"]}
        if "line" in ic:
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
        rec = {"n": iv["name"], "q": iv["qname"], "t": iv["type"], "l": iv["line"]}
        if iv["file"] not in file_index:
            file_index[iv["file"]] = len(files)
            files.append(iv["file"])
        rec["f"] = file_index[iv["file"]]
        if iv.get("class") in class_number:
            rec["k"] = class_number[iv["class"]]
        comment = clean_comment(iv.get("comment") or "")
        if comment:
            rec["c"] = comment
        variables.append(rec)
    KIND = {"field": 0, "var": 1, "class": 2}

    out = []
    for usr in order:
        f = functions[usr]
        if f["file"] not in file_index:
            file_index[f["file"]] = len(files)
            files.append(f["file"])
        raw_lines = sources.lines(f["file"])[f["line"] - 1:f["end"]]
        rec = {
            "u": usr,
            "n": f["name"],
            "q": f["qname"],
            "f": file_index[f["file"]],
            "l": f["line"],
            "x": [ln.decode("utf-8", errors="replace") for ln in raw_lines],
        }
        if f.get("class") in class_number:
            rec["k"] = class_number[f["class"]]
        comment = clean_comment(f.get("comment") or "")
        if comment:
            rec["c"] = comment
        rec["p"] = 1 if has_pourquoi(comment) else 0
        steps = []
        for s in f["steps"]:
            ts = [number[t] for t in targets(s, functions, overriders) if t in kept]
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
        data = []
        for r in f.get("refs", []):
            target = (field_number.get(r["target"]) if r["kind"] == "field"
                      else var_number.get(r["target"]) if r["kind"] == "var" else class_number.get(r["target"]))
            if target is None:
                continue
            at = name_position(r, raw_lines, f["line"])
            if at is None:
                continue
            data.append(at + [KIND[r["kind"]], target] + ([1] if r.get("write") else []))
        if data:
            rec["d"] = data
        out.append(rec)

    commented = sum(r["p"] for r in out)
    return {
        "format": "ariane-model/2",
        "kind": "code",
        "source": {
            "describe": describe,
            "link": link,
            "entry": number[entry],
            "functions": len(out),
            "with_pourquoi": commented,
            "infrastructure": infra,
            "indexed": len(functions),
        },
        "files": files,
        "guards": guards,
        "classes": classes,
        "fields": fields,
        "variables": variables,
        "functions": out,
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

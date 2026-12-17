#!/usr/bin/env python3
"""Build Ariane's phase model from the phase timings that `faust -time` prints.

With -time, faust prints on stderr one line per marked phase, when the phase
ends:

    <tabs>end <label> (duration : <seconds>)

The number of leading tabs is the depth of the phase. Lines come in post-order:
the sub-phases of a phase end, and are printed, before the phase itself. The
tree of one compilation is rebuilt from that order; the trees of a corpus are
then merged into one model, the top of Ariane's unfolding.

Two inputs are accepted:

  --stderr FILE...   files holding the stderr of `faust -time` runs, one
                     compilation per file;
  --raw FILE --tag T the raw.tsv(.gz) of faust-migration's compile-time
                     campaigns (temps-compilation/compile-time.py), keeping the
                     rows of option set T; when a program was measured in
                     several rounds, its fastest round is kept.

Labels are not identifiers. A label that reports data ("eta iteration 1 : 0
projection(s) harvested") has its numbers replaced by N; a label repeated among
siblings ("L4 typeAnnotation" four times) is told apart by its rank among the
siblings of the same label, unless it repeats in a row: then it is a loop, one
step entered several times. A node's key is its label and that rank.

Output: a JSON model (format "ariane-model/0"), and optionally a standalone
HTML page that embeds it (--html), built from ../web.
"""

import argparse
import gzip
import json
import os
import re
import sys

PHASE_LINE = re.compile(r"^(\t*)end (.*) \(duration : ([0-9.eE+-]+)\)\s*$")
DATA_LABEL = re.compile(r"\s:\s")          # "name : data" — the label carries a report
NUMBER = re.compile(r"\d+")


def normalize(label):
    """The display name of a label: numbers become N when the label carries data."""
    return NUMBER.sub("N", label) if DATA_LABEL.search(label) else label


def rebuild(phases):
    """Rebuild the forest of one compilation from its post-order (depth, label, seconds)."""
    pending = {}                                    # depth -> nodes ended at that depth, waiting for their parent
    for depth, label, seconds in phases:
        children = pending.pop(depth + 1, [])
        pending.setdefault(depth, []).append(
            {"label": normalize(label), "time": seconds, "children": children})
    roots = pending.pop(0, [])
    # Nodes left at a depth > 0 have no parent in the trace: attach them to the root, in order.
    for depth in sorted(pending):
        roots.extend(pending[depth])
    return roots


def keyed(children):
    """Give each child its key: (label, rank among siblings of the same label).

    A label repeated in a row is a loop: one step, entered several times, so the
    repetitions share their key. A label that comes back after other phases is
    another step, with the next rank.
    """
    seen = {}
    out = []
    previous = None
    for child in children:
        label = child["label"]
        if label == previous:
            rank = seen[label] - 1
        else:
            rank = seen.get(label, 0)
            seen[label] = rank + 1
        previous = label
        out.append(((label, rank), child))
    return out


def new_node(name, key):
    return {"key": key, "name": name, "time": 0.0, "entries": 0, "programs": 0, "children": []}


def merge(into, children, program_seen):
    """Merge the children of one compilation into the model node `into`.

    The order of the model's children is the order of first appearance; a child
    unseen so far is inserted after the last child it followed in this compilation.
    """
    index = {tuple(c["key"]): i for i, c in enumerate(into["children"])}
    last = -1
    for key, child in keyed(children):
        if key in index:
            node = into["children"][index[key]]
            last = index[key]
        else:
            node = new_node(child["label"], list(key))
            into["children"].insert(last + 1, node)
            last += 1
            index = {tuple(c["key"]): i for i, c in enumerate(into["children"])}
        node["time"] += child["time"]
        node["entries"] += 1
        if id(node) not in program_seen:
            program_seen.add(id(node))
            node["programs"] += 1
        merge(node, child["children"], program_seen)


def finish(node, path=""):
    """Give every node its id (path of keys) and its self time; drop internal fields."""
    node["id"] = path or "/"
    kids_time = sum(c["time"] for c in node["children"])
    node["self"] = max(node["time"] - kids_time, 0.0) if node["children"] else 0.0
    for c in node["children"]:
        label, rank = c["key"]
        finish(c, f"{path}/{label}" + (f"#{rank + 1}" if rank else ""))
    del node["key"]
    return node


def read_stderr(files):
    for f in files:
        phases = []
        with open(f, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                m = PHASE_LINE.match(line.rstrip("\n"))
                if m:
                    phases.append((len(m.group(1)), m.group(2), float(m.group(3))))
        yield os.path.basename(f), phases


def read_raw(path, tag):
    opener = gzip.open if path.endswith(".gz") else open
    best = {}                                       # program -> (total, phases)
    header = None
    with opener(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#"):
                continue
            cols = line.rstrip("\n").split("\t")
            if header is None:
                header = cols
                continue
            row = dict(zip(header, cols))
            if row.get("kind") != "faust" or row.get("tag") != tag or not row.get("phases"):
                continue
            phases = []
            for item in row["phases"].split(";"):
                d, label, s = item.split("|", 2)
                phases.append((int(d), label, float(s)))
            total = sum(s for d, _, s in phases if d == 0)
            prog = row["entry"]
            if prog not in best or total < best[prog][0]:
                best[prog] = (total, phases)
    for prog in sorted(best):
        yield prog, best[prog][1]


def build(compilations, title):
    root = new_node(title, ["", 0])
    count = 0
    for _, phases in compilations:
        forest = rebuild(phases)
        if not forest:
            continue
        count += 1
        root["time"] += sum(n["time"] for n in forest)
        root["entries"] += 1
        root["programs"] += 1
        merge(root, forest, set())
    return finish(root), count


def standalone_page(model, web_dir):
    with open(os.path.join(web_dir, "index.html"), encoding="utf-8") as fh:
        html = fh.read()
    with open(os.path.join(web_dir, "ariane.css"), encoding="utf-8") as fh:
        css = fh.read()
    with open(os.path.join(web_dir, "ariane.js"), encoding="utf-8") as fh:
        js = fh.read()
    data = json.dumps(model, ensure_ascii=False).replace("</", "<\\/")
    html = html.replace('<link rel="stylesheet" href="ariane.css">', "<style>\n" + css + "</style>")
    html = html.replace('<script src="ariane.js"></script>', "<script>\n" + js + "</script>")
    return html.replace("/*__ARIANE_MODEL__*/null", data)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--stderr", nargs="+", metavar="FILE", help="stderr of faust -time, one compilation per file")
    src.add_argument("--raw", metavar="FILE", help="raw.tsv(.gz) of a compile-time campaign")
    ap.add_argument("--tag", help="option set to keep from --raw (e.g. ocpp)")
    ap.add_argument("--describe", default="", help="free text: faust version, options, corpus, machine")
    ap.add_argument("--out", required=True, help="model JSON to write")
    ap.add_argument("--html", help="also write a standalone page embedding the model")
    args = ap.parse_args()
    if args.raw and not args.tag:
        ap.error("--raw needs --tag")

    compilations = read_raw(args.raw, args.tag) if args.raw else read_stderr(args.stderr)
    root, count = build(compilations, "compilation d'un programme")
    model = {
        "format": "ariane-model/0",
        "source": {
            "kind": "faust -time",
            "input": os.path.basename(args.raw) if args.raw else f"{len(args.stderr)} stderr file(s)",
            "tag": args.tag or "",
            "describe": args.describe,
            "compilations": count,
        },
        "root": root,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(model, fh, ensure_ascii=False, indent=1)
    if args.html:
        web = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
        with open(args.html, "w", encoding="utf-8") as fh:
            fh.write(standalone_page(model, web))
    print(f"{args.out}: {count} compilation(s), {root['time']:.3f} s in marked phases", file=sys.stderr)


if __name__ == "__main__":
    main()

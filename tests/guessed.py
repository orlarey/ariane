#!/usr/bin/env python3
"""Judge of the guessed commands: does the page read what the build reads?

  guessed.py GUESSED REFERENCE [--lost 1.0]

GUESSED is the index that the page makes (tests/reader.js --out, reader/read.mjs), its
commands guessed from the files. REFERENCE is the index that extract/codeindex.py makes
of the same tree from the compile commands of its build.

It counts, of what the reference knows, what the guess does not: units, functions,
names, calls to a function of the project. It fails when a unit is forgotten, or when
more than --lost percent of the names are missing or lead elsewhere. What the guess has
in addition is not a fault: it reads the files that the build leaves out.
"""

import argparse
import json
import sys


def names(index):
    """{(file, line, column): what the name stands for}, the local names left out."""
    usrs = index["usrs"]
    return {(f, n[0], n[1]): usrs[n[3]] for f, l in index["names"].items() for n in l if n[2] != "l"}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("guessed")
    ap.add_argument("reference")
    ap.add_argument("--lost", type=float, default=1.0, help="percent of the names that may be lost")
    args = ap.parse_args()
    with open(args.guessed, encoding="utf-8") as fh:
        g = json.load(fh)
    with open(args.reference, encoding="utf-8") as fh:
        r = json.load(fh)
    forgotten = sorted({u["file"] for u in r["units"]} - {u["file"] for u in g["units"]})
    functions = [f for k, f in r["functions"].items() if k not in g["functions"]]
    a, b = names(g), names(r)
    missing = [at for at in b if at not in a]
    other = [at for at in b if at in a and a[at] != b[at]]
    # The calls that lead to a function of the project, caller by caller.
    calls = [(k, s["line"], s.get("col"), s["target"]) for k, f in r["functions"].items()
             for s in f["steps"] if s.get("target") in r["functions"]]
    have = {(k, s["line"], s.get("col"), s.get("target")) for k, f in g["functions"].items() for s in f["steps"]}
    lost = [c for c in calls if c not in have]

    def percent(n, of):
        return f"{len(n)} of {of} ({100 * len(n) / max(1, of):.2f} %)"
    print(f"units: {len(g['units'])} guessed, {len(r['units'])} in the build, {len(forgotten)} forgotten")
    print(f"lost functions: {percent(functions, len(r['functions']))}")
    print(f"lost names: {percent(missing + other, len(b))}, {len(other)} of them lead elsewhere")
    print(f"lost calls to the project: {percent(lost, len(calls))}")
    for f in forgotten:
        print("  forgotten: " + f)
    files = {}
    for at in missing + other:
        files[at[0]] = files.get(at[0], 0) + 1
    for f, n in sorted(files.items(), key=lambda x: -x[1])[:8]:
        print(f"  {n} names lost in {f}")
    return 1 if forgotten or 100 * len(missing + other) > args.lost * len(b) else 0


if __name__ == "__main__":
    sys.exit(main())

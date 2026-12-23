#!/usr/bin/env python3
"""The judge of the C++ reader: on the same units, with the same commands, it must
say exactly what extract/codeindex.py says.

  reader.py --reader READER --compile-commands build/compile_commands.json --root ROOT --project compiler/
            [--every N] [--jobs 4]

READER is the program compiled from reader/reader.cpp for this machine, or a
command that behaves like it (reader/read.mjs runs the WebAssembly one). Each unit
is read alone by both, with the names of all its files, and compared table by
table. The differences are counted, and the first ones shown; the exit code is 1
when there is one.
"""

import argparse
import json
import multiprocessing
import os
import shlex
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "extract"))
import codeindex as ix      # noqa: E402

TABLES = ("functions", "decl_comments", "classes", "variables", "typedefs", "enums", "macros", "names", "skipped")


def differences(a, b, at=""):
    """The places where two values differ, as text."""
    if isinstance(a, dict) and isinstance(b, dict):
        for k in a.keys() | b.keys():
            if k not in a or k not in b:
                yield f"{at}/{k}: only in {'the reader' if k not in a else 'codeindex.py'}"
            else:
                yield from differences(a[k], b[k], f"{at}/{k}")
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            yield from differences(x, y, f"{at}/{i}")
    elif a != b:
        yield f"{at}: {str(a)[:160]!r} / {str(b)[:160]!r}"


def tables(answer):
    """The tables of codeindex.py, from the pieces of an answer (see reader.cpp)."""
    out = {t: {} for t in TABLES}
    for file, facts, names in answer.get("pieces", []):
        for t, records in (answer["texts"][facts] if facts else {}).items():
            if t == "skipped":
                out[t][file] = records
            else:
                out[t].update(records)
        out["skipped"].setdefault(file, [])
        if names:
            out["names"][file] = answer["texts"][names]
    return out


def judge(job):
    entry, root, project, reader = job
    ix._named.clear()
    unit, mine, errors, slow = ix.parse_unit(entry)
    path = os.path.join(entry["directory"], entry["file"])
    with tempfile.NamedTemporaryFile("w", suffix=".txt") as fh:
        fh.write("\n".join([root, project, path] + ix.compile_args(entry)) + "\n")
        fh.flush()
        t0 = time.time()
        r = subprocess.run(reader + [fh.name], capture_output=True, text=True, cwd=entry["directory"])
        fast = time.time() - t0
    try:
        other = json.loads(r.stdout)
    except ValueError:
        return unit, 0, [f"{unit}: no answer from the reader (code {r.returncode}): {(r.stdout + r.stderr)[-300:]}"], slow, fast
    mine, theirs = json.loads(json.dumps(mine)), tables(other)
    facts = sum(len(v) for v in mine["names"].values()) + sum(len(f["steps"]) for f in mine["functions"].values()) \
        + sum(len(mine[t]) for t in TABLES if t not in ("names", "skipped")) + sum(map(len, mine["skipped"].values()))
    found = [d for t in TABLES for d in differences(mine[t], theirs[t], f"{unit} {t}")]
    if errors != other.get("errors"):
        found.append(f"{unit} errors: {errors} / {other.get('errors')} {other.get('first_error', '')}")
    return unit, facts, found, slow, fast


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--reader", required=True)
    ap.add_argument("--compile-commands", required=True)
    ap.add_argument("--root", required=True)
    ap.add_argument("--project", default="compiler/")
    ap.add_argument("--every", type=int, default=1, help="judge one unit out of N")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    args = ap.parse_args()
    root = os.path.realpath(args.root)
    project = os.path.realpath(os.path.join(root, args.project))
    with open(args.compile_commands) as fh:
        entries = [e for e in json.load(fh)
                   if os.path.realpath(os.path.join(e["directory"], e["file"])).startswith(project)]
    jobs = [(e, root, args.project, [os.path.abspath(x) if os.path.exists(x) else x for x in shlex.split(args.reader)]) for e in entries[::args.every]]
    facts = bad = 0
    slow = fast = 0.0
    shown = []
    with multiprocessing.Pool(args.jobs, initializer=ix.init_worker, initargs=(root, project)) as pool:
        for unit, n, found, s, f in pool.imap_unordered(judge, jobs):
            facts, bad, slow, fast = facts + n, bad + len(found), slow + s, fast + f
            shown += found[:3]
    for d in shown[:30]:
        print("  " + d)
    print(f"{len(jobs)} units, {facts} facts, {bad} differences; codeindex.py {slow:.0f} s, the reader {fast:.0f} s")
    return 1 if bad or not jobs else 0


if __name__ == "__main__":
    sys.exit(main())

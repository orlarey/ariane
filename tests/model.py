#!/usr/bin/env python3
"""Judge of the model made in the page (web/cxx/model.js): from the same index and the same files, it is
the one of extract/codemodel.py.

  model.py --index index.json --root ROOT [--entry main]

It has more (the keys of the declarations, the list of the points of departure), left out of the comparison.
The model of the whole project (every text, reached or not) is then checked against it: the same walk, the
same texts for what both hold, and no name that leads out.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "extract"))
import codemodel  # noqa: E402

RUN = """
import fs from "node:fs"; import path from "node:path";
import { model } from "%s";
const [index, root, out, entry, infra, whole] = process.argv.slice(2);
const x = JSON.parse(fs.readFileSync(index, "utf8")), files = new Map();
for (const p of new Set([...Object.keys(x.names), ...["functions", "classes", "typedefs", "enums", "variables", "macros"].flatMap((t) => Object.values(x[t]).map((r) => r.file))]))
  files.set(p, new Uint8Array(fs.readFileSync(path.join(root, p))));
const entries = Object.keys(x.functions).filter((u) => x.functions[u].qname === entry || x.functions[u].name === entry), t = performance.now();
const m = model(x, files, { entries, infrastructure: JSON.parse(infra), whole: whole === "whole" });
console.error((whole || "walk") + ": " + m.functions.length + " functions, " + (performance.now() - t).toFixed(0) + " ms");
fs.writeFileSync(out, JSON.stringify(m));
"""


def differences(mine, other, at, out):
    if isinstance(mine, dict) and isinstance(other, dict):
        for k in sorted(mine.keys() | other.keys()):
            differences(mine.get(k), other.get(k), f"{at}/{k}", out)
    elif isinstance(mine, list) and isinstance(other, list) and len(mine) == len(other):
        for i, (a, b) in enumerate(zip(mine, other)):
            differences(a, b, f"{at}/{i}", out)
    elif mine != other:
        out.append(f"{at}: {str(mine)[:120]!r} / {str(other)[:120]!r}")


def comparable(m):
    """A model of the page, without what the one of codemodel.py does not have."""
    m = dict(m, format="ariane-model/3", source={k: v for k, v in m["source"].items() if k not in ("language", "entries")})
    for t in ("classes", "variables", "typedefs", "enums", "macros"):
        m[t] = [{k: v for k, v in r.items() if k != "u"} for r in m[t]]
    return m


def judge(index_path, root, entry, infra, node="node"):
    with open(index_path, encoding="utf-8") as fh:
        index = json.load(fh)
    python = codemodel.build(index, root, entry, infra, "", "")
    for k in ("link", "describe"):
        del python["source"][k]
    out, made = [], {}
    with tempfile.TemporaryDirectory() as tmp:
        script = os.path.join(tmp, "run.mjs")
        with open(script, "w", encoding="utf-8") as fh:
            fh.write(RUN % os.path.join(os.path.dirname(HERE), "web", "cxx", "model.js"))
        for whole in ("", "whole"):
            to = os.path.join(tmp, "model.json")
            subprocess.run([node, script, index_path, root, to, entry, json.dumps(infra), whole], check=True)
            with open(to, encoding="utf-8") as fh:
                made[whole] = json.load(fh)
    differences(json.loads(json.dumps(python)), comparable(made[""]), "", out)
    walk, whole = made[""], made["whole"]
    n = walk["source"]["functions"]
    # The same walk: the same functions in the same order; their steps, by the keys of what they run.
    if n != whole["source"]["functions"] or len(whole["functions"]) != len(index["functions"]):
        out.append(f"whole: {whole['source']['functions']} functions of the walk, {len(whole['functions'])} in all")

    def runs(m, f):
        return [[s["n"], s["l"], s.get("a"), [m["functions"][t]["u"] for t in (s["t"] if isinstance(s["t"], list) else [s["t"]])]]
                for s in f["s"] if "t" in s]
    for a, b in zip(walk["functions"][:n], whole["functions"][:n]):
        if (a["u"], a.get("c"), a["l"], a["e"], runs(walk, a)) != (b["u"], b.get("c"), b["l"], b["e"], runs(whole, b)):
            out.append(f"whole: {a['q']} is not the same")
    names = sum(len(flat) // 4 for _, flat in whole["names"])
    if names < sum(len(flat) // 4 for _, flat in walk["names"]):
        out.append("whole: names were lost")
    return out, len(python["functions"]), names


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--index", required=True)
    ap.add_argument("--root", required=True)
    ap.add_argument("--entry", default="main")
    ap.add_argument("--infrastructure", default=os.path.join(os.path.dirname(HERE), "extract", "infrastructure.txt"))
    args = ap.parse_args()
    out, functions, names = judge(args.index, args.root, args.entry, codemodel.read_infrastructure(args.infrastructure))
    for d in out[:20]:
        print(d)
    print(f"{functions} functions compared, {names} names in the whole project, {len(out)} differences")
    return 1 if out else 0


if __name__ == "__main__":
    sys.exit(main())

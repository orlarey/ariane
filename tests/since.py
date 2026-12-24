#!/usr/bin/env python3
"""Judge of the comparison of two versions (web/since.js), on whole models of C++, against L-APPLICATION-WEB.md.

    tests/since.py MODEL.json            changes planted in one version
    tests/since.py OLD.json NEW.json     two versions of the same project

  - planted: in a copy of the model, functions taken at random are renamed, moved to another file, given one more parameter,
    changed with their comment or without it, commented again, laid out again, taken away, added; the page finds these
    changes, each with its state, and nothing else. The fingerprints are those that the page computes.
  - two versions: the definition, written again here in another way, gives the same states, the same pairs and the same
    entities taken away; and the texts agree, spaces and comment marks left out: those of an entity unchanged are equal,
    those of an entity changed are not.
"""
import json
import os
import random
import re
import subprocess
import sys
import tempfile
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prints import digest, page as prints, scan  # noqa: E402

SORTS = {"functions": "fonction", "classes": "classe", "typedefs": "typedef", "enums": "énumération", "variables": "variable globale", "macros": "macro"}
SILENT = digest("")


def entities(path):
    """Those that have a text and are reached: { id, q, sort, file, line, x: the text, name, said: the comments above }; of two
    that have the same identifier, the last one, as in the page."""
    with open(path, encoding="utf-8") as f:
        model = json.load(f)
    source, out = {}, {}
    for fi, first, lines in model["src"]:
        source.setdefault(fi, []).append((first, lines))
    for table, sort in SORTS.items():
        for rec in model[table]:
            x = next((t[rec["l"] - a:rec["e"] - a + 1] for a, t in source.get(rec.get("f"), []) if "e" in rec and a <= rec["l"] and rec["e"] < a + len(t)), None)
            if x and not rec.get("o"):
                name = rec.get("u") or (rec["q"] if sort == "fonction" else sort + " " + rec["q"])
                out[name] = {"id": name, "q": rec["q"], "sort": sort, "file": model["files"][rec["f"]], "line": rec["l"], "x": x,
                            "name": rec.get("n") or re.sub(r"<.*$", "", rec["q"]).split("::")[-1], "said": [t for t in (rec.get("c"), (rec.get("c2") or [None])[0]) if t]}
    return list(out.values())


def printed(units):
    """What the page keeps of each: its fingerprints in place of its text."""
    return [{**{k: u[k] for k in ("id", "q", "sort", "file", "line")}, "h": h, "c": c} for u, (h, c) in zip(units, prints([[u["x"], u["name"], u["said"]] for u in units]))]


def by_page(pairs):
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(pairs, f)
        f.flush()
        return json.loads(subprocess.run(["node", os.path.join(HERE, "since.js"), "do", f.name], check=True, capture_output=True, text=True).stdout)


def compare(before, now):
    """The definition: pairs by identifier; then, as long as there are some, those that are alone on each side for a pass."""
    pairs, old, new = {}, {u["id"]: u for u in before}, {u["id"]: u for u in now}
    for i in old.keys() & new.keys():
        pairs[i] = i
    asks = [lambda u: (u["sort"], u["q"], u["file"], u["h"]), lambda u: (u["sort"], u["h"]), lambda u: (u["sort"], u["q"], u["file"])]
    more = True
    while more:
        more = False
        for ask in asks:
            taken = set(pairs.values())
            olds, news = [i for i in old if i not in taken], [i for i in new if i not in pairs]
            how_many = [Counter(ask(t[i]) for i in l) for t, l in ((old, olds), (new, news))]
            place = {ask(old[i]): i for i in olds}
            for i in news:
                k = ask(new[i])
                if how_many[0][k] == 1 and how_many[1][k] == 1:
                    pairs[i], more = place[k], True
    states = {}
    for i, u in new.items():
        if i not in pairs:
            states[i] = ["nouvelle", None, False]
            continue
        f = old[pairs[i]]
        kinds = [k for k, differs in (("changée", f["h"] != u["h"]), ("recommentée", f["c"] != u["c"]), ("renommée", f["q"] != u["q"]), ("déplacée", f["file"] != u["file"])) if differs]
        if kinds:
            states[i] = [kinds[0], f["id"], kinds[0] == "changée" and f["c"] == u["c"] != SILENT]
    return {"states": states, "gone": sorted(old.keys() - set(pairs.values()))}


def planted(path, rng):
    """One version, the next one, and what is expected of their comparison."""
    before = entities(path)
    kept = printed(before)
    bodies, names = Counter((u["sort"], u["h"]) for u in kept), Counter((u["sort"], u["q"], u["file"]) for u in kept)
    # Those that can be told from the others: a body and a name of their own, some code between braces, a name that their code says,
    # and that neither their comments nor their strings do.
    def told_apart(i, u):
        text, says = "\n".join(u["x"]), r"\b%s\b" % u["name"]
        return (u["sort"] == "fonction" and bodies["fonction", kept[i]["h"]] == 1 and names["fonction", u["q"], u["file"]] == 1 and re.fullmatch(r"\w+", u["name"]) and text.rstrip().endswith("}")
                and "#" not in text and 0 < len(re.findall(says, text)) == scan(text)[0].count(u["name"]) and not re.search(says, "\n".join(u["said"])))
    order, free = list(range(len(before))), []
    rng.shuffle(order)
    for i in order:
        if len(free) < 400 and told_apart(i, before[i]):
            free.append(i)
    kinds = ["renommée", "déplacée", "paramètre", "corps", "corps et commentaire", "commentaire", "espaces", "retirée", "nouvelle", "renommée et recommentée"]
    each = min(40, len(free) // len(kinds))
    now, states, gone = {i: dict(u) for i, u in enumerate(before)}, {}, []
    for n, i in enumerate(free[:each * len(kinds)]):
        kind, u, was = kinds[n % len(kinds)], now[i], before[i]
        renamed = lambda name: {"id": was["id"] + "~" + name, "q": was["q"][:len(was["q"]) - len(was["name"])] + name, "name": name, "x": [re.sub(r"\b%s\b" % was["name"], name, l) for l in was["x"]]}
        longer = was["x"][:-1] + [re.sub(r"\}\s*$", " planted_%d(); }" % n, was["x"][-1])]
        if kind == "renommée":
            u.update(renamed("planted_name_%d" % n))
            states[u["id"]] = [kind, was["id"], False]
        elif kind == "renommée et recommentée":
            u.update(renamed("planted_name_%d" % n), said=["Planted comment %d." % n])
            states[u["id"]] = ["recommentée", was["id"], False]
        elif kind == "déplacée":
            u.update(id=was["id"] + "~moved", file="planted/%d.cpp" % n)
            states[u["id"]] = [kind, was["id"], False]
        elif kind == "paramètre":
            u.update(id=was["id"] + "~long", x=longer)
            states[u["id"]] = ["changée", was["id"], kept[i]["c"] != SILENT]
        elif kind == "corps":
            u["x"] = longer
            states[u["id"]] = ["changée", was["id"], kept[i]["c"] != SILENT]
        elif kind == "corps et commentaire":
            u.update(x=longer, said=["Planted comment %d." % n])
            states[u["id"]] = ["changée", was["id"], False]
        elif kind == "commentaire":
            u["said"] = ["Planted comment %d." % n]
            states[u["id"]] = ["recommentée", was["id"], False]
        elif kind == "espaces":
            u.update(x=[("  " + l if l.strip() else l) for l in was["x"]] + [""], line=was["line"] + 3)
        elif kind == "retirée":
            del now[i]
            gone.append(was["id"])
        else:
            name = "planted_new_%d" % n
            now[len(before) + n] = {**was, **renamed(name), "x": ["int %s(int x)" % name, "{", "  return x + %d;" % n, "}"]}
            states[now[len(before) + n]["id"]] = ["nouvelle", None, False]
    after = list(now.values())
    rng.shuffle(after)
    return kept, printed(after), {"states": states, "gone": sorted(gone)}, each * len(kinds)


def differences(got, want, what):
    out = ["%s: %s is %s and not %s" % (what, i, got["states"].get(i), want["states"].get(i)) for i in sorted(got["states"].keys() | want["states"].keys()) if got["states"].get(i) != want["states"].get(i)]
    return out + ["%s: %s, taken away or not" % (what, i) for i in sorted(set(got["gone"]) ^ set(want["gone"]))]


def main():
    paths, failures, rng = sys.argv[1:], [], random.Random(int(os.environ.get("SEED", "7")))
    name = os.path.basename(paths[-1])
    rounds = [planted(paths[-1], rng) for _ in range(3)]
    results = by_page([[a, b] for a, b, _, _ in rounds])
    for (a, b, want, n), got in zip(rounds, results):
        failures += differences(got, want, "planted")
        failures += differences(compare(a, b), want, "planted, computed here")
    print("%s: %d entities; %d changes planted, 3 times" % (name, len(rounds[0][0]), rounds[0][3]))
    if len(paths) == 2:
        old, new = (entities(p) for p in paths)
        before, now = printed(old), printed(new)
        got = by_page([[before, now]])[0]
        failures += differences(got, compare(before, now), "two versions")
        # The texts, by eyes that know nothing of lexemes.
        bare = lambda u: re.sub(r"[\s/*!<\\]", "", re.sub(r"\b%s\b" % re.escape(u["name"]), "\1", "\n".join(u["said"] + u["x"])))
        was = {u["id"]: u for u in old}
        for u in new:
            state, pair, _ = got["states"].get(u["id"], (None, u["id"], None))
            if state == "nouvelle" or pair not in was:
                continue
            equal, exact = bare(was[pair]) == bare(u), (was[pair]["said"], was[pair]["x"]) == (u["said"], u["x"])
            if state in (None, "renommée", "déplacée") and not equal:
                failures.append("two versions: %s is said unchanged, and its text differs" % u["q"])
            if state in ("changée", "recommentée") and exact:
                failures.append("two versions: %s is said %s, and its text is the same" % (u["q"], state))
        count = Counter((s[0], "fonction" if u["sort"] == "fonction" else "déclaration") for u in new for s in [got["states"].get(u["id"])] if s)
        print("%s, then %s: %s; %d taken away" % (os.path.basename(paths[0]), name, ", ".join("%d %s (%s)" % (n, k[0], k[1]) for k, n in sorted(count.items())), len(got["gone"])))
    for f in failures[:20]:
        print("FAILED " + f)
    print("%d failures" % len(failures) if failures else "ok")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()

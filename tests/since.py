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
  - lines: in functions taken at random, one line is added, changed or taken away, or a comment; the page marks this one and no
    other. In two versions, for each entity changed: with its old lines back in each place, the new text has the lexemes of the
    old one; without what is gone and what is new, both have the same; and as many lines and lexemes stay as is possible,
    counted here in another way.
"""
import functools
import json
import os
import random
import re
import subprocess
import sys
import tempfile
from bisect import bisect_left
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prints import digest, page as prints, scan  # noqa: E402

SORTS = {"functions": "fonction", "classes": "classe", "typedefs": "typedef", "enums": "énumération", "variables": "variable globale", "macros": "macro"}
SILENT = digest("")


@functools.lru_cache(maxsize=None)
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


def lines_by_page(pairs):
    """The places where texts have changed, as the page finds them; pairs: two entities each."""
    text = lambda u: {"name": u["name"], "lines": u["x"], "said": u["said"], "marks": None}
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump([[text(a), text(b)] for a, b in pairs], f)
        f.flush()
        return json.loads(subprocess.run(["node", os.path.join(HERE, "since.js"), "lines", f.name], check=True, capture_output=True, text=True).stdout)


def lexemes(u, lines=None):
    """Of the text of an entity, or of other lines in its place: its lexemes, its own name left out."""
    own = re.sub(r"<.*$", "", re.sub(r"^~", "", u["name"]))
    return ["\1" if t == own else t for t in scan("\n".join(u["x"] if lines is None else lines))[0]]


def longest(a, b):
    """The length of the longest common list: by the places of what they have in common, taken from the left (Hunt and Szymanski)."""
    where, ends = {}, []
    for j, t in enumerate(b):
        where.setdefault(t, []).append(j)
    for t in a:
        for j in reversed(where.get(t, ())):
            k = bisect_left(ends, j)
            ends[k:k + 1] = [j]
    return len(ends)


def by_line(u):
    """The lines that hold code, each as what it holds; None when a lexeme is written on several lines."""
    spans, text, rows, line, at = [], "\n".join(u["x"]), {}, 0, 0
    code = scan(text, spans)[0]
    own, where = re.sub(r"<.*$", "", re.sub(r"^~", "", u["name"])), iter(spans)
    for t in code:
        if t == "\n":                      # the end of a directive, which has no place there: on the line it ends
            while text.split("\n")[line].endswith("\\"):
                line, at = line + 1, text.index("\n", at) + 1
        else:
            a, b = next(where)
            line, at = line + text.count("\n", at, a), a
            if "\n" in text[a:b]:
                return None
        rows.setdefault(line, []).append("\1" if t == own else t)
    return rows


def judge_lines(f, g, got):
    """What is wrong in the places that the page has found between two texts."""
    code, out = got["code"], []
    before, drop = {}, set()
    for p in code:
        before.setdefault(p["before"], []).extend(f["x"][l] for l in p["old"])
        drop.update(p["now"])
    back = [l for i, t in enumerate(g["x"]) for l in before.get(i, []) + ([] if i in drop else [t])] + before.get(None, [])
    if lexemes(f, back) != lexemes(f) and f["name"] == g["name"]:
        out.append("the old code is not found again")
    if (lexemes(f) != lexemes(g)) != bool(code):
        out.append("a place, or none, against the lexemes")
    a, b = by_line(f), by_line(g)
    if a is None or b is None:
        return out
    kept = lambda rows, side: {l: r for l, r in rows.items() if not any(l in p[side] for p in code)}
    keys = lambda rows: ["\0".join(r) for _, r in sorted(rows.items())]
    stay = [keys(kept(a, "old")), keys(kept(b, "now"))]
    best = longest(keys(a), keys(b))
    if sum(len(x) for x in stay) and "\0".join(stay[0]) != "\0".join(stay[1]):
        out.append("lines not marked that differ")
    if min(map(len, stay)) < best:
        out.append("%d lines stay, and %d could" % (min(map(len, stay)), best))
    for p in code:
        x, y = [t for l in p["old"] for t in a[l]], [t for l in p["now"] for t in b[l]]
        cut = lambda u, away: "".join("".join(c for i, c in enumerate(u["x"][l]) if not any(m == l and s <= i < s + n for m, s, n in away)) for l in (p["old"] if u is f else p["now"]))
        if len(x) * len(y) <= 16e6 and (len(x) - len(p["gone"]) != longest(x, y) or len(y) - len(p["fresh"]) != longest(x, y)):
            out.append("lexemes that stay: %d and %d, and %d could" % (len(x) - len(p["gone"]), len(y) - len(p["fresh"]), longest(x, y)))
        left, right = ([t for t in scan(re.sub(r"\s+", " ", cut(u, away)))[0]] for u, away in ((f, p["gone"]), (g, p["fresh"])))
        if "".join(left).replace(f["name"], "\1") != "".join(right).replace(g["name"], "\1") and not any("//" in l or "/*" in l for u, w in ((f, "old"), (g, "now")) for l in (u["x"][i] for i in p[w])):
            out.append("what is neither gone nor new differs: %r and %r" % ("".join(left)[:80], "".join(right)[:80]))
    return out


def planted_lines(units, rng):
    """Functions with one line changed: [before, now, the lines that the page must mark, those that were there], by code or by comment."""
    out, free = [], [u for u in units if u["sort"] == "fonction" and len(u["x"]) > 4 and "\\" not in "".join(u["x"]) and by_line(u) is not None]
    for n, u in enumerate(rng.sample(free, min(400, len(free)))):
        rows, x = sorted(by_line(u)), list(u["x"])
        at = rng.choice(rows[1:])
        kind = ("added", "changed", "gone", "comment")[n % 4]
        whole = rows and not re.search(r"/\*|\*/", "\n".join(x))             # no comment of several lines to fall into
        if not whole:
            continue
        if kind == "added":
            x.insert(at, "  planted_%d();" % n)
            want = [[], [at], at + 1]
        elif kind == "changed":
            x[at] = "planted_%d(); " % n + x[at]
            want = [[at], [at], None]
        elif kind == "gone":
            if by_line(u)[at] in (by_line(u)[l] for l in rows if l != at) or "//" in x[at] or at == rows[-1]:
                continue                                            # another line is the same: either may be said gone; a comment goes too; the last one, and the end of a directive above it goes with it
            del x[at]
            want = [[at], [], None]
        else:
            x.insert(at, "  // Planted words %d." % n)
            want = [[], [at], None]
        out.append((u, {**u, "x": x}, kind, want))
    return out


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
    cases = planted_lines(entities(paths[-1]), rng)
    for (f, g, kind, (old, new, _)), got in zip(cases, lines_by_page([c[:2] for c in cases])):
        mine, other = (got["words"], got["code"]) if kind == "comment" else (got["code"], got["words"])
        if len(mine) != 1 or other or got["head"] or [mine[0]["old"], mine[0]["now"]] != [old, new]:
            failures.append("a line %s in %s: %s and not %s" % (kind, f["q"], got, [old, new]))
        elif kind != "comment":
            failures += ["a line %s in %s: %s" % (kind, f["q"], w) for w in judge_lines(f, g, got)]
    print("%d lines planted" % len(cases))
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
        pairs = [(was[s[1]], u) for u in new for s in [got["states"].get(u["id"])] if s and s[0] in ("changée", "recommentée")]
        found = lines_by_page(pairs)
        for (f, g), c in zip(pairs, found):
            failures += ["two versions: %s: %s" % (g["q"], w) for w in judge_lines(f, g, c)]
        mine = [(f, g, c["code"]) for (f, g), c in zip(pairs, found) if g["sort"] == "fonction" and c["code"]]
        print("%d functions whose code has changed: %d lines new or changed, %d that were there, in %d places" % (len(mine), *(sum(len(p[k]) for _, _, c in mine for p in c) for k in ("now", "old")), sum(len(c) for _, _, c in mine)))
    for f in failures[:20]:
        print("FAILED " + f)
    print("%d failures" % len(failures) if failures else "ok")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()

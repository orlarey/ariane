#!/usr/bin/env python3
"""Judge of the draws of web/draw.js, computed again here, against RELIRE-LE-CODE.md.

    tests/draw.py [MODEL.json...]

  - the bounds of a balance, by exact fractions: those of the page, for every x and u of small draws and for
    draws of a population as large as that of Faust;
  - coverage: whatever the true number of functions at fault, the interval holds it at least 95 times in 100;
    this is computed, not simulated: the sum of the probabilities of all the draws whose interval holds it;
  - the draw itself, for random populations and for those of the models: the same functions in the same order,
    the same lines, the same condensate; the lines of code of each function counted here by another scanner.
"""
import hashlib
import json
import os
import random
import subprocess
import sys
import tempfile
from fractions import Fraction
from math import comb

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prints import scan  # noqa: E402

RISK = Fraction(1, 40)
sha = lambda text: hashlib.sha256(text.encode("utf-8")).hexdigest()


def pick(of, n, seed, commit, population):
    """The definition, as it is written: { "id", "times" } in the order to read them."""
    if of == "fonctions":
        return [{"id": f["id"], "times": 1} for f in sorted(population, key=lambda f: sha(seed + commit + f["id"]))[:n]]
    line = [f["id"] for f in sorted(population, key=lambda f: utf16(f["id"])) for _ in range(f["lines"])]
    out = {}
    for j in range(1, n + 1):
        got = line[int(sha(seed + commit + str(j))[:16], 16) % len(line)]
        out[got] = out.get(got, 0) + 1
    return [{"id": k, "times": t} for k, t in out.items()]


def utf16(text):
    """The order of JavaScript: by UTF-16 units."""
    return text.encode("utf-16-be")


def condensate(of, population):
    return sha("\n".join(f["id"] + ("\t%d" % f["lines"] if of == "lignes" else "") for f in sorted(population, key=lambda f: utf16(f["id"]))))[:16]


def among(size, n, x, u):
    """The least and the greatest K, by trying each, in whole numbers."""
    all_ = comb(size, n)
    ways = lambda K, a, b: sum(comb(K, k) * comb(size - K, n - k) for k in range(a, b + 1))
    least = 0 if x == 0 else next(K for K in range(x, size + 1) if ways(K, x, n) > RISK * all_)
    most = size if x + u >= n else next(K for K in range(size, -1, -1) if ways(K, 0, x + u) > RISK * all_)
    return [least, most]


def holds(size, n, K, got):
    """Whether got is the pair of bounds, for a large population: K and its neighbour are enough, the law being monotone."""
    x, u = K
    all_ = comb(size, n)
    ways = lambda K, a, b: sum(comb(K, k) * comb(size - K, n - k) for k in range(a, b + 1))
    low, high = got
    ok = low == 0 if x == 0 else ways(low, x, n) > RISK * all_ >= ways(low - 1, x, n)
    return ok and (high == size if x + u >= n else ways(high, 0, x + u) > RISK * all_ >= ways(high + 1, 0, x + u))


def lines_of_code(text):
    """How many lines hold a lexeme, or a part of one."""
    spans, held = [], set()
    scan(text, spans)
    for a, b in spans:
        first = text.count("\n", 0, a)
        for i, part in enumerate(text[a:b].split("\n")):
            if part.strip():
                held.add(first + i)
    return len(held)


def main():
    rnd, failures = random.Random(11), 0

    def check(ok, what):
        nonlocal failures
        if not ok:
            failures += 1
            if failures < 30:
                print("FAILED", what)

    small = [(M, n, x, u) for M, n in ((9, 4), (20, 7), (40, 12), (75, 10)) for x in range(n + 1) for u in range(n + 1 - x)]
    large = [(4494, n, x, u) for n in (30, 100) for x in (0, 1, 2, 9, 29) for u in (0, 1, 5) if x + u <= n] + [(3100, 300, 20, 5), (77506, 60, 3, 2)]
    share = [(n, x, u) for n in (1, 5, 30) for x in range(n + 1) for u in range(0, n + 1 - x, 1 if n < 9 else 4)] + [(300, 7, 3)]
    letters = "abcAB_#$@é日𝄞"
    picks = []
    for _ in range(60):
        names = list({"".join(rnd.choice(letters) for _ in range(rnd.randint(1, 9))) for _ in range(rnd.randint(2, 120))})
        population = [{"id": t, "lines": rnd.randint(1, 60)} for t in names]
        for of in ("fonctions", "lignes"):
            picks.append([of, rnd.randint(1, len(names)), "%016x" % rnd.getrandbits(64), rnd.choice(["06377aec30", "", "v1.2"]), population])
    texts = []
    for path in sys.argv[1:]:
        with open(path, encoding="utf-8") as f:
            model = json.load(f)
        source = {}
        for fi, first, lines in model["src"]:
            source.setdefault(fi, []).append((first, lines))
        population = []
        for rec in model["functions"]:
            if rec.get("o"):
                continue
            text = next((t[rec["l"] - a:rec["e"] - a + 1] for a, t in source.get(rec["f"], []) if a <= rec["l"] and rec["e"] < a + len(t)), None)
            if text is None:
                continue
            texts.append("\n".join(l[:-1] if l.endswith("\r") else l for l in text))
            population.append({"id": rec["u"], "lines": lines_of_code(texts[-1])})
        for of in ("fonctions", "lignes"):
            picks.append([of, 30, "7c1e09a4d2b85f36", "06377aec30", population])
        print("%s: %d functions, %d lines of code" % (os.path.basename(path), len(population), sum(f["lines"] for f in population)))
    planted = ["int a; // b\n\n/* c\n d */ e;\n", 'auto s = R"(a\n\n b)";', "// only\n", "#define A \\\n  1\n", "{\n}\n"]
    given = [lines_of_code(t) for t in planted]
    check(given == [2, 2, 0, 2, 2], "lines of code of planted texts: %s" % given)

    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump({"lines": [t.split("\n") for t in planted + texts], "picks": picks, "among": small + large, "share": share}, f)
        f.flush()
        page = json.loads(subprocess.run(["node", os.path.join(HERE, "draw.js"), "do", f.name], check=True, capture_output=True, text=True).stdout)

    for t, a in zip(planted + texts, page["lines"]):
        check(lines_of_code(t) == a, "lines of code: %d, not %d, of %s" % (a, lines_of_code(t), t[:80]))
    for (of, n, seed, commit, population), (got, same) in zip(picks, page["picks"]):
        check(got == pick(of, n, seed, commit, population) and same == condensate(of, population), "a draw of %d %s out of %d" % (n, of, len(population)))
    held = {}
    for case, got in zip(small + large, page["among"]):
        M, n, x, u = case
        held[case] = got
        check(among(*case) == got if M < 100 else holds(M, n, (x, u), got), "bounds of %s: %s" % (case, got))
    least = 1
    for M, n in ((9, 4), (20, 7), (40, 12), (75, 10)):
        for K in range(M + 1):
            inside = sum(Fraction(comb(K, x) * comb(M - K, n - x), comb(M, n)) for x in range(n + 1) if held[(M, n, x, 0)][0] <= K <= held[(M, n, x, 0)][1])
            least = min(least, inside)
            check(inside >= Fraction(95, 100), "population %d, %d drawn, %d at fault: held %.4f" % (M, n, K, inside))
    law = lambda n, q, a, b: sum(comb(n, k) * q ** k * (1 - q) ** (n - k) for k in range(a, b + 1))
    near = Fraction(1, 10 ** 9)
    for (n, x, u), (a, b) in zip(share, page["share"]):
        a, b = Fraction(a), Fraction(b)
        check(a == 0 if x == 0 else law(n, max(a - near, 0), x, n) < RISK < law(n, a + near, x, n), "least share of %s: %s" % ((n, x, u), float(a)))
        check(b == 1 if x + u == n else law(n, b - near, 0, x + u) > RISK > law(n, min(b + near, 1), 0, x + u), "greatest share of %s: %s" % ((n, x, u), float(b)))
    print("%d draws, %d texts, %d bounds; the true number held %.4f of the time at least" % (len(picks), len(planted) + len(texts), len(small) + len(large) + len(share), least))
    print("%d failures" % failures if failures else "ok")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()

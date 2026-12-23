#!/usr/bin/env python3
"""Judge of the fingerprints of web/notes.js, on whole models, against RELIRE-LE-CODE.md.

    tests/prints.py MODEL.json...

Every function and every declaration of each model:
  - its fingerprints h and c, computed here by a scanner written apart, are those of the page;
  - its comments taken out by gcc, which was asked nothing else, h does not change (the lines cut
    by a \\ are joined first: gcc -fpreprocessed does not, and would lex the end of a string cut so);
  - a word added to its first comment changes c and not h.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
# The operators of several characters, but >> (which also closes two templates).
OPERATORS = {"<=>", "<<=", "<<", "...", "->*", "->", "::", "++", "--", "&&", "||", ".*", "##", "+=", "-=", "*=", "/=", "%=", "^=", "&=", "|=", "!=", "<=", "=="}


def scan(s, spans=None):
    """The lexemes of a text, and its comments: one character after the other. spans: a list that takes where each lexeme is."""
    code, comments, i, n = [], [], 0, len(s)
    fresh, directive = True, False
    while i < n:
        ch = s[i]
        if ch == "\n":
            if directive:
                code.append("\n")
            directive, fresh, i = False, True, i + 1
            continue
        if ch == "\\" and re.match(r"\\\r?\n", s[i:i + 3]):
            i = s.index("\n", i) + 1
            continue
        if ch.isspace() or ch == "\ufeff":
            i += 1
            continue
        if s.startswith("//", i):
            j = i
            while j < n and not (s[j] == "\n" and s[j - 1] != "\\" and s[j - 2:j] != "\\\r"):
                j += 1
            comments.append(s[i:j])
            i = j
            continue
        if s.startswith("/*", i):
            j = s.find("*/", i + 2)
            j = n if j < 0 else j + 2
            comments.append(s[i:j])
            i = j
            continue
        start = i
        for prefix in ("u8", "u", "U", "L", ""):
            if s.startswith(prefix, i) and s[i + len(prefix):i + len(prefix) + 1] in ('"', "'", "R"):
                at = i + len(prefix)
                raw = s.startswith('R"', at) and re.match(r'R"([^()\\\s]{0,16})\(', s[at:at + 20])
                if raw:
                    end = s.find(")" + raw.group(1) + '"', at + raw.end())
                    if end >= 0:
                        i = end + len(raw.group(1)) + 2
                        break
                if s[at] in "\"'":
                    q, i = s[at], at + 1
                    while i < n and s[i] not in (q, "\n"):
                        i += 2 if s[i] == "\\" else 1
                    i = min(n, i + 1) if i < n and s[i] == q else min(n, i)
                    break
        if i == start:
            if ch.isalpha() or ch == "_":
                while i < n and (s[i].isalnum() or s[i] == "_"):
                    i += 1
            elif ch in "0123456789" or (ch == "." and s[i + 1:i + 2] and s[i + 1] in "0123456789"):
                i += 2 if ch == "." else 1
                while i < n:
                    if s[i] in "eEpP" and s[i + 1:i + 2] in ("+", "-"):
                        i += 2
                    elif s[i].isalnum() or s[i] in "_.":
                        i += 1
                    elif s[i] == "'" and i + 1 < n and (s[i + 1].isalnum() or s[i + 1] in "_."):
                        i += 2
                    else:
                        break
            else:
                i += next((k for k in (3, 2) if s[i:i + k] in OPERATORS), 1)
        if fresh and s[start:i] == "#":
            directive = True
        fresh = False
        code.append(s[start:i])
        if spans is not None:
            spans.append((start, i))
    return code, comments


def words(comment):
    """The words of a comment, without the marks around it."""
    out = []
    for line in re.sub(r"\*+/$", " ", comment).split("\n"):
        out += re.sub(r"^[ \t]*(?://+[!<]*|/\*+[!<]*|\*+(?!/))", " ", line).split()
    return out


def digest(text):
    """cyrb53, on the UTF-16 units of the text, as JavaScript counts them."""
    mask, raw = 0xFFFFFFFF, text.encode("utf-16-le", "surrogatepass")
    a, b = 0xDEADBEEF, 0x41C6CE57
    for i in range(0, len(raw), 2):
        c = raw[i] | raw[i + 1] << 8
        a = (a ^ c) * 2654435761 & mask
        b = (b ^ c) * 1597334677 & mask
    a = ((a ^ a >> 16) * 2246822507 & mask) ^ ((b ^ b >> 13) * 3266489909 & mask)
    b = ((b ^ b >> 16) * 2246822507 & mask) ^ ((a ^ a >> 13) * 3266489909 & mask)
    return "%014x" % ((b & 0x1FFFFF) << 32 | a)


def fingerprints(lines, name, said):
    code, comments = scan("\n".join(l[:-1] if l.endswith("\r") else l for l in lines))
    own = re.sub(r"<.*$", "", re.sub(r"^~", "", name))
    return [digest("\0".join("\1" if t == own else t for t in code)),
            digest("\0".join(filter(None, (" ".join(words(t)) for t in said + comments))))]


def page(texts):
    """The same, by web/notes.js."""
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(texts, f)
        f.flush()
        return json.loads(subprocess.run(["node", os.path.join(HERE, "notes.js"), "prints", f.name], check=True, capture_output=True, text=True).stdout)


def without_comments(texts):
    """The texts as gcc gives them back, their comments taken out: all in one file, each after a mark of its own."""
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "all.cpp")
        with open(path, "w", encoding="utf-8") as f:
            for i, (lines, _, _) in enumerate(texts):
                f.write("ARIANE_TEXT_%d;\n%s\n" % (i, "\n".join(lines)))
        out = subprocess.run(["g++", "-std=c++20", "-w", "-fpreprocessed", "-dD", "-E", "-P", path], capture_output=True, text=True).stdout
    parts = re.split(r"^ARIANE_TEXT_(\d+);\n", out, flags=re.M)
    return {int(i): t for i, t in zip(parts[1::2], parts[2::2])}


def main():
    failures = 0
    for path in sys.argv[1:]:
        with open(path, encoding="utf-8") as f:
            model = json.load(f)
        source = {}
        for fi, first, lines in model["src"]:
            source.setdefault(fi, []).append((first, lines))
        texts = []
        for table in ("functions", "classes", "variables", "typedefs", "enums", "macros"):
            for rec in model[table]:
                lines = next((t[rec["l"] - a:rec["e"] - a + 1] for a, t in source.get(rec.get("f"), []) if "e" in rec and a <= rec["l"] and rec["e"] < a + len(t)), None)
                if lines:
                    said = [t for t in (rec.get("c"), (rec.get("c2") or [None])[0]) if t]
                    texts.append([lines, rec.get("n") or re.sub(r"<.*$", "", rec["q"]).split("::")[-1], said])
        given = page(texts)
        differ = [i for i, t in enumerate(texts) if fingerprints(*t) != given[i]]
        whole = [[re.sub(r"\\\r?\n", "", "\n".join(x)).split("\n"), name, said] for x, name, said in texts]
        bare, joined = without_comments(whole), page(whole)
        lexed = [i for i, t in enumerate(texts) if i in bare and fingerprints(bare[i].rstrip("\n").split("\n"), t[1], t[2])[0] != joined[i][0]]
        said = [i for i, t in enumerate(texts) if t[2]]
        more = page([[texts[i][0], texts[i][1], [texts[i][2][0] + " more"] + texts[i][2][1:]] for i in said])
        blind = [i for i, now in zip(said, more) if now[0] != given[i][0] or now[1] == given[i][1]]
        lost = len(texts) - len(bare)
        for what, which in (("not as the page", differ), ("h changed by comments taken out", lexed), ("a word added to the comment", blind)):
            for i in which[:5]:
                print("FAILED %s: %s, %s" % (path, what, texts[i][1]))
        failures += len(differ) + len(lexed) + len(blind) + lost
        print("%s: %d texts, %d different, %d changed by gcc (%d not given back), %d comments not told apart; %d bodies"
              % (os.path.basename(path), len(texts), len(differ), len(lexed), lost, len(blind), len({g[0] for g in given})))
    print("%d failures" % failures if failures else "ok")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()

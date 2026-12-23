"""Judge of the reader of the page, on the small C++ file of test_codeindex.py: read
in Node as the page reads it (commands guessed, WebAssembly, answers merged), it
gives the index that codeindex.py gives. Then the judge of the guessed commands.

Needs node; the comparison needs libclang too. Skipped without them. The real projects
are judged by reader.py, guessed.py and reader.js.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from test_codeindex import EXTRACT, HAVE_CLANG, SAMPLE  # noqa: E402

NODE = shutil.which("node")
# A second unit, which shares a header with the first, and shows what the first one has shown.
SHARED = """// Says how many.
int how_many(int of);
/// The last answer.
extern int last;
struct Shared { int field = 0; int get() const { return field; } };
// A branch that one unit keeps and the other does not, then one that none does.
#ifdef WIDE
using Size = long;
#else
using Size = int;
#endif
#ifdef NEITHER
using Size = char;
#endif
// Two branches without a name, each kept by one unit alone.
#ifdef WIDE
#include <set>
#endif
#ifndef WIDE
#include <map>
#endif
"""
# Read twice by the same unit, each time otherwise.
TWICE = """#ifdef FIRST
int first();
#else
int second();
#endif
"""
OTHER = """#define WIDE
#include "shared.hh"
#include <vector>
#define FIRST
#include "twice.hh"
#undef FIRST
#include "twice.hh"
int last = 0;
int how_many(int of) { Shared s; std::vector<int> v(of); last = s.get(); return int(v.size()) + s.field; }
"""
# A header is not there: what comes after it is read all the same.
STRANGER = """#include <not/there.h>
#include <vector>
#include "shared.hh"
Absent* absent = nullptr;
int fields(const std::vector<Shared>& all) { int n = 0; for (auto& x : all) n += x.get(); return n + all[0].field; }
"""
# Headers that count on their reader: a unit with errors reads LATE first, another without; TORN is read by two units, each
# with errors, and not the same.
LATE = "inline int late(const Kind& k) { return k.n; }\n"
TORN = "inline int left(const Left& l) { return l.n; }\ninline int right(const Right& r) { return r.n; }\n"
READERS = {"src/early.cpp": '#include "late.hh"\nstruct Left { int n; };\n#include "torn.hh"\n',
           "src/kind.cpp": 'struct Kind { int n; };\n#include "late.hh"\n',
           "src/torn.cpp": 'struct Right { int n; };\n#include "torn.hh"\n'}


@unittest.skipUnless(NODE, "node is needed")
class ReaderTest(unittest.TestCase):
    def test_commands(self):
        r = subprocess.run([NODE, os.path.join(HERE, "commands.mjs")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_a_unit_that_stops_clang(self):
        """Its worker is replaced: that unit alone is lost, and the index says why."""
        texts = {"a.cc": "int a() { return 1; }\n", "m.cc": "int m(int x) { return x" + "+x" * 300000 + "; }\n",
                 "z.cc": "int a(); int z() { return a(); }\n"}
        with tempfile.TemporaryDirectory() as root:
            for p, t in texts.items():
                with open(os.path.join(root, p), "w", encoding="utf-8") as fh:
                    fh.write(t)
            out = os.path.join(root, "index.json")
            r = subprocess.run([NODE, os.path.join(ROOT, "reader", "read.mjs"), root, "--workers", "1", "--out", out],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(out, encoding="utf-8") as fh:
                index = json.load(fh)
        self.assertEqual({f["name"] for f in index["functions"].values()}, {"a", "z"})
        self.assertEqual([(u["file"], bool(u["errors"])) for u in index["units"]],
                         [("a.cc", False), ("m.cc", True), ("z.cc", False)])

    def test_read_again_what_changed(self):
        """The index made of the answers kept and of the units read again is the one of a whole reading."""
        first = {"a.cc": '#include "h.hh"\nint a() { return h(); }\n', "b.cc": '#include "k.hh"\nint b() { return K; }\n',
                 "c.cc": "#ifdef WITH_OPT\nint c() { return 1; }\n#endif\n", "z.cc": "int z() { return 0; }\n",
                 "inc/h.hh": "// Of h.\ninline int h() { return 1; }\n", "inc/k.hh": "#define K 1\n"}
        steps = [("nothing changed", first, [], 0),
                 ("a header", {**first, "inc/h.hh": "// New.\n\ninline int h() { return 2; }\n"}, [], 1),
                 ("back to the first version", first, [], 0),
                 ("a header that hides another", {**first, "k.hh": "#define K 2\n"}, [], 1),
                 ("an option", first, ["--define", "WITH_OPT"], 1),
                 ("a unit less", {k: v for k, v in first.items() if k != "a.cc"}, [], 0)]
        with tempfile.TemporaryDirectory() as root:
            def read(texts, options, *keep):
                tree = tempfile.mkdtemp(dir=root)
                for p, t in texts.items():
                    os.makedirs(os.path.dirname(os.path.join(tree, p)), exist_ok=True)
                    with open(os.path.join(tree, p), "w", encoding="utf-8") as fh:
                        fh.write(t)
                out = os.path.join(root, "index.json")
                r = subprocess.run([NODE, os.path.join(ROOT, "reader", "read.mjs"), tree, "--workers", "2", "--out", out]
                                   + options + list(keep), capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stderr)
                with open(out, encoding="utf-8") as fh:
                    return json.load(fh), int(re.findall(r"(\d+) read,", r.stderr)[-1])
            keep = ["--keep", os.path.join(root, "kept")]
            self.assertEqual(read(first, [], *keep)[1], 4)
            for what, texts, options, again in steps:
                with self.subTest(what):
                    index, n = read(texts, options, *keep)
                    self.assertEqual(n, again)
                    self.assertEqual(index, read(texts, options)[0])

    @unittest.skipUnless(HAVE_CLANG, "libclang and its Python bindings are needed")
    def test_same_index(self):
        with tempfile.TemporaryDirectory() as root:
            texts = {"src/inc/shared.hh": SHARED, "src/inc/twice.hh": TWICE, "src/other.cpp": OTHER, "src/stranger.cpp": STRANGER,
                     "src/inc/late.hh": LATE, "src/inc/torn.hh": TORN, **READERS,
                     "src/sample.cpp": '#include "shared.hh"\n' + SAMPLE}
            os.makedirs(os.path.join(root, "src/inc"))
            for p, t in texts.items():
                with open(os.path.join(root, p), "w", encoding="utf-8") as fh:
                    fh.write(t)
            units = [os.path.join(root, p) for p in texts if p.endswith(".cpp")]
            commands = os.path.join(root, "compile_commands.json")
            with open(commands, "w") as fh:
                json.dump([{"directory": root, "file": u, "arguments":
                            ["clang++", "-std=gnu++20", "-iquote", os.path.join(root, "src/inc"), "-c", u, "-o", "x.o"]}
                           for u in units], fh)
            ours, theirs = os.path.join(root, "ours.json"), os.path.join(root, "theirs.json")
            subprocess.run([sys.executable, os.path.join(EXTRACT, "codeindex.py"), "--compile-commands", commands,
                            "--root", root, "--project", "src/", "--jobs", "1", "--out", ours],
                           check=True, capture_output=True)
            r = subprocess.run([NODE, os.path.join(ROOT, "reader", "read.mjs"), root, "--project", "src/", "--out", theirs],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(ours, encoding="utf-8") as fh:
                a = json.load(fh)
            with open(theirs, encoding="utf-8") as fh:
                b = json.load(fh)
            for table in ("functions", "classes", "variables", "typedefs", "enums", "macros", "usrs", "names", "skipped"):
                self.assertEqual(a[table], b[table], table)
            neither = SHARED.split("\n").index("#ifdef NEITHER") + 1
            self.assertEqual(b["skipped"]["src/inc/shared.hh"], [[neither, neither + 2]])
            self.assertEqual(sorted(b["skipped"]), ["src/inc/shared.hh", "src/sample.cpp"])
            self.assertEqual({u["file"] for u in b["units"] if u["errors"]}, {"src/" + x + ".cpp" for x in ("early", "stranger", "torn")})

            def named(path, line):
                return [re.match(r"\w*", texts[path].split("\n")[line - 1][n[1] - 1:])[0] for n in b["names"][path] if n[0] == line]
            self.assertEqual(named("src/inc/late.hh", 1), ["late", "Kind", "k", "k", "n"])
            self.assertEqual(named("src/inc/torn.hh", 1), ["left", "Left", "l", "l", "n"])
            self.assertEqual(named("src/inc/torn.hh", 2), ["right", "Right", "r", "r", "n"])
            self.assertEqual(named("src/stranger.cpp", 5), ["fields", "Shared", "all", "n", "x", "all", "n", "x", "get", "n", "all", "field"])


if __name__ == "__main__":
    unittest.main()

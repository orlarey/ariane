"""Judge of the tool that makes the models in advance (reader/ready.mjs), on small repositories of git made here: what
is there already is not made again, the last ones are kept, and a project that cannot be made stops neither the others nor
takes away what was there. That the model is the one of the page is judged by tests/app.js ready.

Needs node and git.
"""

import gzip
import json
import os
import shutil
import subprocess
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(os.path.dirname(HERE), "reader", "ready.mjs")
PROGRAM = "// Says one.\nint one() { return 1; }\nint main() { return one(); }\n"
WHO = {"GIT_AUTHOR_NAME": "x", "GIT_AUTHOR_EMAIL": "x@x", "GIT_COMMITTER_NAME": "x", "GIT_COMMITTER_EMAIL": "x@x"}


@unittest.skipUnless(shutil.which("node") and shutil.which("git"), "node and git are needed")
class ReadyTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.out = os.path.join(self.dir.name, "out")

    def git(self, repo, *args):
        return subprocess.run(["git", "-C", os.path.join(self.dir.name, "from", repo), *args], check=True, capture_output=True,
                              text=True, env={**os.environ, **WHO}).stdout.strip()

    def commit(self, repo, files):
        """A commit of the repository with these files; its hash."""
        root = os.path.join(self.dir.name, "from", repo)
        if not os.path.isdir(root):
            os.makedirs(root)
            self.git(repo, "init", "-q", "-b", "trunk")
        for p, t in files.items():
            os.makedirs(os.path.dirname(os.path.join(root, p)), exist_ok=True)
            with open(os.path.join(root, p), "w", encoding="utf-8") as fh:
                fh.write(t)
        self.git(repo, "add", ".")
        self.git(repo, "commit", "-q", "--no-gpg-sign", "-m", "x")
        return self.git(repo, "rev-parse", "HEAD")

    def make(self, *projects, last=2):
        """The tool run on these projects: its code, what it says, and the index."""
        with open(os.path.join(self.dir.name, "projets.json"), "w", encoding="utf-8") as fh:
            json.dump([{"ref": "trunk", "name": p["repo"], **p} for p in projects], fh)
        r = subprocess.run(["node", TOOL, "--projects", fh.name, "--from", "file://" + self.dir.name + "/from/", "--out", self.out,
                            "--last", str(last)], capture_output=True, text=True, timeout=100)
        with open(os.path.join(self.out, "index.json"), encoding="utf-8") as fh:
            return r.returncode, r.stderr, json.load(fh)

    def test_the_last_ones_are_kept(self):
        one = self.commit("a/b", {"main.cc": PROGRAM, "COPYING": "As you like.\n", "link.cc": "int link;\n"})
        code, says, index = self.make({"repo": "a/b"})
        self.assertEqual((code, [r["sha"] for r in index]), (0, [one]), says)
        with gzip.open(os.path.join(self.out, index[0]["file"])) as fh:
            model = json.load(fh)
        self.assertEqual({f["n"] for f in model["functions"]}, {"main", "one"})
        self.assertEqual(model["source"]["project"], "a/b")
        self.assertEqual(model["source"]["version"], one[:10])
        code, says, index = self.make({"repo": "a/b"})
        self.assertIn("is there already", says)
        # other settings: the same commit is read again
        code, says, index = self.make({"repo": "a/b", "settings": {"definitions": ["X"]}})
        self.assertNotIn("is there already", says)
        self.assertEqual(len(index), 1)
        two = self.commit("a/b", {"main.cc": PROGRAM + "int two;\n"})
        three = self.commit("a/b", {"main.cc": PROGRAM + "int three;\n"})
        self.assertEqual([r["sha"] for r in self.make({"repo": "a/b"})[2]], [three, one])
        four = self.commit("a/b", {"main.cc": PROGRAM + "int four;\n"})
        index = self.make({"repo": "a/b"})[2]
        self.assertEqual([r["sha"] for r in index], [four, three])
        self.assertNotIn(two, str(index))
        self.assertEqual(sorted(os.listdir(self.out)), sorted(["index.json"] + [r[k] for r in index for k in ("file", "licence")]))

    def test_the_folders_of_the_settings(self):
        """What is defined outside the folders of the settings is not of the project, for its judge neither."""
        self.commit("a/two", {"src/main.cc": '#include "../other/kind.h"\nKind one() { return 1; }\nint main() { return one(); }\n',
                              "other/kind.h": "typedef int Kind;\n", "LICENSE": "As you like.\n"})
        code, says, index = self.make({"repo": "a/two", "settings": {"sources": ["src/"]}})
        self.assertEqual(code, 0, says)
        self.assertEqual(self.make({"repo": "a/two"})[0], 0)

    def test_units_with_errors(self):
        """A library is not there, and headers that count on their reader: the judge joins the units as the reader does."""
        self.commit("a/b", {"LICENSE": "As you like.\n", "a.cc": '#include <not/there.h>\n#include "late.hh"\nstruct Left { int n; };\n#include "torn.hh"\n',
                            "b.cc": 'struct Kind { int n; };\n#include "late.hh"\nint main() { return late({1}); }\n',
                            "c.cc": 'struct Right { int n; };\n#include "torn.hh"\n', "late.hh": "inline int late(const Kind& k) { return k.n; }\n",
                            "torn.hh": "inline int left(const Left& l) { return l.n; }\ninline int right(const Right& r) { return r.n; }\n"})
        code, says, index = self.make({"repo": "a/b"})
        self.assertEqual(code, 0, says)
        self.assertRegex(says, r"\b23 noms ; écart 0")

    def test_the_names_that_clang_hides(self):
        """The names of an expression rewritten (`!=` in C++20), and a macro named as a reserved word: links, for the judge too."""
        self.commit("a/b", {"LICENSE": "As you like.\n", "main.cc": "#include <string>\n#define register\nstruct All { std::string name; };\nAll* all;\n"
                            "std::string say(int n) { return n ? all->name : \"\"; }\nint main() {\n"
                            "    register int n = 0;\n    if (all->name != \"\" && say(1) != all->name) return say(2) == \"\" ? n : 1;\n    return 0;\n}\n"})
        code, says, index = self.make({"repo": "a/b"})
        self.assertEqual(code, 0, says)
        with gzip.open(os.path.join(self.out, index[0]["file"])) as fh:
            model = json.load(fh)
        lines, line = [], 0
        for i in range(0, len(model["names"][0][1]), 4):
            line += model["names"][0][1][i]
            lines.append(line)
        self.assertEqual((lines.count(7), lines.count(8)), (2, 7), "register, n; all name say all name say n")

    def test_what_cannot_be_made(self):
        good = self.commit("a/good", {"main.cc": PROGRAM, "LICENSE.html": "<script>As you like.</script>\n"})
        code, says, index = self.make({"repo": "a/good"})
        self.assertEqual((code, index[0]["licence"]), (0, "a-good-" + good[:10] + "-LICENSE.html.txt"), says)              # text, never a page
        self.commit("a/bare", {"main.cc": PROGRAM})
        self.commit("a/many", {"x.cc": PROGRAM, "y.cc": PROGRAM, "LICENSE": "As you like.\n"})
        self.commit("a/none", {"x.py": "1\n", "LICENSE": "As you like.\n"})
        self.commit("a/good", {"main.cc": "int one() { return 1; }\n"})                   # no function main any more
        code, says, index = self.make({"repo": "a/bare"}, {"repo": "a/many"}, {"repo": "a/none"}, {"repo": "a/absent"},
                                      {"repo": "../a"}, {"repo": "a/good"}, {"repo": "a/many", "settings": {"departs": ["y.cc#main"]}})
        self.assertEqual(code, 1)
        for why in ("no licence", "2 functions main", "no C or C++", "not the name of a repository", "0 functions main"):
            self.assertIn(why, says)
        self.assertEqual([(r["repo"], r["sha"] == good) for r in index], [("a/many", False), ("a/good", True)])


if __name__ == "__main__":
    unittest.main()

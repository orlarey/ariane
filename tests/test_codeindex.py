"""Judge of the extraction of the text: codeindex.py on a small C++ file whose
facts are known, then codemodel.py on its index.

Needs libclang and its Python bindings (pip install clang==18.1.8); skipped
without them.
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
EXTRACT = os.path.join(os.path.dirname(HERE), "extract")
sys.path.insert(0, EXTRACT)

try:
    import clang.cindex  # noqa: F401
    LIBCLANG = os.environ.get("ARIANE_LIBCLANG", "/usr/lib/llvm-18/lib/libclang.so.1")
    HAVE_CLANG = os.path.exists(LIBCLANG)
except ImportError:
    HAVE_CLANG = False

SAMPLE = r'''
#include <string>
void startTiming(const char*);
void endTiming(const char*);
void runLater(void* (*f)(void*), void* arg);

struct Base {
    virtual ~Base() {}
    virtual void work() = 0;
};

// Does the real work of a derived compiler, step by step.
struct Derived : Base {
    void work() override { helper(); }
    void helper() {}
};

// helpers
static void* threaded(void* arg) { return arg; }

// The end of every path: does nothing, on purpose.
void leaf() {}

void entry(Base* b, bool flag, int n)
{
    startTiming("phase one");
    std::string s;
    s = "é";
    if (flag) {
        leaf();
    } else {
        b->work();
    }
    for (int i = 0; i < n; i++) leaf();
    endTiming("phase one");
    runLater(threaded, nullptr);
    struct Local {
        void go() { leaf(); }
    };
    Local().go();
}
'''


@unittest.skipUnless(HAVE_CLANG, "libclang and its Python bindings are needed")
class CodeIndexTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        root = cls.dir.name
        os.makedirs(os.path.join(root, "src"))
        src = os.path.join(root, "src", "sample.cpp")
        with open(src, "w", encoding="utf-8") as fh:
            fh.write(SAMPLE)
        with open(os.path.join(root, "compile_commands.json"), "w") as fh:
            json.dump([{"directory": root, "file": src,
                        "arguments": ["clang++", "-std=c++17", "-c", src, "-o", "sample.o"]}], fh)
        index = os.path.join(root, "index.json")
        subprocess.run([sys.executable, os.path.join(EXTRACT, "codeindex.py"),
                        "--compile-commands", os.path.join(root, "compile_commands.json"),
                        "--root", root, "--project", "src/", "--jobs", "1", "--out", index],
                       check=True, capture_output=True)
        with open(index, encoding="utf-8") as fh:
            cls.index = json.load(fh)
        cls.byname = {f["qname"]: f for f in cls.index["functions"].values()}

        model = os.path.join(root, "model.json")
        infra = os.path.join(root, "infra.txt")
        open(infra, "w").close()
        subprocess.run([sys.executable, os.path.join(EXTRACT, "codemodel.py"), "--index", index,
                        "--root", root, "--entry", "entry", "--infrastructure", infra, "--out", model],
                       check=True, capture_output=True)
        with open(model, encoding="utf-8") as fh:
            cls.model = json.load(fh)

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def steps(self, qname):
        return self.byname[qname]["steps"]

    def test_calls_in_text_order_with_guards(self):
        named = [(s["name"], s.get("guards", [])) for s in self.steps("entry")
                 if s["name"] in ("leaf", "work")]
        self.assertEqual(named[0], ("leaf", ["if (flag)"]))
        self.assertEqual(named[1], ("work", ["else de if (flag)"]))
        self.assertEqual(named[2][0], "leaf")
        self.assertTrue(named[2][1][0].startswith("for (int i = 0; i < n; i++)"))

    def test_markers(self):
        steps = self.steps("entry")
        self.assertIn("phase one", [s.get("marker") for s in steps])
        self.assertIn("phase one", [s.get("marker_end") for s in steps])

    def test_function_passed_as_value(self):
        refs = [s for s in self.steps("entry") if s.get("reference")]
        self.assertEqual([s["name"] for s in refs], ["threaded"])

    def test_virtual_call_and_overrides(self):
        work = [s for s in self.steps("entry") if s["name"] == "work"][0]
        self.assertTrue(work.get("virtual"))
        derived = self.byname["Derived::work"]
        self.assertIn(work["target"], derived.get("overrides", []))

    def test_comment(self):
        self.assertIn("does nothing, on purpose", self.byname["leaf"]["comment"])
        self.assertIn("helpers", self.byname["threaded"]["comment"])

    def test_local_class_is_its_own_function(self):
        self.assertIn("entry::Local::go", self.byname)
        go = self.byname["entry::Local::go"]
        self.assertEqual([s["name"] for s in go["steps"]], ["leaf"])
        # The call inside the local class is not a step of entry.
        lines = [s["line"] for s in self.steps("entry") if s["name"] == "leaf"]
        self.assertNotIn(go["steps"][0]["line"], lines)

    def test_member_call_position(self):
        work = [s for s in self.steps("entry") if s["name"] == "work"][0]
        line = SAMPLE.split("\n")[work["at"][0] - 1]
        self.assertEqual(line[work["at"][1] - 1:].split("(")[0], "work")

    # ---- the model ----

    def test_model_reaches_through_pure_virtual_and_pointer(self):
        qs = {f["q"] for f in self.model["functions"]}
        self.assertIn("Derived::work", qs)      # through the pure virtual Base::work
        self.assertIn("Derived::helper", qs)
        self.assertIn("threaded", qs)           # passed as a value
        self.assertIn("entry::Local::go", qs)   # a method of a local class

    def test_model_pourquoi(self):
        F = {f["q"]: f for f in self.model["functions"]}
        self.assertEqual(F["leaf"]["p"], 1)
        self.assertEqual(F["leaf"]["c"], "The end of every path: does nothing, on purpose.")
        self.assertEqual(F["threaded"]["p"], 0)      # a banner names a group, not a purpose

    def test_model_links_are_on_names(self):
        F = self.model["functions"]
        entry = F[self.model["source"]["entry"]]
        for s in entry["s"]:
            if "a" in s:
                off, col, n = s["a"]
                self.assertEqual(entry["x"][off][col:col + n], s["n"])


if __name__ == "__main__":
    unittest.main()

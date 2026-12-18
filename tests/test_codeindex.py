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

// The state shared by the whole compilation.
struct State {
    int count;                 // how many times touch ran
    int table[4];
    std::string name;
    Derived* owner;
    static int instances;
};
int State::instances = 0;

// The one state of the program.
State* gState = nullptr;

void touch(State& local)
{
    gState->count = 3;
    gState->count++;
    gState->table[1] = 2;
    local.count += gState->count;
    int n = gState->name.size();
    State::instances = n;
    Derived* d = gState->owner;
}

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
    touch(*gState);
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

    # ---- the data ----

    def test_class_fields(self):
        C = {c["qname"]: c for c in self.index["classes"].values()}
        state = C["State"]
        self.assertEqual([f["name"] for f in state["fields"]], ["count", "table", "name", "owner", "instances"])
        F = {f["name"]: f for f in state["fields"]}
        self.assertTrue(F["instances"].get("static"))
        self.assertEqual(F["count"]["type"], "int")
        derived = [u for u, c in self.index["classes"].items() if c["qname"] == "Derived"][0]
        self.assertEqual(F["owner"]["class"], derived)
        self.assertIn("shared by the whole compilation", state["comment"])
        self.assertEqual(SAMPLE.split("\n")[state["line"] - 1].strip(), "struct State {")
        self.assertEqual(SAMPLE.split("\n")[F["count"]["line"] - 1].strip().split()[1], "count;")

    def test_global_variable(self):
        V = {v["qname"]: v for v in self.index["variables"].values()}
        state = [u for u, c in self.index["classes"].items() if c["qname"] == "State"][0]
        self.assertEqual(V["gState"]["class"], state)
        self.assertIn("The one state", V["gState"]["comment"])

    def test_data_references_and_writes(self):
        refs = [(r["name"], r["kind"], bool(r.get("write"))) for r in self.byname["touch"]["refs"]
                if r["kind"] != "class"]
        self.assertEqual(refs, [
            ("gState", "var", False), ("count", "field", True),       # gState->count = 3
            ("gState", "var", False), ("count", "field", True),       # gState->count++
            ("gState", "var", False), ("table", "field", True),       # gState->table[1] = 2
            ("count", "field", True), ("gState", "var", False), ("count", "field", False),  # local.count += gState->count
            ("gState", "var", False), ("name", "field", False),       # gState->name.size()
            ("instances", "field", True),                              # State::instances = n
            ("gState", "var", False), ("owner", "field", False),      # Derived* d = gState->owner
        ])
        classes = [r["name"] for r in self.byname["touch"]["refs"] if r["kind"] == "class"]
        self.assertIn("State", classes)       # the parameter, and the qualifier
        self.assertIn("Derived", classes)     # a local variable
        for r in self.byname["touch"]["refs"]:   # each reference where its name is written
            line = SAMPLE.split("\n")[r["line"] - 1]
            self.assertEqual(line[r["col"] - 1:r["col"] - 1 + len(r["name"])], r["name"])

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

    def test_model_data(self):
        m = self.model
        self.assertEqual(m["format"], "ariane-model/2")
        C = {c["q"]: i for i, c in enumerate(m["classes"])}
        for q in ("State", "Derived", "Base"):   # named by touch, or the base of one
            self.assertIn(q, C)
        state = m["classes"][C["State"]]
        self.assertEqual(state["x"][0].strip(), "struct State {")
        self.assertIn("shared by the whole compilation", state["c"])
        fields = [m["fields"][i] for i in state["d"]]
        self.assertEqual([f["n"] for f in fields], ["count", "table", "name", "owner", "instances"])
        for f in fields:                          # each field where its name is written
            off, col, n = f["a"]
            self.assertEqual(state["x"][off][col:col + n], f["n"])
            self.assertEqual(f["k"], C["State"])
        F = {f["n"]: f for f in fields}
        self.assertEqual(F["owner"]["y"], C["Derived"])
        self.assertEqual(F["instances"]["s"], 1)
        V = {v["n"]: v for v in m["variables"]}
        self.assertEqual(V["gState"]["k"], C["State"])
        self.assertIn("The one state", V["gState"]["c"])
        touch = [i for i, f in enumerate(m["functions"]) if f["q"] == "touch"][0]
        self.assertEqual(F["count"]["w"], [touch])          # assigned by touch
        self.assertEqual(F["count"]["r"], [touch])          # and read: local.count += gState->count
        self.assertEqual(F["name"]["r"], [touch])
        self.assertNotIn("w", F["name"])
        self.assertNotIn("r", F["table"])                  # its base assigned: a write only
        body = m["functions"][touch]
        names = {0: lambda t: m["fields"][t]["n"], 1: lambda t: m["variables"][t]["n"],
                 2: lambda t: m["classes"][t]["q"]}
        for off, col, n, kind, target, *write in body["d"]:
            self.assertEqual(body["x"][off][col:col + n], names[kind](target))
        writes = [m["fields"][t]["n"] for off, col, n, kind, t, *w in body["d"] if w]
        self.assertEqual(writes, ["count", "count", "table", "count", "instances"])


if __name__ == "__main__":
    unittest.main()

"""Judge of the extraction of the text: codeindex.py on a small C++ file whose
facts are known, then codemodel.py on its index, then the judge of the links
(liens.py) on its model.

Needs libclang and its Python bindings (pip install clang==18.1.8); skipped
without them.
"""

import json
import os
import re
import subprocess
import sys
import shutil
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
EXTRACT = os.path.join(os.path.dirname(HERE), "extract")
sys.path.insert(0, EXTRACT)
sys.path.insert(0, HERE)
import model  # noqa: E402
from codeindex import with_declared  # noqa: E402
from codemodel import KINDS  # noqa: E402

IDENT = re.compile(rb"[A-Za-z_][A-Za-z_0-9]*")

try:
    import clang.cindex  # noqa: F401
    LIBCLANG = os.environ.get("ARIANE_LIBCLANG", "/usr/lib/llvm-18/lib/libclang.so.1")
    HAVE_CLANG = os.path.exists(LIBCLANG)
except ImportError:
    HAVE_CLANG = False

SAMPLE = r'''
#include <string>
#define TWICE(x) ((x) * 2)
#define BASE 4
#define TWICE_BASE TWICE(BASE)
typedef int Count;
enum Mode { kFast, kSlow };
void startTiming(const char*);
void endTiming(const char*);
void runLater(void* (*f)(void*), void* arg);

struct Base {
    virtual ~Base() {}
    virtual void work() = 0;
    void declared();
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

template <class T> struct Box { T value; T get() const; };
template <class T> T Box<T>::get() const { return value; }

template <class T> struct Table { typedef T Item; enum Order { kUp, kDown }; };

struct Counter { explicit Counter(int n) : n(n) {} int n; };
struct Named : Counter {
    using Counter::Counter;
};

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

// various functions to open things
void opened(int n);
// Closes what was opened, whatever it is.
void closed();
extern int gDepth;  // how deep the walk is

// Opens the thing number n.
void opened(int n) { leaf(); }

// CLOSING
void closed() { leaf(); }

// counters
int gDepth = 0;  // how deep the walk may go now

// The largest depth.
#define DEEPEST 9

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
#if defined(SOME_OS)  // the first
    lost();
#elif 1 /* the one
           that is kept */
    (void)0;
#elif \
    defined(OTHER_OS)
    lost();
#else
    lost();  // "#endif"
#endif
    Count c = TWICE(n);
    Mode m = kFast;
    b->declared();
    Box<float> box{};
    float v = box.value + TWICE_BASE;
    v = box.get();
    Named named(n);
    opened(n + DEEPEST);
    closed();
    gDepth++;
    Table<int>::Item item = Table<int>::kDown;
}

int main() { leaf(); }
'''

# Another program of the same project, and what a header shows of a file it does not see.
OTHER = r'''
void leaf();
int main() { leaf(); leaf(); }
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
        other = os.path.join(root, "src", "other.cpp")
        with open(other, "w", encoding="utf-8") as fh:
            fh.write(OTHER)
        with open(os.path.join(root, "compile_commands.json"), "w") as fh:
            json.dump([{"directory": root, "file": f, "arguments": ["clang++", "-std=c++17", "-c", f, "-o", "x.o"]}
                       for f in (src, other)], fh)
        index = os.path.join(root, "index.json")
        subprocess.run([sys.executable, os.path.join(EXTRACT, "codeindex.py"),
                        "--compile-commands", os.path.join(root, "compile_commands.json"),
                        "--root", root, "--project", "src/", "--jobs", "1", "--out", index],
                       check=True, capture_output=True)
        with open(index, encoding="utf-8") as fh:
            cls.index = json.load(fh)
        cls.byname = {f["qname"]: f for f in cls.index["functions"].values()}
        cls.lines = SAMPLE.split("\n")

        model = os.path.join(root, "model.json")
        infra = os.path.join(root, "infra.txt")
        open(infra, "w").close()
        subprocess.run([sys.executable, os.path.join(EXTRACT, "codemodel.py"), "--index", index,
                        "--root", root, "--entry", "entry", "--infrastructure", infra, "--out", model],
                       check=True, capture_output=True)
        with open(model, encoding="utf-8") as fh:
            cls.model = json.load(fh)
        cls.paths = index, root

        cls.judge = subprocess.run([sys.executable, os.path.join(HERE, "liens.py"), "--model", model,
                                    "--compile-commands", os.path.join(root, "compile_commands.json"),
                                    "--root", root, "--project", "src/", "--jobs", "1"],
                                   capture_output=True, text=True)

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

    def test_comment_of_a_declaration_of_another_unit(self):
        d = {"comment": "// Opens it.", "comment_at": ["a.hh", 3]}
        functions = {"none": {}, "other": {"comment": "// API", "comment_at": ["a.cpp", 9]}, "same": dict(d), "alone": {"comment": "// API"}}
        with_declared(functions, {"none": d, "other": d, "same": d})
        self.assertEqual(functions["none"], d)
        self.assertEqual(functions["other"], {"comment": "// API", "comment_at": ["a.cpp", 9], "declared": d})
        self.assertEqual(functions["same"], d)
        self.assertEqual(functions["alone"], {"comment": "// API"})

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

    def names_on(self, text):
        """The names the index gives a line of the sample: (identifier, kind, written)."""
        line = self.lines.index(text) + 1
        out = []
        for r in self.index["names"]["src/sample.cpp"]:
            if r[0] == line:
                m = IDENT.match(self.lines[line - 1].encode(), r[1] - 1)
                out.append((m.group().decode(), r[2], len(r) > 4))
        return out

    def test_names_and_writes(self):
        self.assertEqual(self.names_on("void touch(State& local)"),
                         [("touch", "f", False), ("State", "c", False), ("local", "l", False)])
        self.assertEqual(self.names_on("    gState->count = 3;"), [("gState", "v", False), ("count", "m", True)])
        self.assertEqual(self.names_on("    gState->count++;"), [("gState", "v", False), ("count", "m", True)])
        self.assertEqual(self.names_on("    gState->table[1] = 2;"), [("gState", "v", False), ("table", "m", True)])
        self.assertEqual(self.names_on("    local.count += gState->count;"),
                         [("local", "l", False), ("count", "m", True), ("gState", "v", False), ("count", "m", False)])
        self.assertEqual(self.names_on("    int n = gState->name.size();"),
                         [("n", "l", False), ("gState", "v", False), ("name", "m", False)])
        self.assertEqual(self.names_on("    State::instances = n;"),
                         [("State", "c", False), ("instances", "m", True), ("n", "l", False)])
        self.assertEqual(self.names_on("    Derived* d = gState->owner;"),
                         [("Derived", "c", False), ("d", "l", False), ("gState", "v", False), ("owner", "m", False)])

    def test_names_of_declarations(self):
        self.assertEqual(self.names_on("    Count c = TWICE(n);"),
                         [("Count", "t", False), ("c", "l", False), ("TWICE", "x", False), ("n", "l", False)])
        self.assertEqual(self.names_on("    Mode m = kFast;"),
                         [("Mode", "e", False), ("m", "l", False), ("kFast", "k", False)])
        self.assertEqual(self.names_on("    b->declared();"), [("b", "l", False), ("declared", "f", False)])
        self.assertEqual(self.names_on("    virtual ~Base() {}"), [("Base", "f", False)])
        self.assertEqual(self.names_on("int State::instances = 0;"), [("State", "c", False), ("instances", "m", False)])
        self.assertEqual(self.names_on("    Local().go();"), [("Local", "c", False), ("go", "f", False)])
        self.assertEqual(self.names_on("    Named named(n);"), [("Named", "c", False), ("named", "l", False), ("n", "l", False)])
        self.assertEqual(self.names_on("    using Counter::Counter;"), [("Counter", "c", False), ("Counter", "c", False)])

    def test_names_through_templates_and_macros(self):
        self.assertEqual(self.names_on("    float v = box.value + TWICE_BASE;"),
                         [("v", "l", False), ("box", "l", False), ("value", "m", False), ("TWICE_BASE", "x", False)])
        box = [c for c in self.index["classes"].values() if c["qname"] == "Box"][0]
        line = self.lines.index("    float v = box.value + TWICE_BASE;") + 1
        value = [r for r in self.index["names"]["src/sample.cpp"] if r[0] == line and r[2] == "m"][0]
        self.assertEqual(self.index["usrs"][value[3]], box["fields"][0]["usr"])     # the field of the template
        self.assertEqual(self.names_on("    v = box.get();"), [("v", "l", True), ("box", "l", False), ("get", "f", False)])
        get = [u for u, f in self.index["functions"].items() if f["qname"] == "Box::get"][0]
        line = self.lines.index("    v = box.get();") + 1
        call = [r for r in self.index["names"]["src/sample.cpp"] if r[0] == line and r[2] == "f"][0]
        self.assertEqual(self.index["usrs"][call[3]], get)       # the method of the template, defined out of it
        self.assertEqual(self.names_on("#define TWICE_BASE TWICE(BASE)"),
                         [("TWICE_BASE", "x", False), ("TWICE", "x", False), ("BASE", "x", False)])
        self.assertEqual(self.names_on("#define TWICE(x) ((x) * 2)"), [("TWICE", "x", False)])

        # A type and a constant of an instance of a template: those of the template.
        line = self.lines.index("    Table<int>::Item item = Table<int>::kDown;") + 1
        to = {r[2]: self.index["usrs"][r[3]] for r in self.index["names"]["src/sample.cpp"] if r[0] == line and r[2] in "tk"}
        self.assertIn(to["t"], self.index["typedefs"])
        self.assertIn(to["k"], [k["usr"] for e in self.index["enums"].values() for k in e["constants"]])

    def test_two_programs(self):
        mains = {f["file"]: len(f["steps"]) for f in self.index["functions"].values() if f["qname"] == "main"}
        self.assertEqual(mains, {"src/sample.cpp": 1, "src/other.cpp": 2})

    def test_branches_that_are_not_kept(self):
        at = {t: self.lines.index(t) + 1 for t in ("#if defined(SOME_OS)  // the first", "#elif 1 /* the one", "#elif \\", "#else")}
        opens, kept, third, last = at.values()
        self.assertEqual(self.index["skipped"], {"src/sample.cpp": [[opens, kept], [third, self.lines.index("#endif") + 1]]})
        first, taken, other = [opens, "#if defined(SOME_OS)"], [kept, "#elif 1"], [third, "#elif defined(OTHER_OS)"]
        file, branches = self.model["skipped"][0]
        self.assertEqual((self.model["files"][file], len(self.model["skipped"])), ("src/sample.cpp", 1))
        self.assertEqual(branches, [[opens, kept, [first]], [third, last, [first, taken, other]],
                                    [last, self.lines.index("#endif") + 1, [first, taken, other, [last, "#else"]]]])

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_the_model_of_the_page(self):
        out, functions, names = model.judge(*self.paths, "entry", [])
        self.assertEqual(out, [])
        self.assertGreater(functions, 10)

    def test_declarations(self):
        T = {r["qname"]: r for r in self.index["typedefs"].values()}
        self.assertEqual(self.lines[T["Count"]["line"] - 1], "typedef int Count;")
        E = {r["qname"]: r for r in self.index["enums"].values()}
        self.assertEqual([k["name"] for k in E["Mode"]["constants"]], ["kFast", "kSlow"])
        X = {r["qname"]: r for r in self.index["macros"].values()}
        self.assertEqual(self.lines[X["TWICE"]["line"] - 1], "#define TWICE(x) ((x) * 2)")
        V = {v["qname"] for v in self.index["variables"].values()}
        self.assertNotIn("State::instances", V)      # a static field is a field, not a global
        C = {c["qname"]: c for c in self.index["classes"].values()}
        self.assertIn("declared", [md["name"] for md in C["Base"]["methods"]])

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

    def test_model_comments_of_a_declaration(self):
        F = {f["q"]: f for f in self.model["functions"]}
        # libclang gives the comment of the prototype, met first; the text shown is the definition
        path, line = self.byname["opened"]["comment_at"]
        self.assertEqual((path, self.lines[line - 1]), ("src/sample.cpp", "// various functions to open things"))
        self.assertEqual(F["opened"]["c"], "Opens the thing number n.")
        self.assertEqual(F["opened"]["c2"], ["various functions to open things", self.model["files"].index(path), line])
        self.assertEqual(F["closed"]["c"], "Closes what was opened, whatever it is.")    # only a title on the definition
        self.assertNotIn("c2", F["closed"])
        depth = [v for v in self.model["variables"] if v["q"] == "gDepth"][0]
        self.assertEqual((depth["c"], depth["c2"][0]), ("how deep the walk may go now", "how deep the walk is"))
        self.assertIn("extern int gDepth;", self.lines[depth["c2"][2] - 1])
        self.assertEqual([x.get("c") for x in self.model["macros"] if x["n"] == "DEEPEST"], [None])

    def text(self, f, line):
        """A line of a file of the model, from its runs of lines."""
        for fno, first, lines in self.model["src"]:
            if fno == f and first <= line < first + len(lines):
                return lines[line - first]
        return None

    def model_names(self):
        """The names of the model: [(file, line, column, kind, target, written)]."""
        kinds = {v: k for k, v in KINDS.items()}
        out = []
        for fno, flat in self.model["names"]:
            line = 0
            for i in range(0, len(flat), 4):
                dl, col, kw, target = flat[i:i + 4]
                line += dl
                kind = kinds[kw >> 1]
                out.append((fno, line, col, kind, target + line if kind == "l" else target, kw & 1))
        return out

    def test_model_links_are_on_names(self):
        F = self.model["functions"]
        entry = F[self.model["source"]["entry"]]
        for s in entry["s"]:
            if "a" in s:
                off, col, n = s["a"]
                self.assertEqual(self.text(entry["f"], entry["l"] + off)[col:col + n], s["n"])

    def test_model_data(self):
        m = self.model
        self.assertEqual(m["format"], "ariane-model/3")
        C = {c["q"]: i for i, c in enumerate(m["classes"])}
        for q in ("State", "Derived", "Base"):   # named by touch, or the base of one
            self.assertIn(q, C)
        state = m["classes"][C["State"]]
        self.assertEqual(self.text(state["f"], state["l"]).strip(), "struct State {")
        self.assertIn("shared by the whole compilation", state["c"])
        fields = [m["fields"][i] for i in state["d"]]
        self.assertEqual([f["n"] for f in fields], ["count", "table", "name", "owner", "instances"])
        for f in fields:                          # each field where its name is written
            off, col, n = f["a"]
            self.assertEqual(self.text(state["f"], state["l"] + off)[col:col + n], f["n"])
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

    def test_model_is_closed(self):
        m = self.model
        self.assertEqual([t["n"] for t in m["typedefs"]], ["Count", "Item"])
        self.assertEqual([e["n"] for e in m["enums"]], ["Mode", "Order"])
        self.assertEqual([k["n"] for k in m["constants"]], ["kFast", "kSlow", "kUp", "kDown"])   # named, in entry, in their enumerations
        self.assertEqual([x["n"] for x in m["macros"]], ["BASE", "DEEPEST", "TWICE", "TWICE_BASE"])
        self.assertEqual([(g["n"], m["classes"][g["k"]]["q"]) for g in m["methods"]], [("work", "Base"), ("declared", "Base")])   # pure virtual; declared only
        Q = {f["q"]: f for f in m["functions"]}
        self.assertNotIn("o", Q["entry"])
        self.assertEqual(Q["Base::~Base"]["o"], 1)          # named, never called: out of the slice
        n = m["source"]["functions"]
        self.assertTrue(all("o" not in f for f in m["functions"][:n]))
        self.assertTrue(all("o" in f for f in m["functions"][n:]))

    def test_model_names_lead_to_their_definition(self):
        m = self.model
        tables = {"m": "fields", "v": "variables", "f": "functions", "g": "methods", "t": "typedefs",
                  "e": "enums", "k": "constants", "x": "macros"}
        names = self.model_names()
        self.assertGreater(len(names), 40)
        for fno, line, col, kind, target, write in names:
            text = self.text(fno, line)
            word = IDENT.match(text[col:].encode()).group().decode()
            if kind == "l":
                self.assertLessEqual(target, line)
            elif kind == "c":
                self.assertEqual(m["classes"][target]["q"].split("::")[-1], word)
            else:
                self.assertEqual(m[tables[kind]][target]["n"].lstrip("~"), word, (line, text))
        writes = [m["fields"][t]["n"] for fno, line, col, kind, t, w in names if kind == "m" and w]
        self.assertEqual(writes, ["count", "count", "table", "count", "instances"])

    def test_judge_of_the_links(self):
        self.assertEqual(self.judge.returncode, 0, self.judge.stdout + self.judge.stderr)
        self.assertIn("écart 0", self.judge.stdout)


if __name__ == "__main__":
    unittest.main()

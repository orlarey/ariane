// Judge of the guessed commands (web/cxx/commands.js) and of the merge (web/cxx/merge.js), on small
// projects whose answers are known.
//
//   node tests/commands.mjs
import assert from "node:assert/strict";
import { blob, guess, matcher, normal, prints } from "../web/cxx/commands.js";
import { Index } from "../web/cxx/merge.js";

const project = (files) => new Map(Object.entries(files).map(([p, t]) => [p, new TextEncoder().encode(t)]));
const system = (x) => ["vector", "getopt.h", "stdio.h"].includes(x);
const args = (g, file) => g.units.find((u) => u.file === file).args;

{ // The units, what is left aside, the folders of the headers.
  const g = guess(project({
    "src/main.cpp": '#include <vector>\n#include "tree.hh"\n#include "near.hh"\n#include <pub/api.hh>\n#include <getopt.h>\n#include "util/x.hh"\n#include <windows.h>\n',
    "src/near.hh": '#include "deep.hh"\n',
    "src/tlib/tree.hh": "", "src/tlib/deep.hh": "", "src/getopt.h": "", "include/pub/api.hh": "", "src/lib/util/x.hh": "",
    "src/build.cc": "", "src/latest.cc": "", "src/plain.c": "#include <stdio.h>\n",
    "src/tree_test.cc": "", "src/tests/a.cc": "", "src/third_party/z.cc": "", "src/build/gen.cc": "", "examples/e.cc": "",
  }), {}, system);
  assert.deepEqual(g.units.map((u) => u.file), ["src/build.cc", "src/latest.cc", "src/main.cpp", "src/plain.c"]);
  assert.deepEqual(g.aside, ["examples/e.cc", "src/build/gen.cc", "src/tests/a.cc", "src/third_party/z.cc", "src/tree_test.cc"]);
  // "x" alone asks for these: they are not given to <x>. The file beside who asks needs no folder.
  assert.deepEqual(args(g, "src/main.cpp"), ["-xc++", "-std=gnu++20", "-iquote", "/p/src/tlib", "-I/p/include", "-iquote", "/p/src/lib"]);
  assert.deepEqual(args(g, "src/plain.c").slice(0, 2), ["-iquote", "/p/src/tlib"]);
  assert.deepEqual(g.missing, ["windows.h"]);
  assert.deepEqual(g.standard, ["getopt.h", "stdio.h", "vector"]);
}
{ // Where several files answer, the nearest to who asks; the files outside the project come last.
  const g = guess(project({ "a/one.cc": '#include "sub/h.hh"\n', "a/in/sub/h.hh": "", "b/in/sub/h.hh": "", "a/two.cc": '#include "far.hh"\n', "b/far.hh": "" }), { sources: ["a/"] }, system);
  assert.deepEqual(args(g, "a/one.cc").slice(2), ["-iquote", "/p/a/in", "-iquote", "/p/b"]);
}
{ // The macros tested and never defined, those of the system apart; the options chosen.
  const g = guess(project({ "m.cc": "#ifdef OCPP_BUILD\n#endif\n#if defined(OCPP_BUILD) && !defined(__APPLE__) // NOT_ME\n#endif\n#define MINE\n#ifdef MINE\n#endif\n#ifndef GUARD\n#define GUARD\n#endif\n" }),
    { definitions: ["OCPP_BUILD", "N=2"], standard: "c++17" }, system);
  assert.deepEqual(g.macros, { project: [{ name: "OCPP_BUILD", tests: 2 }], system: ["__APPLE__"] });
  assert.deepEqual(args(g, "m.cc"), ["-xc++", "-std=c++17", "-DOCPP_BUILD", "-DN=2"]);
}
{ // A library made of headers: its headers are the units.
  assert.deepEqual(guess(project({ "h.hpp": "", "test/t.cc": "" }), {}, system).units.map((u) => u.file), ["h.hpp"]);
}
assert.equal(normal("a/./b/../c"), "a/c");
assert.equal(normal("../a"), null);

{ // The files to receive, asked for as they are named; the patterns of what is left aside.
  const files = project({ "a.cc": '#include "b.hh"\n', "b.hh": '#include "c.hh"\n', "c.hh": "", "d.hh": "" }), known = new Map([...files.keys()].map((p) => [p, null]));
  assert.deepEqual(guess(known, { sources: [] }, system).wanted.sort(), ["a.cc", "b.hh", "c.hh", "d.hh"]);
  const m = matcher(["gen/", "src/old/", "*.min.cc", "src/x*.cc"]);
  assert.deepEqual(["gen/a.cc", "src/gen/a.cc", "src/old/b.cc", "lib/src/old/b.cc", "src/q.min.cc", "src/xy.cc", "src/z/xy.cc", "agen/a.cc"].map(m),
    [true, true, true, false, true, true, false, false]);
}
{ // The print of a file: its content, where its includes lead, the options it names; nothing else.
  assert.equal(await blob(new TextEncoder().encode("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");   // git hash-object
  const base = { "src/a.cc": '#include "h.hh"\n#ifdef OPT\n#endif\n', "src/b.cc": '#include "h.hh"\n#include "k.hh"\n', "inc/h.hh": "", "inc/k.hh": "" };
  const of = async (texts, settings = {}) => { const f = project(texts); return (await prints(f, new Map(), guess(f, settings, system), settings)).prints; };
  const was = await of(base), changed = (now) => [...now.keys()].filter((p) => now.get(p) !== was.get(p)).sort();
  assert.deepEqual(changed(await of(base)), []);
  assert.deepEqual(changed(await of({ ...base, "inc/k.hh": "int k;" })), ["inc/k.hh"]);
  assert.deepEqual(changed(await of({ ...base, "src/k.hh": "" })), ["src/b.cc", "src/k.hh"]);        // it hides inc/k.hh
  assert.deepEqual(changed(await of(base, { definitions: ["OPT"] })), ["src/a.cc"]);
  // An include whose name is a macro: nothing defines it, or a header's name, or anything.
  const by = async (define, more) => (await of({ "m.cc": "#ifdef M\n#include M\n#endif\n", "d.hh": define, ...more })).get("m.cc");
  assert.equal(await by("", {}), await by("", { "x.hh": "" }));
  assert.equal(await by('#define M "k.hh"', { "k.hh": "" }), await by('#define M "k.hh"', { "k.hh": "", "x.hh": "" }));
  assert.notEqual(await by('#define M "k.hh"', { "k.hh": "" }), await by('#define M "k.hh"', { "x.hh": "" }));
  assert.notEqual(await by("#define M STR(k.hh)", {}), await by("#define M STR(k.hh)", { "x.hh": "" }));
  const { "inc/k.hh": gone, ...less } = base;
  assert.deepEqual(changed(await of(less)), ["src/b.cc"]);
}
{ // The merge does not depend on the order of the answers: the first unit counts, and for a variable the comment.
  const texts = {
    A: { functions: { f: { name: "f", line: 1 } }, variables: { v: { line: 1, definition: true } } },
    B: { functions: { f: { name: "f", line: 9 }, g: { name: "g" } }, variables: { v: { line: 2, comment: "why" } }, decl_comments: { f: { comment: "of f" } } },
    H: [[1, 1, "f", "f"], [2, 1, "l", 2]], I: [[1, 1, "f", "g"]], N: [[3, 1, "f", "f", 1]],
  };
  const units = [{ file: "a.cc", errors: 0, pieces: [["a.cc", "A", ""], ["h.hh", "", "H"]] },
    { file: "b.cc", errors: 0, pieces: [["b.cc", "B", "N"], ["h.hh", "", "I"]] }, { file: "c.cc", errors: "stopped" }];
  const index = (order) => { const x = new Index((h) => texts[h]); for (const r of order) x.add(r, units[r]); return x.done(); };
  const i = index([0, 1, 2]);
  assert.deepEqual(index([2, 1, 0]), i);
  assert.deepEqual(i.functions, { f: { name: "f", line: 1, comment: "of f" }, g: { name: "g" } });
  assert.deepEqual(i.variables, { v: { line: 2, comment: "why" } });
  assert.deepEqual(i.usrs, ["f"]);
  assert.deepEqual(i.names, { "b.cc": [[3, 1, "f", 0, 1]], "h.hh": [[1, 1, "f", 0], [2, 1, "l", 2]] });
  assert.deepEqual([i.source.units, i.source.units_with_errors], [3, 1]);
}
{ // A unit with errors comes after the others; and where all have errors, a name is kept as soon as one gives it.
  const texts = { F: { functions: { f: { name: "f", line: 1 } } }, G: { functions: { f: { name: "f", line: 2 } } }, P: [[1, 1, "f", "p"]], Q: [[1, 1, "f", "q"], [2, 1, "f", "q"]], R: [[1, 5, "l", 1], [2, 1, "f", "r"]] };
  const units = [{ file: "a.cc", errors: 2, pieces: [["h.hh", "F", "P"], ["k.hh", "", "P"]] }, { file: "b.cc", errors: 1, pieces: [["k.hh", "", "Q"], ["h.hh", "", "R"]] },
    { file: "c.cc", errors: 0, pieces: [["h.hh", "G", "Q"]] }, { file: "d.cc", errors: 3, pieces: [["k.hh", "", "R"]] }, { file: "e.cc", errors: 0, pieces: [["h.hh", "F", "R"]] }];
  const orders = (l) => (l.length ? l.flatMap((x) => orders(l.filter((y) => y !== x)).map((o) => [x, ...o])) : [[]]);
  for (const order of orders([0, 1, 2, 3, 4])) {
    const x = new Index((h) => texts[h]);
    for (const r of order) x.add(r, units[r]);
    const i = x.done(), said = Object.fromEntries(Object.entries(i.names).map(([p, l]) => [p, l.map((n) => [n[0], n[1], n[2] === "l" ? "" : i.usrs[n[3]]].join(" "))]));
    assert.deepEqual([i.functions.f.line, said], [2, { "h.hh": ["1 1 q", "2 1 q"], "k.hh": ["1 1 p", "1 5 ", "2 1 q"] }]);
  }
}
console.log("commands and merge: ok");

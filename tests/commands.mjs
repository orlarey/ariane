// Judge of the guessed commands (web/cxx/commands.js) and of the merge (web/cxx/merge.js), on small
// projects whose answers are known.
//
//   node tests/commands.mjs
import assert from "node:assert/strict";
import { guess, normal } from "../web/cxx/commands.js";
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
  const g = guess(project({ "a/one.cc": '#include "sub/h.hh"\n', "a/in/sub/h.hh": "", "b/in/sub/h.hh": "", "a/two.cc": '#include "far.hh"\n', "b/far.hh": "" }), { project: "a/" }, system);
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

{ // The merge does not depend on the order of the answers: the first unit counts, and for a variable the comment.
  const none = { decl_comments: {}, classes: {}, typedefs: {}, enums: {}, macros: {}, errors: 0 };
  const one = { ...none, file: "a.cc", functions: { f: { name: "f", line: 1 } }, variables: { v: { line: 1, definition: true } }, names: { "h.hh": [[1, 1, "f", "f"], [2, 1, "l", 2]] } };
  const two = { ...none, file: "b.cc", functions: { f: { name: "f", line: 9 }, g: { name: "g" } }, variables: { v: { line: 2, comment: "why" } }, names: { "h.hh": [[1, 1, "f", "g"]], "b.cc": [[3, 1, "f", "f", 1]] },
    decl_comments: { f: { comment: "of f" } } };
  const index = (order) => { const x = new Index(); for (const r of order) x.add(r, [one, two, { file: "c.cc", errors: "stopped" }][r]); return x.done(); };
  const i = index([0, 1, 2]);
  assert.deepEqual(index([2, 1, 0]), i);
  assert.deepEqual(i.functions, { f: { name: "f", line: 1, comment: "of f" }, g: { name: "g" } });
  assert.deepEqual(i.variables, { v: { line: 2, comment: "why" } });
  assert.deepEqual(i.usrs, ["f"]);
  assert.deepEqual(i.names, { "b.cc": [[3, 1, "f", 0, 1]], "h.hh": [[1, 1, "f", 0], [2, 1, "l", 2]] });
  assert.deepEqual([i.source.units, i.source.units_with_errors], [3, 1]);
}
console.log("commands and merge: ok");

// Judge of the comparison of two versions (web/since.js), without a browser, against the specification
// L-APPLICATION-WEB.md, « Depuis ma dernière visite ».
//
//   node tests/since.js            the rules
//   node tests/since.js do FILE    what the page computes, for tests/since.py, which computes it too: FILE, a JSON
//                                  list of [before, now], two lists of entities
//
//   rules      each pass and each state, one by one, with what must not be brought together
//   chance     versions made at random from few names, files and bodies: what the definition asks holds for each,
//              whatever the order of the lists; and what is new one way is taken away the other way
//   kept       what is kept of a version gives the same entities back
const fs = require("fs"), path = require("path");
const N = require(path.join(__dirname, "..", "web", "notes.js")), S = require(path.join(__dirname, "..", "web", "since.js"));

if (process.argv[2] === "do") {
  const pairs = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  fs.writeFileSync(1, JSON.stringify(pairs.map(([before, now]) => { const { states, gone } = S.compare(before, now); return { states: Object.fromEntries([...states].map(([id, s]) => [id, [s.state, s.was && s.was.id, s.review]])), gone: gone.map((f) => f.id) }; })));
  process.exit(0);
}

let failures = 0, checks = 0;
const check = (ok, what) => { checks++; if (!ok) { failures++; if (failures < 40) console.log("FAILED", what); } };
const E = (id, more = {}) => ({ id, q: id, sort: "fonction", file: "a.cpp", line: 1, h: "h-" + id, c: "c", ...more });
// In a line: the state of each entity that has one, then what was taken away.
const told = ({ states, gone }) => [...states].map(([id, s]) => id + " " + s.state + (s.review ? " !" : "") + (s.was ? " < " + s.was.id : "")).sort().concat(gone.map((f) => "- " + f.id).sort()).join(", ");
const rule = (before, now, want, what) => { const got = told(S.compare(before, now)); check(got === want, what + ": " + got + " and not " + want); };

{
  const f = E("f"), g = E("g"), none = N.digest("");
  rule([f, g], [g, f], "", "the same");
  rule([f], [{ ...f, line: 9 }], "", "lower in its file");
  rule([f], [{ ...f, h: "x", c: "y" }], "f changée < f", "its body and its comment");
  rule([f], [{ ...f, h: "x" }], "f changée ! < f", "its body, and not its comment");
  rule([{ ...f, c: none }], [{ ...f, h: "x", c: none }], "f changée < f", "its body, and it has no comment");
  rule([f], [{ ...f, c: "y" }], "f recommentée < f", "its comment");
  rule([f], [f, g], "g nouvelle", "one more");
  rule([f, g], [f], "- g", "one less");
  rule([f], [{ ...f, id: "k", q: "k" }], "k renommée < f", "another name");
  rule([f], [{ ...f, id: "k", q: "k", c: "y" }], "k recommentée < f", "another name and another comment");
  rule([f], [{ ...f, id: "f2", file: "b.cpp" }], "f2 déplacée < f", "another file");
  rule([f], [{ ...f, file: "b.cpp" }], "f déplacée < f", "another file, the same identifier");
  rule([f], [{ ...f, id: "f(int)", h: "x" }], "f(int) changée ! < f", "another parameter");
  rule([f], [{ ...f, id: "f(int)" }], "", "another identifier, and nothing else");
  rule([f], [{ ...f, id: "k", q: "k", h: "x" }], "k nouvelle, - f", "another name and another body");
  rule([f], [{ ...f, id: "f2", file: "b.cpp", h: "x" }], "f2 nouvelle, - f", "another file and another body");
  rule([f], [{ ...f, id: "k", q: "k", sort: "classe" }], "k nouvelle, - f", "another sort of thing");
  // Two that may be the same: none is.
  const a = E("a", { h: "=" }), b = E("b", { h: "=" });
  rule([a, b], [E("k", { h: "=" })], "k nouvelle, - a, - b", "one body for two that were taken away");
  rule([a], [E("k", { h: "=" }), E("l", { h: "=" })], "k nouvelle, l nouvelle, - a", "one body for two new ones");
  rule([E("f(int)", { q: "f" }), E("f(char)", { q: "f" })], [E("f(long)", { q: "f" })], "f(long) nouvelle, - f(char), - f(int)", "one name for two that were taken away");
  // The passes, one after the other: the same body is a better reason than the same name; what a pass has taken is no longer there for the next.
  rule([E("f(int)", { q: "f", h: "1" })], [E("k", { q: "k", h: "1" }), E("f(char)", { q: "f", h: "2" })], "f(char) nouvelle, k renommée < f(int)", "its body went under another name, and its name to another body");
  rule([E("f1", { q: "f", h: "=" }), E("g1", { q: "g", h: "=" })], [E("f2", { q: "f", h: "=" }), E("g2", { q: "g", h: "=" })], "", "two of the same body, each with its name");
  rule([E("f1", { q: "f", h: "=" }), E("g1", { q: "g", h: "=" })], [E("f2", { q: "f", h: "=" }), E("k", { q: "k", h: "=" })], "k renommée < g1", "of two of the same body, one has kept its name");
}

// Versions of few names, files and bodies, for the same to come often. The definition, asked of the result: nothing that a pass
// would bring together is left apart, and what was brought together by a pass was alone.
let state = Number(process.env.SEED) || 7;
const rnd = (n) => { state = (Math.imul(state, 1103515245) + 12345) >>> 0; return Math.floor(state / 4294967296 * n); };
const shuffled = (l) => l.map((x) => [rnd(1e9), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
for (let round = 0; round < 4000; round++) {
  const some = () => { const by = new Map(); for (let i = rnd(9); i > 0; i--) { const q = "n" + rnd(4), file = "f" + rnd(2), u = E(q + "/" + file + "/" + rnd(3), { q, file, h: "h" + rnd(4), c: "c" + rnd(2), sort: rnd(5) ? "fonction" : "classe" }); by.set(u.id, u); } return [...by.values()]; };
  const before = some(), now = some(), got = S.compare(before, now), was = new Map(), text = told(got);
  check(told(S.compare(shuffled(before), shuffled(now))) === text, "the order of the lists does not matter: " + text);
  const old = new Map(before.map((u) => [u.id, u])), fresh = now.filter((g) => got.states.get(g.id)?.state === "nouvelle");
  for (const [id, s] of got.states) if (s.was) { check(!was.has(s.was.id), "one that was, for one that is: " + text); was.set(s.was.id, id); }
  for (const g of now) { const f = old.get(g.id), s = got.states.get(g.id); check(!f || (s ? s.was === f : f.h === g.h && f.c === g.c && f.q === g.q && f.file === g.file), "the same identifier, the same entity: " + text); }
  const back = S.compare(now, before);
  check(fresh.map((g) => g.id).sort().join() === back.gone.map((g) => g.id).sort().join(), "what is new one way is taken away the other way: " + text);
  for (const key of [(u) => [u.sort, u.h].join(), (u) => [u.sort, u.q, u.file].join()]) {
    const count = (l) => { const m = new Map(); for (const u of l) m.set(key(u), (m.get(key(u)) || 0) + 1); return m; }, news = count(fresh), olds = count(got.gone);
    for (const [k, n] of news) check(!(n === 1 && olds.get(k) === 1), "left apart, though alone on each side: " + text);
  }
  const r = JSON.parse(JSON.stringify(S.record({ uid: S.uidOf("p", "[]"), project: "p" }, now)));
  check(JSON.stringify(S.unitsOf(r)) === JSON.stringify(now.map(({ id, q, sort, file, line, h, c }) => ({ id, q, sort, file, line, h, c }))), "what is kept gives the same entities back");
}

console.log(failures ? failures + " failures" : "ok: " + checks + " checks");
process.exit(failures ? 1 : 0);

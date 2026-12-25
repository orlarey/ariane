// Judge of the comparison of two versions (web/since.js), without a browser, against the specification
// L-APPLICATION-WEB.md, « Depuis ma dernière visite » and « Les lignes changées ».
//
//   node tests/since.js            the rules
//   node tests/since.js do FILE    what the page computes, for tests/since.py, which computes it too: FILE, a JSON
//                                  list of [before, now], two lists of entities
//   node tests/since.js lines FILE the places where texts have changed, for the same: FILE, a JSON list of [f, g], two texts
//
//   rules      each pass and each state, one by one, with what must not be brought together
//   chance     versions made at random from few names, files and bodies: what the definition asks holds for each,
//              whatever the order of the lists; and what is new one way is taken away the other way
//   kept       what is kept of a version gives the same entities back
//   places     where a text has changed, on texts written for it: what is laid out again is no place, a renamed function
//              has none for its own name, comments are apart from the code, a lexeme of several lines is cut
//   lines      texts made at random and changed at random: with its old lines back in each place, the new text says what the
//              old one said; no longer list of common lines, or of common lexemes, is found by looking at all of them; what
//              is neither gone nor new is the same on both sides
const fs = require("fs"), path = require("path");
const N = require(path.join(__dirname, "..", "web", "notes.js")), S = require(path.join(__dirname, "..", "web", "since.js"));

if (process.argv[2] === "do") {
  const pairs = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  fs.writeFileSync(1, JSON.stringify(pairs.map(([before, now]) => { const { states, gone } = S.compare(before, now); return { states: Object.fromEntries([...states].map(([id, s]) => [id, [s.state, s.was && s.was.id, s.review]])), gone: gone.map((f) => f.id) }; })));
  process.exit(0);
}

if (process.argv[2] === "lines") {
  fs.writeFileSync(1, JSON.stringify(JSON.parse(fs.readFileSync(process.argv[3], "utf8")).map(([f, g]) => S.changes(f, g))));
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

// ---- places
const T = (text, more = {}) => ({ name: "f", lines: text.split("\n"), said: [], marks: null, ...more });
// In a line: old lines > new lines, the lexemes gone and new; for the code, the comments of the text (c), those above it (h).
const cutOut = (t, where, part) => where.map(([l, col, n]) => (part === "head" ? t.said.join("\n").split("\n") : t.lines)[l].slice(col, col + n)).join(" ");
const laid = (f, g) => { const c = S.changes(f, g); return [["code", ""], ["words", "c "], ["head", "h "]].flatMap(([k, says]) => c[k].map((p) => says + p.old + ">" + p.now + (p.now.length ? "" : "^" + p.before) + " -" + cutOut(f, p.gone, k) + " +" + cutOut(g, p.fresh, k))).join(" | "); };
const place = (f, g, want, what) => { const got = laid(typeof f === "string" ? T(f) : f, typeof g === "string" ? T(g) : g); check(got === want, what + ": " + got + " and not " + want); };
{
  const f = "int f(int x)\n{\n  a(x);\n  b(x);\n  return x;\n}";
  place(f, f, "", "the same text");
  place(f, f.replace("a(x);\n  b(x);", "a(x); b(x);").replace("return x", "return\n    x"), "", "laid out again");
  place(f, f.replace("b(x)", "b(x, 1)"), "3>3 - +, 1", "a line changed");
  place(f, f.replace("  b(x);\n", ""), "3>^3 -b ( x ) ; +", "a line gone: the line that comes next");
  place(f, f.replace("  b(x);\n", "\n  // why\n  b(x);\n  c(x);\n"), ">6 - +c ( x ) ; | c >4 - +why", "a line and a comment added");
  place(f, f.replace(";\n}", ";"), "5>^null -} +", "the last line gone");
  place(f, T(f.replace("int f", "int g"), { name: "g" }), "", "renamed only");
  place(f, T(f.replace("int f", "int g").replace("a(x)", "a(y)"), { name: "g" }), "2>2 -x +y", "renamed and changed");
  place(f, f.replace("a(x)", "c(x)").replace("return x", "return y"), "2>2 -a +c | 4>4 -x +y", "two places, a line that stays between them");
  place(f, f.replace("a(x);", "c(x);").replace("  b(x);", "\n  b(x);\n  // so\n"), "2>2 -a +c | c >5 - +so", "blank lines count for nothing");
  place("f(R\"(a\nb\n\nc)\")", "f(R\"(a\nB\n\nc)\")", "1>1 -b +B", "a text of several lines: the line that has changed");
  place("f(R\"(a\nb)\")", "f(R\"(a\n\nb)\")", ">1 - +", "and a blank line in it counts");
  place("#if A\nx\n#endif", "#if A x\n#endif", "0,1>0 - +", "the end of a directive moved: a lexeme that has no width");
  const c = (a, b) => ["/* " + a + "\n * one two\n " + b + " */ int x;", { said: ["// Says.\n// " + a, "Another.\n" + b] }];
  place(T(...c("up", "down")), T(...c("up", "on")), "c 2>2 -down +on | h 3>3 -down +on", "the words of comments, those above apart");
  place(f.replace("  b(x);", "  // why\n  b(x);  // so"), f, "c 3>^3 -why + | c 4>^3 -so +", "comments gone: the line of code that they were for");
  place(f.replace("  return x;", "  // last\n  return x;"), f.replace("return x", "return y"), "5>4 -x +y | c 4>^4 -last +", "and when this line has changed, what is in its place");
  place(f.replace("  a(x);", "  // up\n  a(x);").replace("  return x;", "  // down\n  return x;  // out"), f.replace("  a(x);", "  // above\n  a(x);").replace("return x;", "return x;  // done"),
    "c 2>2 -up +above | c 5>^5 -down + | c 6>5 -out +done", "comments that lines of code part are not at the same place");
  place(T("int x;", { said: ["one two\nthree"] }), T("int x;", { said: ["one\ntwo three"] }), "", "a comment cut into other lines");
  const js = (b) => T("const a = `x\n" + b + "` + f;", { marks: [[0, 10, 1, b.length + 1, 0]] });
  place(js("y"), js("zz"), "1>1 -y` +zz`", "TypeScript: a template of two lines");
}
// ---- lines
{
  // The length of the longest common list, by the plain recursion, without what common sets apart.
  const longest = (a, b) => { let row = new Array(b.length + 1).fill(0); for (const x of a) { const next = [0]; b.forEach((y, j) => next.push(x === y ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next; } return row[b.length]; };
  const W = ["a", "b", "(", ")", ";", "{", "}", "f", "x1"], some = (n) => Array.from({ length: 1 + rnd(n) }, () => W[rnd(W.length)]).join(" "), line = () => (rnd(7) ? some(4) : "") + (rnd(5) ? "" : " // " + some(3));
  const says = (text) => N.lexemes(text).code.join(" ");
  for (let round = 0; round < 3000; round++) {
    const f = Array.from({ length: rnd(12) }, line), g = f.slice();
    for (let k = rnd(5); k > 0; k--) { const at = rnd(g.length + 1); if (rnd(3) === 0) g.splice(at, 0, line()); else if (rnd(2)) g.splice(at, 1); else if (g[at] !== undefined) g.splice(at, 1, ...(rnd(2) ? g[at].split(/ (?=[^/]*$)/) : [some(3) + g[at]])); }
    const a = T(f.join("\n")), b = T(g.join("\n")), c = S.changes(a, b), what = JSON.stringify([a.lines, b.lines, c.code]);
    // Each place given its old lines back: before the line that stays next, or at the end.
    const text = [], drop = new Set(c.code.flatMap((p) => p.now)), end = c.code.filter((p) => p.before === null);
    b.lines.forEach((l, i) => { for (const p of c.code) if (p.before === i) text.push(...p.old.map((o) => a.lines[o])); if (!drop.has(i)) text.push(l); });
    for (const p of end) text.push(...p.old.map((o) => a.lines[o]));
    check(says(text.join("\n").replace(/\/\/.*$/gm, "")) === says(a.lines.join("\n")), "the old code again: " + what);
    check((says(a.lines.join("\n")) === says(b.lines.join("\n"))) === !c.code.length, "a place when the code differs, and only then: " + what);
    for (const k of ["code", "words"]) {
      const x = N.rows(a.lines, "f")[k].map((r) => r[1].join(" ")), y = N.rows(b.lines, "f")[k].map((r) => r[1].join(" ")), pairs = S.common(x, y);
      check(pairs.length === longest(x, y), "the longest list of lines: " + what);
      check(pairs.every(([i, j], n) => x[i] === y[j] && (!n || (i > pairs[n - 1][0] && j > pairs[n - 1][1]))), "lines that are the same, in their order: " + what);
      for (const p of c[k]) {
        const held = (t, ls) => N.rows(t.lines, "f")[k].filter((r) => ls.includes(r[0])).flatMap(([l, h, w]) => h.map((s, i) => [s, l + "," + w[i]])), left = held(a, p.old), right = held(b, p.now);
        const stay = (l, away) => l.filter(([, w]) => !away.some((o) => o.join() === w)).map(([s]) => s).join(" "), gone = stay(left, p.gone);
        check(gone === stay(right, p.fresh), "what is neither gone nor new is the same on both sides: " + what);
        check(left.length - p.gone.length === longest(left.map((s) => s[0]), right.map((s) => s[0])), "the longest list of lexemes: " + what);
      }
    }
  }
  const many = Array.from({ length: 9000 }, (_, i) => "v" + (i * 7919) % 9000), other = many.slice().reverse(), t = Date.now();
  check(S.common(["a", ...many, "z"], ["a", ...other, "z"]).length === 2 && Date.now() - t < 2000, "too many pairs to look at: what begins and ends both");
}

console.log(failures ? failures + " failures" : "ok: " + checks + " checks");
process.exit(failures ? 1 : 0);

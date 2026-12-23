// Judge of the annotations (web/notes.js), without a browser, against the specification RELIRE-LE-CODE.md.
//
//   node tests/notes.js                 the rules
//   node tests/notes.js prints LIST     the fingerprints of texts: LIST, a JSON file of [[lines, name, said]],
//                                       for tests/prints.py, which computes them too
//
//   fingerprints   planted changes: each changes h, or c, or neither, as it must
//   review         every kind of annotation, every kind of change
//   lines          lines moved, repeated, changed, in another version
//   life           every sequence of five events at most: no answer closes, nothing disappears
//   joining        in any order, once or twice: the same, and no event is lost
//   backup         written and read again; damaged: what can be read is, the rest is counted
const fs = require("fs"), path = require("path");
const N = require(path.join(__dirname, "..", "web", "notes.js"));

if (process.argv[2] === "prints") {
  fs.writeFileSync(1, JSON.stringify(JSON.parse(fs.readFileSync(process.argv[3], "utf8")).map(([x, name, said]) => { const p = N.fingerprints(x, name, said); return [p.h, p.c]; })));
  process.exit(0);
}

let failures = 0, checks = 0;
const check = (ok, what) => { checks++; if (!ok) { failures++; if (failures < 40) console.log("FAILED", what); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// A draw that can be done again.
let seed = Number(process.env.SEED) || 7;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); };

// ---- fingerprints -----------------------------------------------------------------------------------------
const TEXT = `static int area(const Shape& s, int k)
{
    // the square first
    if (k == 0) return area(s, 1) - -1;   /* never negative */
#if defined(WIDE) && WIDE > 1
    const char* u = "http://x \\" // not a comment";
#endif
#define TWICE(x) ((x) + (x))
    vector<vector<int> > v; char c = '"'; long n = 1'000'000;
    return s.w * s.h;
}`;
const print = (t, name = "area", said = ["Says how large it is."]) => N.fingerprints(t.split("\n"), name, said);
const base = print(TEXT);
const put = (a, b) => { check(TEXT.includes(a), "the text to change holds " + a); return TEXT.replace(a, b); };
for (const [what, now, h, c] of [
  ["the same text", print(TEXT), 0, 0],
  ["other spaces", print(TEXT.replace(/^ +/gm, "\t").replace("k == 0", "k==0")), 0, 0],
  ["a line cut in two", print(put("return s.w * s.h;", "return s.w\n        * s.h;")), 0, 0],
  ["lines joined", print(put("\n{\n", " { ")), 0, 0],
  ["Windows ends of lines", print(TEXT.replace(/\n/g, "\r\n")), 0, 0],
  ["two templates closed together", print(put("<int> >", "<int>>")), 0, 0],
  ["a macro on two lines", print(put("TWICE(x) ((x)", "TWICE(x) \\\n   ((x)")), 0, 0],
  ["the comment above", print(TEXT, "area", ["Says how wide it is."]), 0, 1],
  ["no comment above", print(TEXT, "area", []), 0, 1],
  ["the comment above cut into other lines", print(TEXT, "area", ["Says how\nlarge it is."]), 0, 0],
  ["a comment in the body", print(put("the square first", "the square, first")), 0, 1],
  ["a comment taken out", print(put("/* never negative */", "")), 0, 1],
  ["a comment added", print(put("return s.w", "/* w by h */ return s.w")), 0, 1],
  ["a comment written the other way", print(put("/* never negative */", "// never negative")), 0, 0],
  ["code put in a comment", print(put("return s.w * s.h;", "// return s.w * s.h;")), 1, 1],
  ["a name", print(put("s.w", "s.x")), 1, 0],
  ["a number", print(put("1'000'000", "1'000'001")), 1, 0],
  ["a string", print(put("http://x", "http://y")), 1, 0],
  ["what looks like a comment in a string", print(put("// not a", "// nor a")), 1, 0],
  ["a space in a string", print(put("not a comment", "not  a comment")), 1, 0],
  ["a character", print(put("'\"'", "'x'")), 1, 0],
  ["a branch that #if sets aside", print(put("WIDE > 1", "WIDE > 2")), 1, 0],
  ["- - made --", print(put("- -1", "--1")), 1, 0],
  ["the end of a #define moved", print(put("(x))\n    vector<vector<int> > v;", "(x)) vector<vector<int> > v;\n   ")), 1, 0],
  ["the order of two terms", print(put("s.w * s.h", "s.h * s.w")), 1, 0],
  ["renamed, with its call to itself", print(TEXT.replace(/\barea\b/g, "surface"), "surface"), 0, 0],
  ["renamed, its call to itself left", print(put("static int area", "static int surface"), "surface"), 1, 0],
  ["a call to another in place of itself", print(put("return area(s", "return surface(s")), 1, 0],
]) {
  check((now.h !== base.h) === !!h, what + ": the body is " + (h ? "" : "not ") + "another");
  check((now.c !== base.c) === !!c, what + ": the comments are " + (c ? "" : "not ") + "others");
}
check(N.fingerprints(["~Node() { x(); }"], "~Node").h === N.fingerprints(["~Leaf() { x(); }"], "~Leaf").h, "a destructor renamed with its class");
check(N.fingerprints(['auto s = R"--(// "no" )" comment)--"; // yes'], "s").c === N.fingerprints(["int s; // yes"], "s").c, "a raw string holds no comment");
const cut = put("http://x", "http:\\\n//x");
check(print(cut).h !== base.h && same(print(cut), print(cut.replace(/\n/g, "\r\n"))), "a string cut in two lines, whatever their ends");
check(/^[0-9a-f]{14}$/.test(base.h) && N.digest("") !== N.digest("\u0000"), "a digest is 14 digits");

// ---- to be read again ---------------------------------------------------------------------------------------
const on = (h, c, id = "f") => ({ id, q: id, file: "a.cpp", line: 1, commit: "1", h, c });
for (const says of N.SAYS) {
  const v = N.view(N.lay("p", { says, on: on("1", "2"), lines: null, path: [], text: "" })), code = says === "code" || says === "compris";
  check(!N.toReview(v, { h: "1", c: "2" }), says + ": nothing has changed");
  check(N.toReview(v, { h: "9", c: "2" }), says + ": the body has changed");
  check(N.toReview(v, { h: "1", c: "9" }) === !code, says + ": the comment has changed");
  check(N.toReview(N.view(N.fromMarks("p", { f: { q: "f" } })[0]), { h: "1", c: "2" }), "a mark of the first pages is to be read again");
}

// ---- the lines chosen -----------------------------------------------------------------------------------------
const was = { at: 3, text: ["  a();", "\tb( x );"] };
for (const [what, text, at] of [
  ["where they were", ["1", "2", "3", "  a();", "\tb( x );", "4"], 3], ["lower, with other spaces", ["1", "2", "3", "4", "5", "a();", "  b( x );"], 5],
  ["twice: the nearest", ["a();", "b( x );", "2", "3", "a();", "b( x );"], 4], ["cut by another line", ["a();", "c();", "b( x );"], null],
  ["changed", ["1", "2", "3", "a();", "b( y );"], null], ["at the very end, cut", ["1", "2", "a();"], null], ["nothing", [], null],
]) check(N.findLines(was, text) === at, "lines " + what + ": " + N.findLines(was, text) + ", not " + at);

// ---- the life of an annotation ---------------------------------------------------------------------------------
// The rules of the specification, written another way: what an event does in a state; anything else changes nothing.
const RULES = { "ouverte repondre": "répondue", "ouverte fermer": "fermée", "répondue fermer": "fermée", "répondue rouvrir": "ouverte", "fermée rouvrir": "ouverte", "ouverte retirer": "retirée" };
const DOES = ["noter", "maintenir", "exporter", "repondre", "fermer", "rouvrir", "retirer"];
const date = (i) => new Date(1.7e12 + i * 1000).toISOString();
let lives = 0;
for (const says of ["commentaire", "compris"]) {
  const laid = N.lay("p", { says, on: on("1", "2"), lines: null, path: [], text: "why" });
  laid.events[0].at = date(0);
  (function go(events, state, exported) {
    const v = N.view({ ...laid, events: [laid.events[0], ...events.slice().reverse()] });         // the order of the list does not matter
    lives++;
    check(v && v.state === state && v.says === says && v.texts[0] === "why", says + ", " + events.map((e) => e.does) + ": " + (v && v.state) + ", not " + state);
    if (events.length === 5) return;
    for (const does of DOES) {
      const e = { ...N.event(does, { text: "t", kind: "fait", on: on("3", "4"), lines: null, batch: "commentaires" }), at: date(events.length + 1) };
      const next = (does === "retirer" && exported) || (does === "repondre" && says === "compris") ? state : RULES[state + " " + does] || state;
      check(does !== "repondre" || next !== "fermée" || state === "fermée", "an answer closes nothing");
      go([...events, e], next, exported || (does === "exporter" && state === "ouverte"));
    }
  })([], "ouverte", false);
}
{
  const n = N.lay("p", { says: "code", on: on("1", "2"), lines: null, path: [], text: "" });
  n.events[0].at = date(0);
  n.events.push({ ...N.event("maintenir", { on: on("8", "9"), lines: null }), at: date(1) });
  check(!N.toReview(N.view(n), { h: "8", c: "9" }) && N.view(n).state === "ouverte", "said to be still true: no longer to be read again");
  const a = N.view(N.lay("p", { says: "pas compris", on: on("1", "2"), lines: null, path: [], text: "" })), b = { ...N.view(N.lay("p", { says: "compris", on: on("1", "2"), lines: null, path: [], text: "" })), at: "2999" };
  check(N.verdictOf([a, b]).says === "compris" && N.verdictOf([b, a]).says === "compris" && N.verdictOf([a, { ...b, state: "fermée" }]).says === "pas compris" && N.verdictOf([]) === null, "the verdict of a card is the last one that is not closed");
}

// ---- joining -----------------------------------------------------------------------------------------------------
const some = () => {
  const n = N.lay("p", { says: N.SAYS[rnd(5)], on: on("1", "2"), lines: rnd(2) ? { at: 1, text: ["x"] } : null, path: ["main"], text: "t" + rnd(9) });
  for (let i = rnd(6); i > 0; i--) n.events.push({ ...N.event(DOES[rnd(7)], { text: "é\u2028<b>" + rnd(9), kind: N.ANSWERS[rnd(4)], on: on("3", "4"), lines: null, batch: "code" }), at: new Date(Date.now() + rnd(4)).toISOString() });
  return n;
};
const part = (n) => ({ ...n, events: n.events.filter((e, i) => i === 0 || rnd(2)) });
for (let i = 0; i < 2000; i++) {
  const n = some(), a = part(n), b = part(n), c = part(n), ab = N.join(a, b);
  check(same(ab, N.join(b, a)), "a with b, b with a: the same");
  check(same(N.join(ab, c), N.join(a, N.join(b, c))), "three copies, in any order: the same");
  check(same(N.join(ab, b), ab), "twice: the same");
  check([...a.events, ...b.events].every((e) => ab.events.some((x) => x.id === e.id)) && new Set(ab.events.map((e) => e.id)).size === ab.events.length, "every event is there, once");
  check(same(N.view(ab), N.view(N.join(b, a))), "and the state is the same");
}
{
  const uids = ["aaaa000000000000", "aaaa100000000000", "bbbb000000000000", "aaab000000000000"], names = N.names(uids);
  check(names.get(uids[0]) === "A-aaaa0" && names.get(uids[1]) === "A-aaaa1" && names.get(uids[2]) === "A-bbbb" && names.get(uids[3]) === "A-aaab", "a short name tells an annotation from the others (" + [...names.values()] + ")");
  const all = [];
  for (let i = 0; i < 3000; i++) all.push(N.lay("p", { says: "code", on: on("1", "2"), lines: null, path: [], text: "" }, all).uid);
  check([...N.names(all).values()].every((x) => x.length === 6), "3,000 annotations laid one after the other: names of four digits");
}

// ---- a backup ------------------------------------------------------------------------------------------------------
{
  const notes = Array.from({ length: 200 }, some), text = N.backup(notes), again = N.readBackup(text);
  const clean = (n) => N.view(N.join(n, n));
  check(again.wrong === 0 && again.notes.length === 200 && again.notes.every((n, i) => { const v = clean(n), w = clean(notes[i]); w.on = { ...w.on }; v.on = { ...v.on }; for (const x of [v.on, w.on]) x.h = x.c = 0; return same(v, w); }), "written and read again: the same");
  const real = N.lay("p", { says: "code", on: { ...on(base.h, base.c) }, lines: null, path: [], text: "" });
  check(same(N.readBackup(N.backup([real])).notes[0], real), "with its fingerprints");
  for (const bad of ["", "{}", "[]", "null", '{"format":"ariane-notes/1"}', '{"format":"other","notes":[]}']) {
    let said = null;
    try { N.readBackup(bad); } catch (e) { said = e.message; }
    check(said === "Ce fichier n'est pas une sauvegarde d'Ariane.", "not a backup: said (" + bad + ")");
  }
  // Damaged at random: read or refused, never something else than annotations.
  let read = 0;
  for (let i = 0; i < 3000; i++) {
    const x = JSON.parse(N.backup([some(), some()]));
    for (let k = 1 + rnd(3); k > 0; k--) {
      let at = x.notes;
      for (let d = 0; d < 6; d++) { const keys = Object.keys(at), key = keys[rnd(keys.length)]; if (key === undefined) break; if (at[key] && typeof at[key] === "object" && rnd(3)) at = at[key]; else { at[key] = [null, 5, "x", [], {}, { id: 1 }][rnd(6)]; break; } }
    }
    try {
      const r = N.readBackup(JSON.stringify(x));
      read++;
      check(r.notes.every((n) => { const v = N.view(N.join(n, n)); return v && N.SAYS.includes(v.says) && typeof v.on.id === "string" && Array.isArray(v.path) && v.texts.every((t) => typeof t === "string") && (v.lines === null || v.lines.text.every((t) => typeof t === "string")); }), "a damaged backup gives only annotations");
    } catch (e) { check(/sauvegarde/.test(e.message), "a damaged backup: " + e.message); }
  }
  check(read > 2000, "most of them are read all the same (" + read + ")");
}
{
  const marks = { "c:@F@run#": { q: "run", file: "a.cpp", line: 7, note: "why?", present: true, comment: "x", path: ["main", "run"], version: "12ab", at: "2026-12-20" }, bad: null };
  const a = N.fromMarks("p", marks), b = N.fromMarks("p", marks), v = N.view(a[0]);
  check(a.length === 1 && same(a, b) && same(N.join(a[0], b[0]), a[0]) && v.says === "commentaire" && v.texts[0] === "why?" && v.on.id === "c:@F@run#" && v.on.h === null, "the marks of the first pages, taken twice: the same annotations");
  check(N.readBackup(N.backup(a)).notes.length === 1, "and a backup keeps them");
}

console.log(failures ? failures + " failures" : `ok: ${checks} checks, ${lives} lives`);
process.exit(failures ? 1 : 0);

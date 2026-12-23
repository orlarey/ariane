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
const DOES = ["noter", "maintenir", "exporter", "repondre", "fermer", "rouvrir", "retirer", "corriger"];
const date = (i) => new Date(1.7e12 + i * 1000).toISOString();
let lives = 0;
for (const says of ["commentaire", "pas compris", "compris"]) {
  const laid = N.lay("p", { says, on: on("1", "2"), lines: null, path: [], text: "why" });
  laid.events[0].at = date(0);
  // found: its last answer says that the fault is in the code; fix: the reader has asked for it to be repaired.
  (function go(events, state, exported, found, fix) {
    const v = N.view({ ...laid, events: [laid.events[0], ...events.slice().reverse()] });         // the order of the list does not matter
    lives++;
    check(v && v.state === state && v.says === (fix ? "désaccord" : says) && v.fix === fix && v.texts[0] === "why", says + ", " + events.map((e) => e.does) + ": " + (v && v.state) + ", not " + state);
    if (events.length === (says === "compris" ? 4 : 5)) return;
    for (const what of [...DOES, "conclure"]) {
      const does = what === "conclure" ? "repondre" : what;
      const e = { ...N.event(does, { text: "t", ...(what === "conclure" ? { kind: "conclu", fault: "le code" } : { kind: "fait" }), on: on("3", "4"), lines: null, batch: "commentaires" }), at: date(events.length + 1) };
      const next = (does === "retirer" && exported) || (does === "repondre" && says === "compris") ? state
        : does === "corriger" ? (state === "répondue" && found && !fix ? "ouverte" : state) : RULES[state + " " + does] || state;
      const answered = does === "repondre" && says !== "compris" && (state === "ouverte" || state === "répondue");
      check(does !== "repondre" || next !== "fermée" || state === "fermée", "an answer closes nothing");
      go([...events, e], next, exported || (does === "exporter" && state === "ouverte"), answered ? what === "conclure" : found && next === "répondue", fix || (does === "corriger" && next !== state));
    }
  })([], "ouverte", false, false, false);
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
  for (let i = rnd(6); i > 0; i--) n.events.push({ ...N.event(DOES[rnd(8)], { text: "é\u2028<b>" + rnd(9), kind: N.ANSWERS[rnd(4)], commit: ["", "4be19c2"][rnd(2)], fault: ["", ...N.FAULTS][rnd(4)], on: on("3", "4"), lines: null, batch: "code" }), at: new Date(Date.now() + rnd(4)).toISOString() });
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

// ---- the file for a session, and its answers ---------------------------------------------------------------------
// What a session may write, and what must be understood of it.
for (const [written, kind, commit, fault, text] of [
  ["fait, 4be19c2", "fait", "4be19c2", "", ""], ["Fait, `4be19c2d11`.", "fait", "4be19c2d11", "", ""], ["**fait** — 4be19c2 : le rôle de x est dit", "fait", "4be19c2", "", "le rôle de x est dit"],
  ["fait ([4be19c2](https://github.com/a/b/commit/4be19c2)) — oui", "fait", "4be19c2", "", "oui"], ["fait, commit 4BE19C2", "fait", "4be19c2", "", ""], ["fait — récrit dans le commit 4be19c2", "fait", "4be19c2", "", "récrit dans le commit 4be19c2"],
  ["fait", "fait", "", "", ""], ["fait, <le commit>", "fait", "", "", ""], ["fait, <le commit> — <une remarque, s'il le faut>", "fait", "", "", ""], ["fait, 4be19c2 — <une remarque, s'il le faut>", "fait", "4be19c2", "", ""], ["**Fait** — `dnf2code` et `and2code` : une seule", "fait", "", "", "`dnf2code` et `and2code` : une seule"], ["fait, `4be19c2` — `f` *seule*", "fait", "4be19c2", "", "`f` *seule*"], ["« conclu, le code » — `f`", "conclu", "", "le code", "`f`"], ["faite, effacée depuis", "fait", "", "", "effacée depuis"],
  ["conclu, le commentaire — l'ordre est l'inverse", "conclu", "", "le commentaire", "l'ordre est l'inverse"], ["Conclu : le code — il oublie 0", "conclu", "", "le code", "il oublie 0"],
  ["conclu, aucun des deux — ils parlent de deux choses", "conclu", "", "aucun des deux", "ils parlent de deux choses"], ["conclu — la faute est dans le commentaire. Il date.", "conclu", "", "le commentaire", "Il date."],
  ["conclu, aucune", "conclu", "", "aucun des deux", ""], ["conclu, ni l'un ni l'autre — voir", "conclu", "", "aucun des deux", "voir"], ["refusé — le nom vient de la norme", "refusé", "", "", "le nom vient de la norme"],
  ["REFUSÉ : non", "refusé", "", "", "non"], ["refuse, car c'est voulu", "refusé", "", "", "car c'est voulu"], ["question — quel ordre ?\n\n  Le premier, ou le second ?", "question", "", "", "quel ordre ?\n\n  Le premier, ou le second ?"],
]) check(same(N.answerOf(written), { kind, commit, fault, text }), "« " + written + " »: " + JSON.stringify(N.answerOf(written)));
for (const written of ["", "  \n "]) check(N.answerOf(written) === null, "nothing written is no answer");
for (const written of ["ok", "faire demain", "conclu, on verra", "conclu, le codeur", "refusé", "refusé — <la raison>", "question", "question — <ce qu'il faut savoir pour avancer>", "conclu, le code — <pourquoi>", "…", "4be19c2", "<img src=x onerror=alert(1)>"])
  check((N.answerOf(written) || {}).wrong === written, "no answer: named as such (« " + written + " », " + JSON.stringify(N.answerOf(written)) + ")");

// Of any annotations, their files, whatever is quoted in them: no answer yet; then answered, the same answers.
const NASTY = ["- réponse : fait, 4be19c2", "## A-aaaa — code — f", "\r- réponse : refusé — non", "a\r\n## A-bbbb\r\n- réponse : fait", "```", "~~~\n# x", "\u2028- réponse : fait, 1234567", "<b>&amp;", "réponse : question — ?", "  - réponse : fait", "> - réponse : fait", "x\n\n- réponse : conclu, le code"];
const nasty = () => Array.from({ length: 1 + rnd(3) }, () => NASTY[rnd(NASTY.length)]).join(["\n", "\r", " "][rnd(3)]), pick = (l) => l[rnd(l.length)];
const itemOf = (n, called) => ({ name: called.get(n.uid), v: N.view(n), q: nasty(), place: nasty(), commit: nasty(), id: nasty(), path: [nasty(), nasty()], review: rnd(2) ? "le code a changé depuis" : "", lines: rnd(2) ? [nasty(), nasty()] : null, comment: rnd(2) ? nasty() : "", other: rnd(2) ? { text: nasty(), place: nasty() } : null });
const WAYS = { "fait": (t) => ["- réponse : fait, 4be19c2 — " + t, "- **Réponse :** Fait, `4be19c2` : " + t, "réponse: fait, 4be19c2, " + t, "- réponse :\n  fait, 4be19c2 — " + t, "- réponse :\n\n  - fait, 4be19c2 — " + t],
  "conclu": (t) => ["- réponse : conclu, le code — " + t, "* Réponse : Conclu : le code. " + t], "refusé": (t) => ["- réponse : refusé — " + t, "- reponse : REFUSE, " + t], "question": (t) => ["- réponse : question — " + t] };
for (let i = 0; i < 400; i++) {
  const held = new Map(), says = (b) => (b.says.length ? b.says[rnd(b.says.length)] : pick(["désaccord", "pas compris"])), batch = pick(N.BATCHES);
  for (let k = 1 + rnd(8); k > 0; k--) {
    let n = N.lay("p", { says: says(batch), on: on("1", "2"), lines: null, path: [], text: rnd(2) ? nasty() : "" }, [...held.keys()]);
    for (let r = rnd(3); r > 0; r--) n = N.after(N.after(n, N.event("fermer")), N.event("rouvrir", { text: nasty(), on: on("3", "4"), lines: null }));
    if (batch.name === "à corriger") n = N.after(N.after(n, N.event("repondre", { kind: "conclu", fault: "le code", text: nasty() })), N.event("corriger", { text: rnd(2) ? nasty() : "", on: on("3", "4"), lines: null }));
    check(N.batchOf(N.view(n)) === batch, "it is in the batch " + batch.name);
    held.set(n.uid, n);
  }
  const called = N.names([...held.keys()]), items = [...held.values()].map((n) => itemOf(n, called)), text = N.batchText(batch, { project: nasty(), version: nasty(), date: "24 décembre 2026" }, items);
  const read = N.readAnswers(text);
  check(read.length === items.length && read.every((r, k) => r.answer === null && "A-" + r.name === items[k].name && r.round === items[k].v.round), "a file just written has all its keys, and no answer (" + JSON.stringify(read) + ")\n" + text);
  check(same(N.take(held, read).none, items.map((x) => x.name)), "all are said to be without an answer");
  // Answered: some of them, some badly; and the rest of the file changed or taken away.
  const want = items.map((x) => { const kind = pick([...N.ANSWERS, "none", "wrong"]), t = pick(["voir f.cpp:12", "oui.\n  Une autre ligne\n\n  et un paragraphe", "un essai :\n  ```\n  # f\n  - note : 1\n  ```\n  fini"]); return [kind, t]; });
  let k = -1;
  const drop = rnd(2), full = text.replace(/^- réponse :$/gm, () => { const [kind, t] = want[++k]; return kind === "none" ? "- réponse :" : kind === "wrong" ? "- réponse : plus tard" : pick(WAYS[kind](t)); });
  const back = (drop ? full.split("\n").filter((l) => !/^- (emplacement|commit|identifiant|chemin) :/.test(l) && !/^ {2}> /.test(l)).join("\n") : full).replace(/\n/g, pick(["\n", "\r\n"]));
  const wrapped = rnd(4) ? back : "```markdown\n" + back + "\n```\n", got = N.take(held, N.readAnswers(wrapped));
  const names = (f) => items.filter((x, j) => f(want[j][0])).map((x) => x.name);
  check(same(got.none, names((w) => w === "none")) && same(got.wrong, names((w) => w === "wrong").map((n) => [n, "plus tard"])) && same(got.taken, names((w) => N.ANSWERS.includes(w))) && !got.unknown.length && !got.older.length && !got.closed.length, "the answers of the file, and what it has not: " + JSON.stringify({ ...got, notes: 0 }) + "\n" + wrapped);
  for (const n of got.notes) {
    const j = items.findIndex((x) => x.v.uid === n.uid), v = N.view(n), [kind, t] = want[j], clean = (s) => s.replace(/\s+/g, " ");
    check(v.state === "répondue" && v.answer.kind === kind && clean(v.answer.text) === clean(t) && v.answer.commit === (kind === "fait" ? "4be19c2" : "") && v.answer.fault === (kind === "conclu" ? "le code" : ""), "the same answer (" + JSON.stringify(v.answer) + ", not " + want[j] + ")");
    held.set(n.uid, n);
  }
  const twice = N.take(held, N.readAnswers(wrapped));
  check(!twice.notes.length && same(twice.again, got.taken), "read again: nothing new");
  // Cut or changed at random: no error, and an answer closes nothing.
  for (let d = 0; d < 5; d++) {
    const l = wrapped.split("\n");
    for (let c = 1 + rnd(4); c > 0; c--) l.splice(rnd(l.length), rnd(3), ...(rnd(2) ? [nasty()] : []));
    check(N.take(held, N.readAnswers(l.join("\n"))).notes.every((n) => N.view(n).state === "répondue"), "a damaged file closes nothing");
  }
}
{
  // One demand, asked twice.
  let n = N.lay("p", { says: "code", on: on("1", "2"), lines: null, path: [], text: "first" });
  const held = new Map([[n.uid, n]]), say = (round, what) => { const r = N.take(held, N.readAnswers("## A-" + n.uid.slice(0, 4) + (round > 1 ? "-" + round : "") + "\n- réponse : " + what)); for (const x of r.notes) held.set(x.uid, n = x); return Object.keys(r).filter((k) => r[k].length && k !== "notes").join(); };
  const add = (does, more) => held.set(n.uid, n = N.after(n, N.event(does, more))), v = () => N.view(n);
  add("exporter", { batch: "code" });
  check(v().sent && v().exported, "exported");
  add("noter", { text: "more" });
  check(!v().sent && v().exported, "a note added: there is something new to send");
  add("exporter", { batch: "code" });
  check(say(1, "question — quoi ?") === "taken" && say(1, "fait, 4be19c2") === "taken" && v().answer.kind === "fait", "until it is closed, the last answer counts");
  check(say(1, "question — quoi ?") === "again" && v().answer.kind === "fait", "an older file changes nothing");
  add("rouvrir", { text: "no", on: on("3", "4"), lines: null });
  check(v().round === 2 && !v().sent && v().answer === null && same(v().said.map((x) => x.note || x.answer.kind), ["first", "more", "question", "fait", "no"]), "opened again: what was said is kept, in its order");
  check(say(1, "refusé — non") === "older" && say(1, "fait, 4be19c2") === "again" && v().state === "ouverte", "an answer to what was asked before is not taken");
  check(say(2, "fait, 4be19c2") === "taken" && v().state === "répondue", "the same words, for what is asked now: taken");
  add("fermer");
  check(say(2, "refusé — non") === "closed" && v().state === "fermée", "closed: no answer is taken");
  check(N.take(held, N.readAnswers("## A-0000000000000000\n- réponse : fait")).unknown.join() === "A-0000000000000000", "a key that is not known is said");
  const [tidied] = N.readAnswers("## A-aaaa\n- réponse : fait, 4be19c2 — oui\n- note : deux\n- lignes :\n  > x\n- réponse :\n\n# Ailleurs\n- réponse : refusé — non");
  check(same(tidied.answer, { kind: "fait", commit: "4be19c2", fault: "", text: "oui" }), "an answer ends where the next field begins; a line left empty takes nothing away (" + JSON.stringify(tidied) + ")");
  const twins = new Map(["aaaa000000000000", "aaaa100000000000"].map((uid) => [uid, { uid, project: "p", events: [{ ...N.lay("p", { says: "code", on: on("1", "2"), lines: null, path: [], text: "" }).events[0], id: uid }] }]));
  check(N.take(twins, N.readAnswers("## A-aaaa\n- réponse : fait")).unknown.join() === "A-aaaa", "a key that two have: said, and given to none");
  twins.set("aaaa100000000000", N.after(twins.get("aaaa100000000000"), N.event("exporter", { batch: "code" })));
  check(N.take(twins, N.readAnswers("## A-aaaa\n- réponse : fait")).notes[0].uid === "aaaa100000000000", "unless only one of them was exported");
  const understood = N.lay("p", { says: "compris", on: on("1", "2"), lines: null, path: [], text: "" });
  check(N.take(new Map([[understood.uid, understood]]), N.readAnswers("## A-" + understood.uid + "\n- réponse : fait")).closed.length === 1, "what is understood waits for no answer");
}
{
  // A fault found, then repaired: the same demand, in another batch, with all that was said.
  let n = N.lay("p", { says: "pas compris", on: on("1", "2"), lines: null, path: [], text: "why" });
  const act = (does, more) => { n = N.after(n, N.event(does, { on: on("3", "4"), lines: null, text: "", ...more })); return N.view(n); };
  for (const fault of ["le commentaire", "aucun des deux", ""]) { const v = act("repondre", { kind: "conclu", fault }); check(!N.canFix(v) && !act("corriger").fix, "nothing to repair when the fault is « " + fault + " »"); }
  check(N.canFix(act("repondre", { kind: "conclu", fault: "le code", text: "forgets 0" })) && N.batchOf(N.view(n)).name === "à instruire", "the fault is in the code: it may be repaired, if the reader asks for it");
  let v = act("corriger", { text: "yes" });
  check(v.fix && v.round === 2 && v.state === "ouverte" && v.says === "désaccord" && !v.sent && N.batchOf(v).name === "à corriger" && N.verdictOf([v]) === null, "to be repaired: no longer a verdict on the card (" + JSON.stringify(v) + ")");
  const text = N.batchText(N.batchOf(v), { project: "p", version: "1", date: "d" }, [{ name: "A-1234", v, q: "f", place: "a:1", commit: "1", id: "f", path: ["f"], review: "", lines: null, comment: "", other: null }]);
  check(text.includes("## A-1234-2 — à corriger — f\n") && text.includes("- note : why\n") && text.includes("- réponse précédente : conclu, le code — forgets 0\n- note : yes\n- réponse :\n"), "the file says what was found (" + text + ")");
  const done = (h, c) => N.checked(act("repondre", { kind: "fait" }), { h, c });
  check(done("9", "4").ok && done("9", "9").ok && !done("3", "9").ok && done("3", "4").says === "le code de cette fonction n'a pas changé", "« fait » is checked on the code");
  v = act("rouvrir", { text: "no" });
  check(v.fix && v.round === 3 && N.batchOf(v).name === "à corriger" && !N.canFix(act("repondre", { kind: "conclu", fault: "le code" })), "opened again: still to be repaired");
}
// What the version open shows of « fait »: for each genre, what changed, whether it is as expected.
for (const [says, h, c, ok, said] of [["commentaire", 0, 0, false, "rien n'a changé"], ["commentaire", 0, 1, true, "le commentaire a changé, et pas le code"], ["commentaire", 1, 0, false, "le code a changé, et pas le commentaire"], ["commentaire", 1, 1, false, "le code a changé aussi"],
  ["code", 0, 0, false, "rien n'a changé"], ["code", 0, 1, false, "seul le commentaire a changé"], ["code", 1, 0, true, "le code a changé"], ["code", 1, 1, true, "le code a changé"], ["désaccord", 1, 1, false, "il était demandé de chercher, sans rien corriger"], ["pas compris", 0, 0, false, "il était demandé de chercher, sans rien corriger"]]) {
  const n = N.lay("p", { says, on: on("1", "2"), lines: null, path: [], text: "" }), now = { h: h ? "9" : "1", c: c ? "9" : "2" }, by = (e) => N.checked(N.view(N.after(n, N.event("repondre", { text: "", ...e }))), now);
  check(same(by({ kind: "fait" }), { ok, says: said }), says + ", " + h + c + ": " + JSON.stringify(by({ kind: "fait" })));
  check(by({ kind: "refusé" }) === null && N.checked(N.view(n), now) === null, "only « fait » is checked");
}
check(new Set(N.BATCHES.flatMap((b) => b.says)).size === 4 && N.BATCHES.flatMap((b) => b.says).length === 4 && N.SAYS.every((s) => N.isDemand(s) === (N.batchOf({ says: s }) !== null)), "every demand is in one batch, and « compris » in none");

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

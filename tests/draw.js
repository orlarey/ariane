// Judge of the draws (web/draw.js), without a browser, against the specification RELIRE-LE-CODE.md.
//
//   node tests/draw.js            the rules
//   node tests/draw.js do FILE    what the page computes, for tests/draw.py, which computes it too: FILE, a JSON
//                                 object { lines: [text], picks: [[of, n, seed, commit, all]], among, share }
//
//   chance     for many seeds, every function and every pair is drawn as often as any other (χ²); every line too
//   found      what is said of a function, before, during and after a draw: what counts, and for which criterion
//   passing    a function not read never makes an interval narrower
//   life       events in any order, copies joined; the line that another reader pastes; a damaged backup
const fs = require("fs"), path = require("path");
const N = require(path.join(__dirname, "..", "web", "notes.js")), D = require(path.join(__dirname, "..", "web", "draw.js"));

let failures = 0, checks = 0;
const check = (ok, what) => { checks++; if (!ok) { failures++; if (failures < 40) console.log("FAILED", what); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let state = Number(process.env.SEED) || 7;
const rnd = (n) => { state = (Math.imul(state, 1103515245) + 12345) >>> 0; return Math.floor(state / 4294967296 * n); };
const pickOf = (l) => l[rnd(l.length)];
const date = (i) => new Date(1.7e12 + i * 1000).toISOString();

async function chance() {
  // Of 9 functions, 4 drawn; 10,000 seeds. χ² below its 99.9 % point.
  const all = Array.from({ length: 9 }, (_, i) => ({ id: "c:@F@f" + i + "#", lines: i + 1 })), ones = new Map(), pairs = new Map(), firsts = new Map(), more = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const seeds = 10000, chi = (m, want) => [...want].reduce((s, [k, e]) => s + ((m.get(k) || 0) - e) ** 2 / e, 0);
  for (let i = 0; i < seeds; i++) {
    const got = (await D.pick("fonctions", 4, i.toString(16).padStart(16, "0"), "06377aec30", all)).map((x) => x.id).map((id) => Number(id[6]));
    check(got.length === 4 && new Set(got).size === 4, "four functions");
    more(firsts, got[0]);
    for (const a of got) { more(ones, a); for (const b of got) if (a < b) more(pairs, a + "," + b); }
  }
  const names = all.map((_, i) => i), two = names.flatMap((a) => names.filter((b) => a < b).map((b) => a + "," + b));
  // The counts of one draw are not independent: the sum is then (9 - 4) / (9 - 1) of a χ² for the functions; less than one for the pairs.
  const [c1, c2, c3] = [chi(ones, names.map((a) => [a, seeds * 4 / 9])) / (5 / 8), chi(pairs, two.map((k) => [k, seeds * 12 / 72])), chi(firsts, names.map((a) => [a, seeds / 9]))];
  check(c1 * 8 / 9 < 26.1 * 1.13, "every function as often (" + c1 + ")");
  check(c2 < 66.6, "every pair as often (" + c2 + ")");
  check(c3 < 26.1, "every function first as often (" + c3 + ")");
  // Of 45 lines, 6,000 drawn with one seed after another: a function as often as it has lines.
  const lines = new Map();
  for (let i = 0; i < 1500; i++) for (const x of await D.pick("lignes", 4, i.toString(16).padStart(16, "0"), "06377aec30", all)) lines.set(x.id, (lines.get(x.id) || 0) + x.times);
  const c4 = chi(lines, all.map((f) => [f.id, 6000 * f.lines / 45]));
  check(c4 < 26.1, "every line as often (" + c4 + ")");
  // The order in which the functions are given does not matter; another seed, another commit, another draw.
  const big = Array.from({ length: 400 }, (_, i) => ({ id: "f" + i, lines: 1 + i % 7 }));
  for (const of of D.OF) {
    const one = await D.pick(of, 30, "00000000000000aa", "v1", big), mixed = big.slice().sort((a, b) => (a.id.at(-1) < b.id.at(-1) ? -1 : 1));
    check(same(one, await D.pick(of, 30, "00000000000000aa", "v1", mixed)) && await D.condensate(of, big) === await D.condensate(of, mixed), of + ": the same whatever the order");
    check(!same(one, await D.pick(of, 30, "00000000000000ab", "v1", big)) && !same(one, await D.pick(of, 30, "00000000000000aa", "v2", big)), of + ": another seed, another commit");
    check(one.reduce((s, x) => s + x.times, 0) === 30, of + ": thirty");
    if (of === "fonctions") check(same(one.slice(0, 10), await D.pick(of, 10, "00000000000000aa", "v1", big)), "the first ten of thirty are the ten");
  }
  check(await D.condensate("lignes", big) !== await D.condensate("lignes", big.map((f, i) => (i ? f : { ...f, lines: 99 }))) && await D.condensate("fonctions", big) !== await D.condensate("fonctions", big.slice(1)), "another population: another condensate");
}

// ---- what counts ----------------------------------------------------------------------------------------------------
const TEXT = { id: "f", q: "f", file: "a.cpp", line: 1, h: "00000000000001", c: "00000000000002", lines: 3, times: 1 };
const OTHER = { h: "00000000000009", c: "00000000000002" }, SPOKEN = { h: "00000000000001", c: "00000000000009" };
// The draw is made at 10 and closed at 20, or not. what: [[when, does, more]] for each annotation, the first one laying it.
function result(notes, { closed = 20, events = [] } = {}) {
  const at = (i, e) => ({ ...e, at: date(i) }), anchor = (on = {}) => ({ id: "f", q: "f", file: "a.cpp", line: 1, commit: "v1", h: TEXT.h, c: TEXT.c, ...on });
  const first = at(10, { id: "d000000000000000", does: "tirer", of: "fonctions", n: 1, seed: "0".repeat(16), commit: "v1", from: ["main"], page: "", size: 10, lines: 30, digest: "0".repeat(16), replayed: false, other: false, drawn: [TEXT] });
  const draw = { uid: first.id, project: "p", events: [first, ...events.map(([i, does, more], k) => at(i, { id: "e" + String(k).padStart(15, "0"), does, ...more })), ...(closed ? [at(closed, { id: "f000000000000000", does: "clore" })] : [])] };
  const laid = notes.map(([[when, says, on], ...rest], k) => {
    const uid = "a" + String(k).padStart(15, "0");
    return { uid, project: "p", events: [at(when, { id: uid, does: "poser", says, on: anchor(on), lines: null, path: [], text: "" }),
      ...rest.map(([i, does, more = {}], j) => at(i, { id: "b" + String(k * 100 + j).padStart(15, "0"), does, text: "", lines: null, ...more, ...(["maintenir", "rouvrir", "corriger"].includes(does) ? { on: anchor(more.on) } : {}) }))] };
  });
  const [r] = D.found(D.view(draw), laid), m = r.marks, say = (x) => (x === null ? "?" : String(x));
  return r.state + " " + (r.says || "-") + " " + [m.commentaire, m.code, m.conforme, m["défaut"]].map(say).join("");
}
const C = "commentaire", O = "compris", P = "pas compris", X = "désaccord", concl = (fault) => ({ kind: "conclu", fault });
for (const [what, notes, want, more] of [
  ["nothing said", [], "passée - ????"], ["nothing said, not closed", [], "à lire - ????", { closed: 0 }], ["passed", [], "passée - ????", { closed: 0, events: [[12, "passer", { fn: "f" }]] }],
  ["understood", [[[12, O]]], "lue compris 0000"], ["passed, then read", [[[13, O]]], "lue compris 0000", { closed: 0, events: [[12, "passer", { fn: "f" }]] }],
  ["understood before", [[[5, O]]], "passée - ????"], ["understood after", [[[25, O]]], "passée - ????"], ["understood, of another text", [[[12, O, OTHER]]], "passée - ????"], ["understood, the comment being another", [[[12, O, SPOKEN]]], "lue compris 0000"],
  ["not understood", [[[12, P]]], "lue pas compris 00??"], ["not understood, then understood", [[[12, P], [13, "fermer"]], [[13, O]]], "lue compris 0000"], ["understood, then not", [[[12, O], [13, "fermer"]], [[13, P]]], "lue pas compris 00??"],
  ["understood after the end", [[[12, P], [25, "fermer"]], [[25, O]]], "lue pas compris 00??"], ["two verdicts left open, by two tabs", [[[13, P]], [[12, O]]], "lue pas compris 00??"], ["withdrawn", [[[12, O], [13, "retirer"]]], "passée - ????"],
  ["a comment", [[[11, C]], [[12, O]]], "lue compris 1000"], ["a comment after the verdict", [[[12, O]], [[13, C]]], "lue compris 1000"], ["a comment, no verdict", [[[11, C]]], "passée - 1???"], ["some code", [[[11, "code"]], [[12, O]]], "lue compris 0100"],
  ["a comment from before", [[[5, C]], [[12, O]]], "lue compris 1000"], ["from before, of another text", [[[5, C, SPOKEN]], [[12, O]]], "lue compris 0000"], ["from before, of another text, said to be still true", [[[5, C, SPOKEN], [11, "maintenir"]], [[12, O]]], "lue compris 1000"],
  ["from before, still true but after the end", [[[5, C, SPOKEN], [21, "maintenir"]], [[12, O]]], "lue compris 0000"], ["from before, closed before", [[[5, C], [8, "fermer"]], [[12, O]]], "lue compris 0000"], ["from before, answered and closed before", [[[5, C], [6, "repondre", { kind: "fait" }], [8, "fermer"]], [[12, O]]], "lue compris 0000"], ["from before, answered and closed since", [[[5, C], [6, "repondre", { kind: "fait" }], [13, "fermer"]], [[12, O]]], "lue compris 1000"], ["from before, closed while reading", [[[5, C], [12, "fermer"]], [[12, O]]], "lue compris 0000"],
  ["laid and closed: taken back", [[[11, C], [12, "fermer"]], [[12, O]]], "lue compris 0000"], ["laid, answered and closed: it was there", [[[11, C], [12, "repondre", { kind: "fait" }], [13, "fermer"]], [[12, O]]], "lue compris 1000"],
  ["closed after the end", [[[11, C], [22, "fermer"]], [[12, O]]], "lue compris 1000"], ["laid after the end", [[[12, O]], [[21, C]]], "lue compris 0000"], ["withdrawn after the end", [[[11, C], [22, "retirer"]], [[12, O]]], "lue compris 1000"],
  ["a doubt", [[[11, X]], [[12, O]]], "lue compris 001?"], ["a doubt, no verdict", [[[11, X]]], "passée - ??1?"], ["a doubt taken back", [[[11, X], [12, "fermer"]], [[12, O]]], "lue compris 0000"],
  ["a doubt answered", [[[11, X], [25, "repondre", concl("le code")]], [[12, O]]], "lue compris 001?"], ["the code, accepted", [[[11, X], [25, "repondre", concl("le code")], [26, "fermer"]], [[12, O]]], "lue compris 0011"], ["the code, to be repaired", [[[11, X], [25, "repondre", concl("le code")], [26, "corriger"]], [[12, O]]], "lue compris 0011"],
  ["repaired in another version", [[[11, X], [25, "repondre", concl("le code")], [26, "corriger", { on: OTHER }], [27, "repondre", { kind: "fait" }], [28, "fermer"]], [[12, O]]], "lue compris 0011"],
  ["not to be found again", [[[11, X], [25, "repondre", concl("le code")], [26, "corriger"], [27, "repondre", { kind: "refusé" }], [28, "fermer"]], [[12, O]]], "lue compris 0010"], ["not to be found again, not read yet", [[[11, X], [25, "repondre", concl("le code")], [26, "corriger"], [27, "repondre", { kind: "refusé" }]], [[12, O]]], "lue compris 001?"],
  ["the comment, accepted", [[[11, X], [25, "repondre", concl("le commentaire")], [26, "fermer"]], [[12, O]]], "lue compris 0010"], ["neither, accepted", [[[11, X], [25, "repondre", concl("aucun des deux")], [26, "fermer"]], [[12, O]]], "lue compris 0010"],
  ["the code, refused by the reader", [[[11, X], [25, "repondre", concl("le code")], [26, "rouvrir"]], [[12, O]]], "lue compris 001?"], ["closed without a conclusion", [[[11, X], [25, "fermer"]], [[12, O]]], "lue compris 001?"], ["closed on a question", [[[11, X], [25, "repondre", { kind: "question" }], [26, "fermer"]], [[12, O]]], "lue compris 001?"],
  ["two doubts, one a fault", [[[11, X], [25, "repondre", concl("le code")], [26, "fermer"]], [[11, X]], [[12, O]]], "lue compris 0011"], ["two doubts, one settled", [[[11, X], [25, "repondre", concl("aucun des deux")], [26, "fermer"]], [[11, X]], [[12, O]]], "lue compris 001?"],
  ["not understood: a fault", [[[12, P], [25, "repondre", concl("le code")], [26, "fermer"]]], "lue pas compris 00?1"], ["not understood: no fault", [[[12, P], [25, "repondre", concl("aucun des deux")], [26, "fermer"]]], "lue pas compris 00?0"], ["not understood: to be repaired, at once", [[[12, P], [13, "repondre", concl("le code")], [14, "corriger"]]], "lue pas compris 0011"],
  ["a doubt from before", [[[5, X]], [[12, O]]], "lue compris 001?"], ["another function", [[[12, O, { id: "g" }]]], "passée - ????"], ["a mark of the first pages", [[[5, C, { h: null, c: null }]], [[12, O]]], "lue compris 0000"],
]) check(result(notes, more) === want, what + ": " + result(notes, more) + ", not " + want);

// ---- bounds -----------------------------------------------------------------------------------------------------------
for (const [of, bounds, sizes] of [["fonctions", (n, x, u, M) => D.among(M, n, x, u), [12, 60, 900]], ["lignes", (n, x, u) => D.share(n, x, u), [0]]]) for (const M of sizes) for (const n of [1, 7, 12]) for (let x = 0; x <= n; x++) for (let u = 0; u + x < n; u++) {
  const a = bounds(n, x, u, M), b = bounds(n, x, u + 1, M), c = x ? bounds(n, x - 1, u + 1, M) : a;
  check(a[0] <= a[1] && b[0] <= a[0] && b[1] >= a[1] && c[0] <= a[0] && c[1] >= a[1], of + ": a function passed instead of read, wherever it would have been, never makes the interval narrower (" + [M, n, x, u, a, b, c].join(" ") + ")");
}
check(same(D.among(10, 10, 3, 0), [3, 3]) && same(D.among(10, 10, 3, 2), [3, 5]) && same(D.share(5, 0, 5), [0, 1]), "all read: it is known");
for (const [a, b, want] of [[0, 0, "de 0 à 0 %"], [1, 1, "de 100 à 100 %"], [0.0085, 0.4201, "de 0,8 à 43 %"], [0.00089, 0.0999, "de 0,08 à 10 %"], [0.14, 0.6, "de 14 à 60 %"], [0.0000123, 0.0359, "de 0,001 à 3,6 %"], [0.29, 0.57, "de 29 à 57 %"]]) check(D.percents(a, b) === want, "« " + want + " » (" + D.percents(a, b) + ")");

// ---- the life of a draw -------------------------------------------------------------------------------------------------
const drawn = (n) => Array.from({ length: n }, (_, i) => ({ ...TEXT, id: "f" + i, q: "f" + i }));
const lay = (more = {}) => { const e = { ...N.event("tirer", { of: "fonctions", n: 5, seed: D.seed(), commit: "06377aec30", from: ["main"], page: "?repo=a/b&ref=06377aec30", size: 50, lines: 400, digest: "0123456789abcdef", replayed: false, other: false, drawn: drawn(5), ...more }) }; return { uid: e.id, project: "github:a/b", events: [e] }; };
{
  let d = lay();
  const add = (does, more) => { d = N.after(d, N.event(does, more)); return D.view(d); };
  add("temps", { fn: "f0", ms: 1000 });
  check(add("temps", { fn: "f0", ms: 500 }).times.get("f0").ms === 1500, "the time is added");
  check(same(add("compter", { fn: "f0", ms: 60000 }).times.get("f0"), { ms: 60000, said: true }) && add("temps", { fn: "f0", ms: 5 }).times.get("f0").ms === 60000, "unless the reader has said it");
  const twice = [N.event("compter", { fn: "f0", ms: 1 }), N.event("compter", { fn: "f0", ms: 2 })];
  twice[0].at = date(4e9); twice[1].at = date(4e9 + 1);
  check(D.view({ ...d, events: [...d.events, twice[1], twice[0]] }).times.get("f0").ms === 2, "said twice: the last one");
  add("passer", { fn: "f1" });
  const v = add("clore");
  check(v.closed && !add("passer", { fn: "f2" }).passed.has("f2") && !add("temps", { fn: "f3", ms: 9 }).times.has("f3") && add("compter", { fn: "f3", ms: 9 }).times.get("f3").said && add("clore").closed === v.closed, "closed: only a time may still be corrected");
  for (let i = 0; i < 500; i++) {
    const events = d.events.slice(1), part = () => ({ ...d, events: [d.events[0], ...events.filter(() => rnd(2))] }), a = part(), b = part();
    const flat = (x) => { const w = D.view(x); return JSON.stringify([w.closed, [...w.passed].sort(), [...w.times].sort()]); };
    check(flat(N.join(a, b)) === flat(N.join(b, a)) && flat(N.join(a, a)) === flat(a) && flat(N.join(N.join(a, b), d)) === flat(d), "copies joined, in any order");
  }
  const views = [lay(), lay(), lay({ commit: "v2" }), lay()].map((x, i) => { x.events[0].at = date(i); return D.view(x); });
  check(same(views.map((x) => D.nth(x, views)), [1, 2, 1, 3]), "the third draw on this commit");
  // The line.
  for (let i = 0; i < 300; i++) {
    const x = { ...D.view(lay({ of: pickOf(D.OF), n: 1 + rnd(D.MOST), size: 1 + rnd(1e5), commit: pickOf(["06377aec30", "", "a b=c\n%", "é"]), page: pickOf(["", "?repo=a/b&ref=v&def=A=1"]) })), project: pickOf(["github:a/b", "disque:mon projet"]) }, got = D.readLine("voir :\n" + D.lineOf(x).replace(/ /g, () => pickOf([" ", " ", "\n  ", "\r\n"])) + pickOf(["", "\n", " \n```"]));
    check(got && ["of", "n", "seed", "commit", "size", "digest", "page", "project"].every((k) => got[k] === x[k]), "the line says it all (" + D.lineOf(x) + ", " + JSON.stringify(got) + ")");
  }
  const line = D.lineOf(D.view(lay()));
  for (const bad of ["", "ariane-tirage/1", line.replace("n=5", "n=0"), line.replace("n=5", "n=99999"), line.replace("de=fonctions", "de=gens"), line.replace(/graine=\w+/, "graine=1"), line.replace("condensat=", "autre="), line.replace("commit=", "commit=%E9%")]) check(D.readLine(bad) === null, "not a draw: " + bad);
  check(D.readLine(line.replace(/page=\S*/, "page=javascript%3Aalert(1)")).page === "", "an address is one of this application, or none");
  // A backup.
  const all = Array.from({ length: 40 }, () => N.after(N.after(lay(), N.event("passer", { fn: "f1" })), N.event("temps", { fn: "f2", ms: 12 })));
  const again = N.readBackup(N.backup([], all));
  check(same(D.clean(again.draws), { draws: all, wrong: 0 }), "written and read again: the same");
  const evil = D.clean([lay({ page: "javascript:alert(1)" })]).draws[0], twenty = D.clean([lay({ n: 6, of: "lignes" })]);
  check(D.view(evil).page === "" && twenty.draws.length === 0 && twenty.wrong === 1, "an address that is not one of this application is not kept; nor a draw that does not hold together");
  let kept = 0;
  for (let i = 0; i < 3000; i++) {
    const x = JSON.parse(N.backup([], [N.after(lay(), N.event("passer", { fn: "f1" }))]));
    for (let k = 1 + rnd(3); k > 0; k--) {
      let o = x.draws[0];
      while (true) { const keys = Object.keys(o), key = keys[rnd(keys.length)]; if (o[key] && typeof o[key] === "object" && rnd(4)) { o = o[key]; continue; } if (key !== undefined) { if (rnd(3)) o[key] = pickOf([null, -1, "<b>", [], {}, 1e99, "0".repeat(16), "tirer", 3]); else delete o[key]; } break; }
    }
    const { draws } = D.clean(x.draws);
    for (const d of draws) { const v = D.view(d); kept++; check(v && D.balance(v, D.found(v, []), 1).rows.length === 4 && D.balanceText(v, D.found(v, []), 1), "what is read of a damaged draw is one"); }
  }
  check(kept > 200 && same(D.clean("x"), { draws: [], wrong: 0 }), "some are (" + kept + ")");
}
{
  // The time: nothing while it is stopped, nor beyond two minutes without a gesture.
  const w = D.stopwatch(), at = (does, t) => w[does](t);
  at("gesture", 500); at("run", 1000);
  check(at("take", 1400) === 400 && at("take", 1500) === 100, "it runs, and what was taken is not taken again");
  at("gesture", 2000); at("stop", 3000); at("gesture", 5000); at("run", 9000);
  check(at("take", 9100) === 1600, "stopped, nothing is counted");
  at("gesture", 10000);
  check(at("take", 10000 + 119000) === 900 + 119000 && at("take", 10000 + 121000) === 1000 && at("take", 10000 + 500000) === 0, "two minutes after the last gesture, no more");
  at("gesture", 600000);
  check(at("take", 600010) === 10, "until the next one");
}
{
  // What is drawn twice counts twice.
  const x = lay({ of: "lignes", n: 5, drawn: [{ ...TEXT, id: "f0", times: 4 }, { ...TEXT, id: "f1", times: 1 }] }), v = D.view(x), says = (id, kind) => N.lay("p", { says: kind, on: { ...TEXT, id, commit: "" }, lines: null, path: [], text: "" });
  const list = D.found(v, [says("f0", C), says("f0", O)]), [t] = D.tally(v, list);
  check(t.x === 4 && t.u === 1 && t.n === 5 && t.least === D.share(5, 4, 1)[0] && t.most === 1, "a function of four lines drawn is counted four times");
  const shut = D.view(N.after(x, N.event("passer", { fn: "f0" })));
  check(D.balance(shut, D.found(shut, []), 1).head[3].startsWith("0 lue, 1 passée, 1 à lire ;") && D.balance(shut, D.found(shut, []), 1).head[2].startsWith("5 lignes sur 400 lignes de code, dans 2 fonctions sur 50, graine "), "what is passed is said (" + D.balance(shut, D.found(shut, []), 1).head + ")");
}
{
  // The balance, as it is written.
  const x = lay({ n: 3, size: 4494, drawn: drawn(3).map((f, i) => ({ ...f, q: i ? f.q : "a|b<c>" })) }), at = (i) => date(i), v = D.view({ ...x, events: [{ ...x.events[0], at: at(10) }] });
  const note = (id, says, i) => { const n = N.lay("p", { says, on: { id, q: id, file: "", line: 1, commit: "", h: TEXT.h, c: TEXT.c }, lines: null, path: [], text: "" }); n.events[0].at = at(i); return n; };
  const list = D.found(v, [note("f0", C, 11), note("f0", O, 12), note("f1", O, 13)]), text = D.balanceText(v, list, 2);
  for (const want of ["# Tirage du 14 novembre 2023, le deuxième sur ce commit\n", "a/b 06377aec30, depuis main  \n", "3 fonctions sur 4 494, graine " + v.seed, "2 lues, 0 passée, 1 à lire ; 6 lignes de code", "commentaire pas clair   1 sur 3, 1 inconnue ", "défaut confirmé         0 sur 3, 1 inconnue ", "| 1 | a\\|b\\<c> | 3 | compris | commentaire | 0 min |", "| 3 | f2 | 3 | à lire | — | 0 min |", D.lineOf(v)]) check(text.includes(want), "the balance holds « " + want + " »\n" + text);
}

(async () => {
  if (process.argv[2] === "do") {
    const x = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), picks = [];
    for (const [of, n, seed, commit, all] of x.picks) picks.push([await D.pick(of, n, seed, commit, all), await D.condensate(of, all)]);
    fs.writeFileSync(1, JSON.stringify({ lines: x.lines.map((l) => N.codeLines(l)), picks, among: x.among.map((a) => D.among(...a)), share: x.share.map((a) => D.share(...a)) }));
    process.exit(0);
  }
  await chance();
  console.log(failures ? failures + " failures" : "ok: " + checks + " checks");
  process.exit(failures ? 1 : 0);
})();

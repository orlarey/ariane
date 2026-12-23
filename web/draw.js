// Reading at random: functions of a project drawn, read one after the other, and what can be said of all the others.
// Nothing here draws anything on the page: table.js does. See specification/RELIRE-LE-CODE.md, « Le tirage au sort ».
//
// A draw is kept as an annotation is (see notes.js): the list of its events, from which its state is computed (view),
// so that two copies are joined without losing anything. What was found is not in it: it is read in the annotations.
//
//   draw    { uid, project, events: [event] }        uid: the identifier of the event « tirer »
//   event   { id, at, does, ... }
//     tirer       of (see OF), n, seed, commit, from (the entries), page (the address of this version, or ""),
//                 size, lines, digest (of the population), replayed, other (replayed on another population), drawn
//     passer      fn             the function will not be read
//     temps       fn, ms         time spent on it, added to what there was
//     compter     fn, ms         the time spent on it, as the reader says it
//     clore
//   drawn   [{ id, q, file, line, h, c, lines, times }]    what is to be read, in its order: an anchor (see notes.js),
//                 how many lines of code it has, how many times it was drawn (always 1 when functions are drawn)
//
// A script like the others for the page, a module for the judges that run without a browser.
"use strict";
(function () {
  const alone = typeof module === "object" && module.exports, Notes = alone ? require("./notes.js") : window.ArianeNotes;

  // ---- drawing ---------------------------------------------------------------------------------------------------

  const OF = ["fonctions", "lignes"], MOST = 5000;
  // SHA-256 of a text in UTF-8, in hexadecimal.
  const sha = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const seed = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  // What tells a population from another: 16 digits of the condensate of its identifiers in their order, one a line; with
  // its lines of code after a tabulation when lines are drawn. all: [{ id, lines }].
  const condensate = async (of, all) => (await sha(all.slice().sort(byId).map((f) => (of === "lignes" ? f.id + "\t" + f.lines : f.id)).join("\n"))).slice(0, 16);

  // [{ id, times }]: what is drawn, in the order in which it is to be read. Functions: those whose condensate of
  // seed, commit, identifier is the least. Lines: the j-th, from 1, is the one whose number is the first 64 bits of the
  // condensate of seed, commit, j, modulo the number of lines, the functions being in the order of their identifiers.
  async function pick(of, n, seed, commit, all) {
    if (of === "fonctions") {
      const ranks = await Promise.all(all.map(async (f) => [await sha(seed + commit + f.id), f.id]));
      return ranks.sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([, id]) => ({ id, times: 1 }));
    }
    const sorted = all.slice().sort(byId), ends = [], out = new Map();
    let total = 0;
    for (const f of sorted) ends.push((total += f.lines));
    for (let j = 1; j <= n; j++) {
      const line = Number(BigInt("0x" + (await sha(seed + commit + j)).slice(0, 16)) % BigInt(total));
      let lo = 0, hi = ends.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (ends[mid] > line) hi = mid; else lo = mid + 1; }
      out.set(sorted[lo].id, (out.get(sorted[lo].id) || 0) + 1);
    }
    return [...out].map(([id, times]) => ({ id, times }));
  }

  // The line that another reader can paste to read the same functions; and what such a line says, even cut into several
  // by a message, or null.
  const FIELDS = { projet: "project", commit: "commit", de: "of", n: "n", graine: "seed", population: "size", condensat: "digest", page: "page" };
  const lineOf = (d) => "ariane-tirage/1" + Object.entries(FIELDS).map(([k, f]) => " " + k + "=" + encodeURIComponent(d[f])).join("");
  function readLine(text) {
    const m = /ariane-tirage\/1((?:\s+[a-z]+=\S*)+)/.exec(text), out = {};
    if (!m) return null;
    for (const part of m[1].trim().split(/\s+/)) {
      const [k, v] = [part.slice(0, part.indexOf("=")), part.slice(part.indexOf("=") + 1)];
      try { if (Object.hasOwn(FIELDS, k)) out[FIELDS[k]] = decodeURIComponent(v); } catch (e) { return null; }
    }
    const whole = (t) => (/^[1-9]\d{0,8}$/.test(t) ? Number(t) : 0);
    out.n = whole(out.n);
    out.size = whole(out.size);
    out.page = /^\?repo=/.test(out.page || "") ? out.page : "";
    return OF.includes(out.of) && out.n && out.n <= MOST && out.size && /^[0-9a-f]{16}$/.test(out.seed) && /^[0-9a-f]{16}$/.test(out.digest) && out.commit !== undefined && out.project ? out : null;
  }

  // ---- the state of a draw --------------------------------------------------------------------------------------

  const byDate = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // What a draw is now: what its first event says, and passed: the functions that will not be read; times: Map of
  // identifier to { ms, said: whether it is the reader who says it }; closed: when, or null.
  function view(draw) {
    const laid = draw.events.find((e) => e.id === draw.uid);
    if (!laid) return null;
    const { id, does, ...first } = laid, v = { ...first, uid: draw.uid, project: draw.project, last: laid.at, passed: new Set(), times: new Map(), closed: null };
    for (const e of draw.events.filter((x) => x !== laid).sort(byDate)) {
      if (e.does === "clore") v.closed ||= e.at;
      else if (e.does === "compter") v.times.set(e.fn, { ms: e.ms, said: true });
      else if (v.closed) continue;
      else if (e.does === "passer") v.passed.add(e.fn);
      else if (e.does === "temps") { const t = v.times.get(e.fn); if (!t || !t.said) v.times.set(e.fn, { ms: (t ? t.ms : 0) + e.ms, said: false }); }
      if (e.at > v.last) v.last = e.at;
    }
    return v;
  }
  // Which draw it is on its commit, from 1. views: those of the project.
  const nth = (v, views) => views.filter((x) => x.commit === v.commit && (x.at < v.at || (x.at === v.at && x.uid <= v.uid))).length;

  // ---- what was found -----------------------------------------------------------------------------------------------

  const CRITERIA = [["commentaire", "commentaire pas clair"], ["code", "code pas clair"], ["conforme", "code non conforme"], ["défaut", "défaut confirmé"]];
  const cut = (note, at) => ({ ...note, events: note.events.filter((e) => e.at <= at) });
  // Whether an anchor is the very text that was drawn, for what an annotation of this kind looks at.
  const fits = (says, on, f) => on.h !== null && on.h === f.h && (says === "code" || says === "compris" || on.c === f.c);
  // What was said and then taken back: withdrawn, or closed though nobody had answered.
  const dropped = (v) => v.state === "retirée" || (v.state === "fermée" && !v.said.some((x) => x.answer));

  // Whether a doubt has led to a fault: 1, 0, or null as long as it is not known. A session concludes, the reader accepts:
  // by closing, or by asking for it to be repaired.
  function settled(v) {
    const a = v.answer, closed = v.state === "fermée";
    if (v.fix) return a && a.kind === "refusé" ? (closed ? 0 : null) : 1;
    return closed && a && a.kind === "conclu" ? (a.fault === "le code" ? 1 : 0) : null;
  }

  // Of every function drawn: { f, state: "lue" | "passée" | "à lire", says: its verdict, or null, older: whether it had one
  // before, ms, said, marks: { criterion: 1 at fault, 0 not, null not known } }. v: see view; notes: the annotations of
  // the project. What counts is what was said of this very text until the draw was closed: the verdicts given since
  // it was drawn, the remarks laid since or still open then. Only a fault is confirmed afterwards.
  function found(v, notes) {
    const until = v.closed || "9999", by = new Map(v.drawn.map((f) => [f.id, []]));
    for (const n of notes) for (const id of new Set(n.events.filter((e) => e.on).map((e) => e.on.id))) if (by.has(id)) by.get(id).push(n);
    return v.drawn.map((f) => {
      const verdicts = [], remarks = { commentaire: 0, code: 0, "désaccord": 0 }, doubts = [];
      let older = false;
      for (const n of by.get(f.id)) {
        const laid = n.events.find((e) => e.id === n.uid), then = laid && laid.at <= until ? Notes.view(cut(n, until)) : null;
        if (!then || dropped(then)) continue;
        const anchors = n.events.filter((e) => e.on && e.on.id === f.id && e.at <= until).map((e) => e.on);
        if (!anchors.some((on) => fits(laid.says, on, f))) continue;
        const before = laid.at < v.at;
        if (before) { const was = Notes.view(cut(n, v.at)); if (was.state === "fermée" || was.state === "retirée") continue; }
        if (Notes.isVerdict(laid.says)) { if (before) older = true; else verdicts.push(n); }
        if (then.says in remarks) remarks[then.says]++;
        if (then.says === "désaccord") doubts.push(n);
      }
      const given = verdicts.map((n) => [n, n.events.find((e) => e.id === n.uid)]).sort((a, b) => byDate(b[1], a[1]))[0], says = given ? given[1].says : null;
      if (says === "pas compris" && !doubts.includes(given[0])) doubts.push(given[0]);
      const ends = doubts.map((n) => settled(Notes.view(n))), otherwise = says ? 0 : null, time = v.times.get(f.id) || { ms: 0, said: false };
      return { f, says, older, ...time, state: says ? "lue" : v.passed.has(f.id) || v.closed ? "passée" : "à lire", marks: {
        commentaire: remarks.commentaire ? 1 : otherwise, code: remarks.code ? 1 : otherwise,
        conforme: remarks["désaccord"] ? 1 : says === "compris" ? 0 : null,
        "défaut": ends.includes(1) ? 1 : ends.includes(null) ? null : otherwise } };
    });
  }

  // ---- what can be said of the others ---------------------------------------------------------------------------

  // The logarithms of the factorials, as many as were needed.
  const logs = [0];
  const lf = (n) => { while (logs.length <= n) logs.push(logs.at(-1) + Math.log(logs.length)); return logs[n]; };
  const choose = (n, k) => (k < 0 || k > n ? -Infinity : lf(n) - lf(k) - lf(n - k));
  const RISK = 0.025;            // on each side
  const sum = (from, to, term) => { let s = 0; for (let k = from; k <= to; k++) s += term(k); return s; };
  // The least whole number between lo and hi for which it holds, when it holds from there on; hi if for none.
  const least = (lo, hi, holds) => { while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (holds(mid)) hi = mid; else lo = mid + 1; } return lo; };

  // n functions drawn out of size, x of them at fault, u not known: the least and the greatest number of functions at fault
  // in the whole population that such a draw does not make unlikely, exactly (hypergeometric law, 95 %). What is not
  // known is good for the least one, at fault for the greatest one.
  function among(size, n, x, u) {
    lf(size);
    const all = choose(size, n), p = (K, k) => Math.exp(choose(K, k) + choose(size - K, n - k) - all);
    return [x === 0 ? 0 : least(x, size, (K) => sum(x, n, (k) => p(K, k)) > RISK),
            x + u >= n ? size : size - least(0, size, (good) => sum(0, x + u, (k) => p(size - good, k)) > RISK)];
  }
  // The same for lines, drawn one by one from all of them: the least and the greatest share (binomial law).
  function share(n, x, u) {
    const p = (q, k) => Math.exp(choose(n, k) + (k ? k * Math.log(q) : 0) + (n - k ? (n - k) * Math.log1p(-q) : 0));
    const edge = (holds) => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (holds(mid)) hi = mid; else lo = mid; } return [lo, hi]; };
    return [x === 0 ? 0 : edge((q) => sum(x, n, (k) => p(q, k)) > RISK)[0], x + u >= n ? 1 : edge((q) => sum(0, x + u, (k) => p(q, k)) <= RISK)[1]];
  }

  // Of a draw: [{ name, title, x, u, n, least, most }], the two bounds as shares of the population.
  function tally(v, list) {
    return CRITERIA.map(([name, title]) => {
      const total = (what) => list.reduce((s, r) => s + (r.marks[name] === what ? r.f.times : 0), 0), x = total(1), u = total(null);
      const [least, most] = v.of === "lignes" ? share(v.n, x, u) : among(v.size, v.n, x, u).map((K) => K / v.size);
      return { name, title, x, u, n: v.n, least, most };
    });
  }
  // Two shares in percents, rounded outwards: « de 0,8 à 43 % ». Never to 0 what is not.
  function percents(least, most) {
    const round = (q, way) => {
      const p = q * 100, digits = p >= 10 ? 0 : p >= 0.1 || p === 0 ? 1 : Math.ceil(-Math.log10(p));
      return String(+(way(+(p * 10 ** digits).toFixed(6)) / 10 ** digits).toFixed(digits)).replace(".", ",");
    };
    return "de " + round(least, Math.floor) + " à " + round(most, Math.ceil) + " %";
  }

  const count = (n) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
  const many = (n, one, more = one + "s") => count(n) + " " + (n > 1 ? more : one);
  const spent = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") : m >= 1 ? m + " min" : ms ? "moins d'une minute" : "0 min"; };
  const RANKS = ["premier", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième"];
  const dayOf = (at) => new Date(at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  // The balance of a draw, line by line, as it is shown and given: { head: [line], rows: [[title, counts, bounds]], notes }.
  function balance(v, list, rank) {
    const read = list.filter((r) => r.state === "lue"), passed = list.filter((r) => r.state === "passée").length, left = list.filter((r) => r.state === "à lire").length;
    const ms = list.reduce((s, r) => s + r.ms, 0), said = list.filter((r) => r.said).length, unit = v.of === "lignes" ? "la part du code qui est dans une fonction en défaut" : "la part des fonctions en défaut";
    return {
      head: ["Tirage du " + dayOf(v.at) + ", le " + (RANKS[rank - 1] || rank + "e") + " sur ce commit" + (v.replayed ? ", rejoué" : "") + (v.other ? " sur une autre population que la sienne" : ""),
        [...new Set([v.project.replace(/^[^:]*:/, ""), v.commit])].join(" ") + ", depuis " + v.from.join(", "),
        (v.of === "lignes" ? many(v.n, "ligne") + " sur " + many(v.lines, "ligne") + " de code, dans " + many(v.drawn.length, "fonction") + " sur " + count(v.size) : many(v.n, "fonction") + " sur " + count(v.size)) + ", graine " + v.seed,
        many(read.length, "lue") + ", " + many(passed, "passée") + (left ? ", " + left + " à lire" : "") + " ; " + many(read.reduce((s, r) => s + r.f.lines, 0), "ligne") + " de code ; " + spent(ms) + (said ? ", dont " + many(said, "temps corrigé", "temps corrigés") : "")],
      rows: tally(v, list).map((t) => [t.title, t.x + " sur " + t.n + (t.u ? ", " + many(t.u, "inconnue") : ""), percents(t.least, t.most)]),
      notes: ["À droite, " + unit + " si l'on lisait tout, à 95 %. Ce qui n'a pas été lu élargit l'intervalle.",
        "Ce bilan parle de ce que cette lecture trouve : un défaut que le lecteur ne voit pas n'y est pas.",
        v.of === "lignes" ? "Il parle des lignes : une fonction longue y pèse plus qu'une courte." : "Il parle des fonctions, qui sont très inégales : une fonction de trois lignes y compte autant qu'une de trois cents."] };
  }
  // The same as a file in Markdown, with what each function gave, and the line that lets another reader do it again.
  function balanceText(v, list, rank) {
    const { head, rows, notes } = balance(v, list, rank), wide = (i) => Math.max(...rows.map((r) => r[i].length)), MARKS = { commentaire: "commentaire", code: "code", conforme: "désaccord" }, flat = (t) => t.replace(/\s+/g, " ").replace(/[|\\`<]/g, "\\$&");
    return ["# " + head[0], "", ...head.slice(1).map((l) => flat(l) + "  "), "", "```text", ...rows.map((r) => r[0].padEnd(wide(0)) + "   " + r[1].padEnd(wide(1)) + "   " + r[2]), "```", "", ...notes.map((t) => "- " + t), "",
      "| | fonction | lignes | état | remarques | temps |", "| ---: | :--- | ---: | :--- | :--- | ---: |",
      ...list.map((r, i) => "| " + [i + 1, flat(r.f.q) + (r.f.times > 1 ? " (" + r.f.times + " fois)" : ""), r.f.lines, r.says || r.state, [...Object.keys(MARKS).filter((k) => r.marks[k] === 1).map((k) => MARKS[k]), ...(r.marks["défaut"] === 1 ? ["défaut confirmé"] : [])].join(", ") || "—", spent(r.ms) + (r.said ? " (corrigé)" : "")].join(" | ") + " |"), "",
      "Pour lire les mêmes fonctions, coller cette ligne dans « Rejouer un tirage » :", "", "```text", lineOf(v), "```", ""].join("\n");
  }

  // ---- the time spent --------------------------------------------------------------------------------------------------

  // Counts while it runs, but not beyond two minutes after the last gesture. t: a time in milliseconds, which only grows.
  const IDLE = 120000;
  function stopwatch() {
    let ms = 0, upTo = null, gesture = 0;        // upTo: when it was last counted; null, stopped
    const count = (t) => { if (upTo !== null) { ms += Math.max(0, Math.min(t, gesture + IDLE) - upTo); upTo = t; } };
    return {
      run(t) { if (upTo === null) upTo = gesture = t; },
      stop(t) { count(t); upTo = null; },
      gesture(t) { count(t); gesture = t; },
      take(t) { count(t); const out = Math.round(ms); ms = 0; return out; },
    };
  }

  // ---- from a file ----------------------------------------------------------------------------------------------------

  // Draws of a backup, checked field by field as annotations are: { draws, wrong }.
  function clean(list) {
    const str = (t, max = 2000) => typeof t === "string" && t.length <= max, strOr = (t) => (str(t) ? t : ""), int = (n, least = 0) => Number.isInteger(n) && n >= least && n <= 1e10, hash = (t) => (typeof t === "string" && /^[0-9a-f]{14}$/.test(t) ? t : null);
    const drawnOf = (f) => (f && str(f.id) && f.id && int(f.times, 1) && int(f.lines) ? { id: f.id, q: strOr(f.q) || f.id, file: strOr(f.file), line: int(f.line) ? f.line : 0, h: hash(f.h), c: hash(f.c), lines: f.lines, times: f.times } : null);
    const eventOf = (e) => {
      if (!e || !/^[0-9a-f]{16}$/.test(e.id) || !str(e.at, 30) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(e.at)) return null;
      const base = { id: e.id, at: e.at, does: e.does };
      if (e.does === "clore") return base;
      if (e.does === "passer") return str(e.fn) ? { ...base, fn: e.fn } : null;
      if (e.does === "temps" || e.does === "compter") return str(e.fn) && int(e.ms) ? { ...base, fn: e.fn, ms: e.ms } : null;
      if (e.does !== "tirer" || !OF.includes(e.of) || !int(e.n, 1) || e.n > MOST || !int(e.size, 1) || !int(e.lines) || !/^[0-9a-f]{16}$/.test(e.seed) || !/^[0-9a-f]{16}$/.test(e.digest) || !Array.isArray(e.drawn) || e.drawn.length > MOST) return null;
      const drawn = e.drawn.map(drawnOf);
      if (!drawn.every(Boolean) || drawn.reduce((s, f) => s + f.times, 0) !== e.n || new Set(drawn.map((f) => f.id)).size !== drawn.length || (e.of === "fonctions" && (e.n > e.size || drawn.length !== e.n))) return null;
      return { ...base, of: e.of, n: e.n, seed: e.seed, commit: strOr(e.commit), from: Array.isArray(e.from) ? e.from.filter((t) => str(t)).slice(0, 100) : [], page: str(e.page, 8000) && /^\?repo=/.test(e.page) ? e.page : "",
        size: e.size, lines: e.lines, digest: e.digest, replayed: e.replayed === true, other: e.other === true, drawn };
    };
    const draws = [];
    let wrong = 0;
    for (const d of Array.isArray(list) ? list : []) {
      const events = d && Array.isArray(d.events) ? d.events.map(eventOf) : [], good = events.filter(Boolean);
      if (!d || !str(d.project) || !d.project || !good.some((e) => e.id === d.uid && e.does === "tirer")) { wrong++; continue; }
      wrong += events.length - good.length;
      draws.push({ uid: d.uid, project: d.project, events: good.filter((e) => e.does !== "tirer" || e.id === d.uid) });
    }
    return { draws, wrong };
  }

  const api = { OF, MOST, CRITERIA, sha, seed, condensate, pick, lineOf, readLine, view, nth, found, settled, among, share, tally, percents, spent, stopwatch, balance, balanceText, clean };
  if (alone) module.exports = api; else window.ArianeDraw = api;
})();

// What has changed since the version that the reader has marked as seen: two lists of entities compared by their
// fingerprints (see notes.js), and two texts of the same entity, line by line. Nothing here draws anything on the page:
// table.js does. See specification/L-APPLICATION-WEB.md, « Depuis ma dernière visite » and « Les lignes changées ».
//
//   entity    { id, q, sort, file, line, h, c }      its identifier, its name, what sort of thing it is, where it is, its fingerprints
//   record    { uid, project, commit, version, date, at, reader, files: [path], units: [[id, q, sort, file, line, h, c]] }
//             what is kept of a version seen: uid, the project and its settings; date, that of the commit; at, the day when
//             it was marked; reader, the version of Ariane that read it; in units, a file is its rank in files; text: true
//             when their texts are kept too
//   text      { name, lines, said, marks }             of an entity: what its fingerprints are computed from (see notes.js)
//   place     { old, now, before, gone, fresh }        where a text has changed: the lines that were there, those that are
//             there now, the next line that has stayed (null: none); [line, column, length] of what is gone, of what is new
//
// A script like the others for the page, a module for the judges that run without a browser.
"use strict";
(function () {
  const alone = typeof module === "object" && module.exports, Notes = alone ? require("./notes.js") : window.ArianeNotes;
  const SILENT = Notes.digest("");                // the fingerprint of the comments of what has none

  // Entities that have not the same identifier are the same when they alone, on each side, among those that are left,
  // have in common what a pass asks for: one pass after the other, and again as long as one of them finds something.
  const PASSES = [(u) => [u.sort, u.q, u.file, u.h], (u) => [u.sort, u.h], (u) => [u.sort, u.q, u.file]].map((f) => (u) => JSON.stringify(f(u)));
  function grouped(list, key) {
    const by = new Map();
    for (const u of list) { const k = key(u); if (by.has(k)) by.get(k).push(u); else by.set(k, [u]); }
    return by;
  }

  // Of an entity g that was f: { state, was: f, review: its comment has not followed }, or null when nothing has changed.
  // Its name and its file are said when they alone have changed.
  function stateOf(f, g) {
    const state = f.h !== g.h ? "changée" : f.c !== g.c ? "recommentée" : f.q !== g.q ? "renommée" : f.file !== g.file ? "déplacée" : null;
    return state && { state, was: f, review: state === "changée" && f.c === g.c && g.c !== SILENT };
  }

  // Two versions: { states: Map of the identifier of an entity now to its state, gone: the entities taken away }.
  function compare(before, now) {
    const states = new Map(), left = new Map(before.map((u) => [u.id, u]));
    const same = (f, g) => { left.delete(f.id); const s = stateOf(f, g); if (s) states.set(g.id, s); };
    let fresh = now.filter((g) => { const f = left.get(g.id); if (f) same(f, g); return !f; });
    for (let at = 0, found = 0; at < PASSES.length; at++) {
      const key = PASSES[at], olds = grouped(left.values(), key), news = grouped(fresh, key);
      fresh = fresh.filter((g) => {
        const k = key(g), f = olds.get(k), one = f && f.length === 1 && news.get(k).length === 1;
        if (one) { same(f[0], g); found++; }
        return !one;
      });
      if (at === PASSES.length - 1 && found) { at = -1; found = 0; }
    }
    for (const g of fresh) states.set(g.id, { state: "nouvelle", was: null, review: false });
    return { states, gone: [...left.values()] };
  }
  // The states that give something to read.
  const isRead = (state) => state === "nouvelle" || state === "changée" || state === "recommentée";

  // ---- the lines of a text that has changed --------------------------------------------------------------------
  // A longest list of things that two lists have in common, in their order: the pairs of their ranks. What begins and ends
  // both, and what only one has, is set apart first, which changes nothing to its length. Beyond CELLS pairs to be looked at
  // (4,000 by 4,000), only what begins and ends both is given: the list is then not the longest one.
  const CELLS = 16e6;
  function common(a, b) {
    let head = 0, tail = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    const middle = (l) => Array.from({ length: l.length - head - tail }, (_, i) => head + i), inA = new Set(middle(a).map((i) => a[i])), inB = new Set(middle(b).map((j) => b[j]));
    const x = middle(a).filter((i) => inB.has(a[i])), y = middle(b).filter((j) => inA.has(b[j])), w = y.length + 1, out = [];
    for (let i = 0; i < head; i++) out.push([i, i]);
    if (x.length && y.length && x.length * y.length <= CELLS) {
      const longest = new Uint16Array((x.length + 1) * w);             // from x[i] and y[j] on; it is at most 4,000
      for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) longest[i * w + j] = a[x[i]] === b[y[j]] ? longest[(i + 1) * w + j + 1] + 1 : Math.max(longest[(i + 1) * w + j], longest[i * w + j + 1]);
      for (let i = 0, j = 0; i < x.length && j < y.length;) {
        if (a[x[i]] === b[y[j]]) out.push([x[i++], y[j++]]);
        else if (longest[(i + 1) * w + j] >= longest[i * w + j + 1]) i++;
        else j++;
      }
    }
    for (let i = tail; i > 0; i--) out.push([a.length - i, b.length - i]);
    return out;
  }
  // Two texts, from their rows (see notes.js): { kept: the lines that stay, a Map of the older ones to the new ones, places: where
  // they differ }: between two lines that stay, what does not say the same on each side, whatever the lines it is cut into; and
  // there, what is gone and what is new. through: other lines that stay, as `kept`, which also part one place from the next (those
  // of the code, for comments).
  function places(before, now, through = null) {
    const line = (r) => r[1].join("\u0000"), all = (list) => list.flatMap(([l, held, where]) => held.map((t, i) => [t, l, ...where[i]])), out = [];
    const apart = (list, taken) => { const s = new Set(taken); return list.filter((_, i) => !s.has(i)).map(([, ...where]) => where); };
    // Between which lines of `through` each row is, or on which one: 2n before the line n and after the one that comes before it, 2n + 1 on it.
    const among = (rows, lines) => { let n = 0; return new Map(rows.map((r) => { while (n < lines.length && lines[n] < r[0]) n++; return [r, 2 * n + (lines[n] === r[0] ? 1 : 0)]; })); };
    const pairs = through ? [...through] : [], where = new Map([...among(before, pairs.map(([i]) => i)), ...among(now, pairs.map(([, j]) => j))]);
    const put = (old, fresh, next) => {
      const a = all(old), b = all(fresh);
      if (a.length === b.length && a.every(([t], k) => t === b[k][0])) return;
      const parts = [...new Set([...old, ...fresh].map((r) => where.get(r)))].sort((x, y) => x - y);
      if (parts.length > 1) {
        for (const n of parts) { const [o, f] = [old, fresh].map((l) => l.filter((r) => where.get(r) === n)), later = fresh.find((r) => where.get(r) > n); put(o, f, later ? later[0] : next); }
        return;
      }
      const same = common(a.map(([t]) => t), b.map(([t]) => t));
      out.push({ old: old.map(([l]) => l), now: fresh.map(([l]) => l), before: next, gone: apart(a, same.map(([k]) => k)), fresh: apart(b, same.map(([, k]) => k)) });
    };
    const kept = common(before.map(line), now.map(line));
    let i0 = 0, j0 = 0;
    for (const [i, j] of [...kept, [before.length, now.length]]) {
      put(before.slice(i0, i), now.slice(j0, j), j < now.length ? now[j][0] : null);
      i0 = i + 1; j0 = j + 1;
    }
    return { kept: new Map(kept.map(([i, j]) => [before[i][0], now[j][0]])), places: out };
  }
  // Of an entity whose text was f and is g: { code, words, head }, the places of its code, those of the comments written in it, those
  // of the comments above it. What has the same fingerprint has none. A comment gone with none in its place was before a line of code:
  // this line, or what has taken its place, is the one that comes next (before).
  function changes(f, g) {
    const of = (t) => ({ ...Notes.rows(t.lines, t.name, t.said, t.marks), ...Notes.fingerprints(t.lines, t.name, t.said, t.marks) }), a = of(f), b = of(g);
    const { kept, places: all } = places(a.code, b.code), code = a.h === b.h ? [] : all;
    if (a.c === b.c) return { code, words: [], head: [] };
    const next = (from) => {
      for (const [l] of a.code) {
        if (l < from) continue;
        const p = code.find((p) => p.now.length && p.old.includes(l));
        if (kept.has(l) || p) return p ? p.now[0] : kept.get(l);
      }
      return null;
    };
    return { code, words: places(a.words, b.words, kept).places.map((p) => (p.now.length ? p : { ...p, before: next(p.old[0]) })), head: places(a.head, b.head).places };
  }

  // ---- what is kept --------------------------------------------------------------------------------------------
  // What is kept of a version, and the entities it tells of.
  const uidOf = (project, settings) => project + "\n" + settings;
  function record(about, units) {
    const files = [...new Set(units.map((u) => u.file))], rank = new Map(files.map((f, i) => [f, i]));
    return { ...about, at: new Date().toISOString(), files, units: units.map((u) => [u.id, u.q, u.sort, rank.get(u.file), u.line, u.h, u.c]) };
  }
  const unitsOf = (r) => r.units.map(([id, q, sort, file, line, h, c]) => ({ id, q, sort, file: r.files[file], line, h, c }));

  const api = { compare, isRead, common, places, changes, uidOf, record, unitsOf };
  if (alone) module.exports = api; else window.ArianeSince = api;
})();

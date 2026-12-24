// What has changed since the version that the reader has marked as seen: two lists of entities compared by their
// fingerprints (see notes.js). Nothing here draws anything on the page: table.js does.
// See specification/L-APPLICATION-WEB.md, « Depuis ma dernière visite ».
//
//   entity    { id, q, sort, file, line, h, c }      its identifier, its name, what sort of thing it is, where it is, its fingerprints
//   record    { uid, project, commit, version, date, at, reader, files: [path], units: [[id, q, sort, file, line, h, c]] }
//             what is kept of a version seen: uid, the project and its settings; date, that of the commit; at, the day when
//             it was marked; reader, the version of Ariane that read it; in units, a file is its rank in files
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

  // What is kept of a version, and the entities it tells of.
  const uidOf = (project, settings) => project + "\n" + settings;
  function record(about, units) {
    const files = [...new Set(units.map((u) => u.file))], rank = new Map(files.map((f, i) => [f, i]));
    return { ...about, at: new Date().toISOString(), files, units: units.map((u) => [u.id, u.q, u.sort, rank.get(u.file), u.line, u.h, u.c]) };
  }
  const unitsOf = (r) => r.units.map(([id, q, sort, file, line, h, c]) => ({ id, q, sort, file: r.files[file], line, h, c }));

  const api = { compare, isRead, uidOf, record, unitsOf };
  if (alone) module.exports = api; else window.ArianeSince = api;
})();

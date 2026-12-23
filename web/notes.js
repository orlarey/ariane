// The annotations of the reader: what they say, when they must be read again, how two copies become one,
// and where they are kept. Nothing here draws anything: table.js does. See specification/RELIRE-LE-CODE.md.
//
// An annotation is never written over. It is the list of its events, each with its date; its state is
// computed from them (view). Two copies are joined by taking the events of both, so that nothing is lost.
//
//   note    { uid, project, events: [event] }        uid: the identifier of the event that lays it
//   event   { id, at, does, ... }                    at: the date, as ISO 8601
//     poser       says (see SAYS), on (an anchor), lines (or null), path, text
//     noter       text
//     maintenir   on, lines      still true, in the version now open
//     exporter    batch
//     repondre    kind, text     the only one that comes from a file of answers
//     fermer
//     rouvrir     text, on, lines
//     retirer
//   anchor  { id, q, file, line, commit, h, c }      what was read: the identifier of the function or of the
//                                                    declaration, its two fingerprints (null: not known)
//   lines   { at, text: [line] }                     the lines chosen: their place in the text, and themselves
//
// A script like the others for the page, a module for the judges that run without a browser.
"use strict";
(function () {
  // ---- the fingerprints ---------------------------------------------------------------------------------

  // The lexemes of C and C++, as far as telling them apart goes: strings, characters, comments, names,
  // numbers, the operators of several characters (not >>, which also closes two templates), the rest
  // character by character. What is not finished stops at the end of its line, or of the text.
  const PIECE = /(?:u8|[uUL])?R"([^()\\\s]{0,16})\([\s\S]*?\)\1"|(?:u8|[uUL])?"(?:\\[\s\S]|[^"\\\n])*"?|(?:u8|[uUL])?'(?:\\[\s\S]|[^'\\\n])*'?|\/\/(?:\\\r?\n|[^\n])*|\/\*[\s\S]*?(?:\*\/|$)|[\p{L}_][\p{L}\p{N}_]*|\.?[0-9](?:[eEpP][+-]|'?[\p{L}\p{N}_.])*|\\\r?\n|\n|[^\S\n]+|<=>|<<=|<<|\.\.\.|->\*?|::|\+\+|--|&&|\|\||\.\*|##|[-+*\/%^&|!=<]=|[\s\S]/gu;
  const isComment = (t) => t.startsWith("//") || t.startsWith("/*");

  // The lexemes of a text and its comments, apart. The end of a directive (#if, #define) is one: what
  // follows it on the next line is not the same as what follows it on its own.
  function lexemes(text) {
    const code = [], comments = [];
    let fresh = true, directive = false;
    for (const [t] of text.matchAll(PIECE)) {
      if (t === "\n") { if (directive) code.push("\n"); directive = false; fresh = true; continue; }
      if (isComment(t)) { comments.push(t); continue; }
      if (/^(?:\s|\\\r?\n)/.test(t)) continue;
      if (fresh && t === "#") directive = true;
      fresh = false;
      code.push(t);
    }
    return { code, comments };
  }

  // The words of a comment, without the marks around it: the same when it is only cut into other lines.
  const words = (comment) => comment.replace(/^[ \t]*(?:\/\/+[!<]*|\/\*+[!<]*|\*+(?!\/))/gm, " ").replace(/\*+\/$/, " ").split(/\s+/).filter(Boolean);

  // 53 bits of a text, as 14 hexadecimal digits (cyrb53, by bryc, in the public domain). Two texts out of
  // ten thousand have the same with a probability of about 5e-9.
  function digest(text) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, "0");
  }

  // The two fingerprints of a text of the model: h, of its lexemes, where its own name is replaced by a
  // mark (renamed only, it is the same); c, of the words of its comment and of those written in it.
  // lines: its text, whatever its ends of lines; name: its short name; said: the comments shown above it.
  function fingerprints(lines, name, said = []) {
    const { code, comments } = lexemes(lines.map((l) => l.replace(/\r$/, "")).join("\n")), own = name.replace(/^~/, "").replace(/<.*$/, "");
    return { h: digest(code.map((t) => (t === own ? "\u0001" : t)).join("\u0000")),
             c: digest([...said, ...comments].map((t) => words(t).join(" ")).filter(Boolean).join("\u0000")) };
  }

  // ---- the state of an annotation ----------------------------------------------------------------------------

  // What an annotation may say, in the order of the keys 1 to 5: three remarks, two verdicts.
  const SAYS = ["commentaire", "code", "désaccord", "compris", "pas compris"];
  const isVerdict = (says) => says === "compris" || says === "pas compris";
  const isDemand = (says) => says !== "compris";              // it waits for something
  const ANSWERS = ["fait", "conclu", "refusé", "question"];

  const byDate = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  // What an annotation is now. state: "ouverte", "répondue", "fermée", "retirée". An event that its state
  // does not allow changes nothing: an answer to what is closed, a withdrawal of what was exported.
  function view(note) {
    const laid = note.events.find((e) => e.id === note.uid);
    if (!laid) return null;
    const v = { uid: note.uid, project: note.project, says: laid.says, on: laid.on, lines: laid.lines, path: laid.path, at: laid.at, last: laid.at,
      texts: laid.text ? [laid.text] : [], state: "ouverte", answer: null, exported: false, late: 0 };
    for (const e of note.events.filter((x) => x !== laid).sort(byDate)) {
      const open = v.state === "ouverte", answered = v.state === "répondue", closed = v.state === "fermée";
      if (v.state === "retirée") break;
      if (e.does === "noter") { if (e.text) v.texts.push(e.text); }
      else if (e.does === "maintenir" && open) { v.on = e.on; v.lines = e.lines; }
      else if (e.does === "exporter" && open) v.exported = true;
      else if (e.does === "repondre") { if (open && isDemand(v.says)) { v.state = "répondue"; v.answer = { kind: e.kind, text: e.text, at: e.at }; } else v.late++; }
      else if (e.does === "fermer" && (open || answered)) v.state = "fermée";
      else if (e.does === "rouvrir" && (answered || closed)) { v.state = "ouverte"; v.on = e.on; v.lines = e.lines; if (e.text) v.texts.push(e.text); }
      else if (e.does === "retirer" && open && !v.exported) v.state = "retirée";
      if (e.at > v.last) v.last = e.at;
    }
    return v;
  }

  // Whether what was read is no longer what is written. A comment written again takes nothing from what was
  // understood of the code; it is what the other annotations wait for.
  function toReview(v, now) {
    if (v.on.h !== now.h) return true;
    return v.says !== "code" && v.says !== "compris" && v.on.c !== now.c;
  }

  // The verdict of a card, among the annotations it has: the last one given, unless it is closed.
  const verdictOf = (views) => views.filter((v) => isVerdict(v.says) && v.state !== "fermée" && v.state !== "retirée")
    .reduce((a, b) => (!a || b.at > a.at || (b.at === a.at && b.uid > a.uid) ? b : a), null);

  // Where the lines chosen are in a text: the same lines, whatever their spaces; if they are there several
  // times, the nearest to where they were; null when they are not there.
  function findLines(lines, text) {
    const flat = (t) => t.replace(/\s+/g, " ").trim(), want = lines.text.map(flat), have = text.map(flat);
    let best = null;
    for (let i = 0; i + want.length <= have.length; i++) {
      if (want.every((t, j) => t === have[i + j]) && (best === null || Math.abs(i - lines.at) < Math.abs(best - lines.at))) best = i;
    }
    return best;
  }

  // ---- making, joining -------------------------------------------------------------------------------------

  const random = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const event = (does, more = {}) => ({ id: random(), at: new Date().toISOString(), does, ...more });
  // A new annotation; its short name (see names) is not that of another.
  function lay(project, more, uids = []) {
    const taken = new Set(uids.map((u) => u.slice(0, 4)));
    let e = event("poser", more);
    for (let i = 0; i < 50 && taken.has(e.id.slice(0, 4)); i++) e = { ...e, id: random() };
    return { uid: e.id, project, events: [e] };
  }
  // An event added to an annotation: it comes after all those there are, even if a clock was wrong.
  function after(note, e) {
    const last = note.events.reduce((t, x) => (x.at > t ? x.at : t), "");
    return { ...note, events: [...note.events, e.at > last ? e : { ...e, at: new Date(Date.parse(last) + 1).toISOString() }] };
  }
  // The events of both, each once, in the order of their dates: the order of the two does not matter.
  function join(a, b) {
    const all = new Map();
    for (const e of [...a.events, ...b.events]) if (!all.has(e.id) || JSON.stringify(e) < JSON.stringify(all.get(e.id))) all.set(e.id, e);
    return { uid: a.uid, project: a.project < b.project ? a.project : b.project, events: [...all.values()].sort(byDate) };
  }
  // The names to call annotations by, in a file or aloud: A- and the first digits of the identifier, as many
  // as it takes to tell it from the others, four at least.
  function names(uids) {
    const sorted = [...new Set(uids)].sort(), out = new Map();
    const common = (a, b) => { let i = 0; while (b && i < a.length && a[i] === b[i]) i++; return i; };
    sorted.forEach((u, i) => out.set(u, "A-" + u.slice(0, Math.max(4, common(u, sorted[i - 1]) + 1, common(u, sorted[i + 1]) + 1))));
    return out;
  }

  // ---- a backup ----------------------------------------------------------------------------------------------

  const FORMAT = "ariane-notes/1";
  const backup = (notes) => JSON.stringify({ format: FORMAT, at: new Date().toISOString(), notes }, null, 1);

  // What a file holds, checked field by field: someone else may have written it. { notes, wrong: how many
  // annotations or events could not be read }; an error when it is not a backup.
  const TEXT = 20000;
  function readBackup(content) {
    let x;
    try { x = JSON.parse(content); } catch (e) { throw new Error("Ce fichier n'est pas une sauvegarde d'Ariane."); }
    if (!x || x.format !== FORMAT || !Array.isArray(x.notes)) throw new Error("Ce fichier n'est pas une sauvegarde d'Ariane.");
    const str = (t, max = 2000) => typeof t === "string" && t.length <= max;
    const strOr = (t) => (str(t) ? t : ""), hash = (t) => (typeof t === "string" && /^[0-9a-f]{14}$/.test(t) ? t : null);
    const anchor = (a) => (a && str(a.id) && a.id ? { id: a.id, q: strOr(a.q) || a.id, file: strOr(a.file), line: Number.isInteger(a.line) ? a.line : 0, commit: strOr(a.commit), h: hash(a.h), c: hash(a.c) } : null);
    const linesOf = (l) => (l && Number.isInteger(l.at) && Array.isArray(l.text) && l.text.length && l.text.length <= 5000 && l.text.every((t) => str(t, TEXT)) ? { at: l.at, text: l.text.slice() } : null);
    let wrong = 0;
    const eventOf = (e) => {
      if (!e || !/^[0-9a-f]{16}$/.test(e.id) || !str(e.at, 30) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(e.at)) return null;
      const base = { id: e.id, at: e.at, does: e.does }, text = str(e.text, TEXT) ? e.text : "", on = anchor(e.on);
      switch (e.does) {
        case "poser": return on && SAYS.includes(e.says) ? { ...base, says: e.says, on, lines: linesOf(e.lines), path: Array.isArray(e.path) ? e.path.filter((t) => str(t)).slice(0, 500) : [], text } : null;
        case "noter": return { ...base, text };
        case "maintenir": return on && { ...base, on, lines: linesOf(e.lines) };
        case "rouvrir": return on && { ...base, text, on, lines: linesOf(e.lines) };
        case "exporter": return { ...base, batch: strOr(e.batch) };
        case "repondre": return ANSWERS.includes(e.kind) ? { ...base, kind: e.kind, text } : null;
        case "fermer": case "retirer": return base;
        default: return null;
      }
    };
    const notes = [];
    for (const n of x.notes) {
      const events = n && Array.isArray(n.events) ? n.events.map(eventOf) : [], good = events.filter(Boolean);
      if (!n || !str(n.project) || !n.project || !good.some((e) => e.id === n.uid && e.does === "poser")) { wrong++; continue; }
      wrong += events.length - good.length;
      notes.push({ uid: n.uid, project: n.project, events: good.filter((e) => e.does !== "poser" || e.id === n.uid) });
    }
    return { notes, wrong };
  }

  // The marks of the first pages (« il manque un commentaire »), as annotations. Always the same ones for the
  // same marks: taken again, they add nothing. Their fingerprints are not known: they are to be read again.
  function fromMarks(project, marks) {
    return Object.entries(marks && typeof marks === "object" ? marks : {}).filter(([id, m]) => id && m && typeof m === "object").map(([id, m]) => {
      const uid = digest(project + "\u0000" + id) + "00", day = /^\d{4}-\d\d-\d\d$/.test(m.at) ? m.at : "2026-12-01", text = String(m.note || "");
      return { uid, project, events: [{ id: uid, at: day + "T00:00:00.000Z", does: "poser", says: "commentaire",
        on: { id, q: String(m.q || id), file: String(m.file || ""), line: m.line | 0, commit: String(m.version || ""), h: null, c: null }, lines: null,
        path: Array.isArray(m.path) ? m.path.map(String) : [], text }] };
    });
  }

  // ---- what the browser keeps ------------------------------------------------------------------------------

  // A base of its own, apart from what can be read or computed again: "notes", by uid; "saved", by project,
  // the date of its last backup. Without one (a private window), the annotations last as long as the page.
  function open() {
    let opened = null;
    const memory = new Map(), dates = new Map(), told = new Set();
    const base = () => (opened ||= new Promise((ok) => {
      let r;
      try { r = indexedDB.open("ariane-notes", 1); } catch (e) { ok(null); return; }
      r.onupgradeneeded = () => { r.result.createObjectStore("notes", { keyPath: "uid" }).createIndex("project", "project"); r.result.createObjectStore("saved"); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
      r.onerror = r.onblocked = () => ok(null);
    }));
    // One transaction: what it gives, or an error when the browser refused it.
    const run = async (table, mode, work) => {
      const db = await base();
      if (!db) return undefined;
      return new Promise((ok, no) => {
        const t = db.transaction(table, mode);
        let out;
        work(t.objectStore(table), (x) => { out = x; });
        t.oncomplete = () => ok(out);
        t.onerror = t.onabort = () => no(t.error || new Error("le navigateur refuse d'écrire"));
      });
    };
    let channel = null;
    try { channel = new BroadcastChannel("ariane-notes"); channel.onmessage = (e) => { for (const f of told) f(e.data); }; } catch (e) { /* no other tab to tell */ }
    const tell = (projects) => { if (channel) for (const p of new Set(projects)) channel.postMessage(p); };
    const self = {
      kept: async () => !!(await base()),
      // The annotations of a project.
      async load(project) {
        if (!(await base())) return [...memory.values()].filter((n) => n.project === project);
        return (await run("notes", "readonly", (s, give) => { const r = s.index("project").getAll(project); r.onsuccess = () => give(r.result); })) || [];
      },
      // Annotations joined to those that are kept, in one transaction: another tab may write at the same time.
      // Gives how many were not there, or have more events than before.
      async add(notes) {
        let more = 0;
        const put = (n, was, write) => { const now = was ? join(was, n) : join(n, n); if (!was || now.events.length > was.events.length) { more++; write(now); } };
        if (!(await base())) for (const n of notes) put(n, memory.get(n.uid), (x) => memory.set(x.uid, x));
        else await run("notes", "readwrite", (s) => { for (const n of notes) { const r = s.get(n.uid); r.onsuccess = () => put(n, r.result, (x) => s.put(x)); } });
        if (more) tell(notes.map((n) => n.project));
        return more;
      },
      async count(project) { return (await self.load(project)).map(view).filter((v) => v && v.state !== "retirée").length; },
      async forget(project) {
        for (const n of await self.load(project)) if (memory.has(n.uid)) memory.delete(n.uid); else await run("notes", "readwrite", (s) => { s.delete(n.uid); });
        dates.delete(project);
        await run("saved", "readwrite", (s) => { s.delete(project); });
        try { localStorage.removeItem("ariane.marks:" + project); } catch (e) { /* nothing was kept */ }
        tell([project]);
      },
      // The marks of the first pages, taken once.
      async adopt(project) {
        let marks = null;
        try { marks = JSON.parse(localStorage.getItem("ariane.marks:" + project)); } catch (e) { /* none */ }
        if (marks) await self.add(fromMarks(project, marks));
      },
      saved: async (project) => dates.get(project) || (await run("saved", "readonly", (s, give) => { const r = s.get(project); r.onsuccess = () => give(r.result); })) || null,
      async saveNow(project, at) { dates.set(project, at); await run("saved", "readwrite", (s) => { s.put(at, project); }); tell([project]); },
      // f(project), when another tab has changed the annotations of a project; gives what stops it.
      listen(f) { told.add(f); return () => told.delete(f); },
    };
    return self;
  }

  const api = { SAYS, ANSWERS, FORMAT, isVerdict, isDemand, lexemes, words, digest, fingerprints, view, toReview, verdictOf, findLines, event, lay, after, join, names, backup, readBackup, fromMarks, open };
  if (typeof module === "object" && module.exports) module.exports = api;
  else { api.store = open(); window.ArianeNotes = api; }
})();

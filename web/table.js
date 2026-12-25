// Ariane: the table of cards.
//
// A simulated walk through the text of the compiler, as in a debugger that keeps
// the whole picture. The program is a graph; the page is a table of cards, as
// on a ship the chart table, to read it and walk through it. A card is a
// function, opened from a call in another card: the cards open form a tree, and
// every pile of cards a path in the graph, from the entry to a card. One card is
// at the front, where the reader is; several paths may lie open at once. When the
// card at the front opens a call, the callee's card is laid over it, like a
// printed page on another, shifted a little; it is brought in from the right,
// lifted, and put down, and a card closed is taken away to the right. Five cards
// of a pile are shown; the deeper ones are kept under them, counted. Below, the
// trail draws the walk so far over time, as a flame chart: it says what has been
// done; the progress of each card says what remains. The trail is a window of
// the table too: a press brings it over the piles, its band moves it.
//
// The walk follows the text, not an execution. A step is a call to a function
// of the model, in the order of the text; the conditions around it are shown,
// not evaluated. A virtual call on the object itself is resolved as C++ does,
// from the class of the object, when the walk knows it (the class of a method
// chosen for a virtual call, or of a constructor); otherwise the reader chooses.
// Nothing is guessed.
//
// The thread of Ariane is drawn on the cards themselves: the card at the front
// has a green edge, the card it was opened from a lighter one, and so on to the
// entry; the cards of the other paths have none. A click on a card brings it to
// the front, and lights its path. Dragging a card by its band moves that card
// alone (with shift, its whole pile); let go on the pile it came out of, it goes
// back to its place there; no other pile takes it.
// A press on a card brings its pile over the others. R makes one pile again, and
// puts the trail back in its place.
//
// Everything about a card is on the card: its band says what it is and the file
// of its text; the comment that goes with it is a post-it at its top (none when
// it has none). The comments of the lines are shown apart from the code by
// default: the code alone, each comment in a post-it beside the line it goes
// with, at the line read and on the line the pointer rests on (B shows them in
// place again). What concerns no card is in the header, and the time in the
// trail. A card is as wide as 120 columns of code, or the table when narrower.
//
// Keys, on the card at the front. Up and down move the reader from line to line
// (the lines shown: in bubbles, the comment lines are skipped); that is a view,
// not a move of the walk, and it is forgotten at the next move in time. Right
// and left go to the next and the previous call, from the line the reader is on,
// and on a line with several calls from one to the next; at either end nothing
// moves. Enter goes into the call on the line (to its card, if it is open
// already); Escape closes the card, with the cards opened from it, back to the
// card it was opened from, on the line of the call, the call marked as walked
// (right then goes past it). Cmd+Z (Ctrl+Z) goes back in time one move, and
// Cmd+Shift+Z (Ctrl+Shift+Z) replays it. Space plays the walk by itself, entering
// calls down to a depth limit. Every state is kept, so any move is undone
// exactly, and the trail is a time line one can click.
//
// Shift+Up and Shift+Down, or the arrows drawn at the top and at the bottom of the
// card at the front, go to the card beside it: what its caller opens just before,
// or just after, by a link of the same sort. It takes the place of the card at the
// front, closed with the cards opened from it, in one move in time.
//
// The slash key searches a name: every name the model defines, but the locals. The
// one taken opens, in one move in time, the cards of its shortest way from the
// entry, with its own at the front; a card open already on that way is taken again.
//
// Every name is a link (ariane-model/3): a name that libclang resolves leads to
// the definition of what it names, the same wherever it is written, in a body
// or in a declaration. The name of a call of the walk goes into it (Enter); any
// other name opens the card of its definition, laid on the card it is opened
// from, read at the line of the definition: the body of a function, the
// declaration of a class (at a field, at a method declared without a body), of
// a typedef, of an enumeration (at a constant), of a global variable, of a
// macro. A local variable or a parameter, or a name at its own definition,
// moves the reading to its line, in the card itself (a local of the body that
// declares a class, named in that class: the card of that body). Shift+Enter offers the
// links of the line read (1–9), and on a field of a class the functions of the
// slice that assign it and that read it. Escape comes back to the line of the
// name. In a class card, up and down move from line to line, right and left from
// field to field; Enter opens the class of the type of the field. The automatic
// walk never enters a declaration card, and stops on one.
//
// C and a digit annotate the card at the front (a remark on its comment, its code, their
// disagreement; understood, not understood), with a note if text is typed between; V
// chooses lines first; L opens the list, N goes to the next. T draws functions at random,
// to be read one after the other: N then goes through them, and the panel says what was
// found. D says what has changed since the version marked as seen, which N goes through too. The
// rules are in notes.js, draw.js and since.js, which must be loaded before this file. F shows the page in full screen, where the browser
// keeps Escape for itself: Backspace closes a card too. Ctrl (or Cmd) and + - 0, or a
// pinch, make the table larger or smaller, not the header. The question mark opens
// the help.
//
// ArianeTable.open(model, saved, hooks) shows a model and returns what drives it: its
// state written out by the identifiers of what the cards show (so it can be read back
// in another reading of the same project, as when more of it has been read), the pile
// of the front as a list of names (what the address of the page says), and close,
// which leaves the page empty. hooks: changed(), called when the table was drawn; key, the
// project under which the annotations are kept; whole(), whether all of it has been read;
// say(text), which tells the reader something; at(commit, name), the address of this project at
// another commit, or null; seen, what the version seen depends on ({ settings, date,
// reader }, see since.js), or null; compare(commit), the address where GitHub compares that commit
// with the one open, or null. A standalone page has its model in the page
// (#embedded, filled by extract/page.py).
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const heldBy = new Map(), drawsBy = new Map();        // the annotations and the draws read already, by project: a table opened again has them at once

  function open(M, saved, hooks = {}) {
  if (!M || !/^ariane-model\/[1234]$/.test(M.format) || !Array.isArray(M.functions) || !M.functions.length) throw new Error("ce n'est pas un modèle de code d'Ariane");
  document.querySelector("main").hidden = $("tools").hidden = false;
  // All that listens to the page or watches it stops when the table is closed.
  const over = new AbortController(), listening = { signal: over.signal }, watching = [];
  const watch = (f) => { const o = new ResizeObserver(f); watching.push(o); return o; };
  const F = M.functions, TS = M.source.language === "typescript", SEP = TS ? "." : "::";
  const C = M.classes || [];
  const FD = M.fields || [], V = M.variables || [];     // ariane-model/2 and /3: the data
  const T = M.typedefs || [], E = M.enums || [], KS = M.constants || [], X = M.macros || [], G = M.methods || [], P = M.properties || [];
  // ariane-model/3: the lines of the files are written once; each text takes its own.
  if (M.src) {
    const runs = new Map();
    for (const [fi, first, lines] of M.src) {
      if (!runs.has(fi)) runs.set(fi, []);
      runs.get(fi).push([first, lines]);
    }
    const text = (r) => {
      for (const [first, lines] of runs.get(r.f) || []) {
        if (r.l >= first && r.e < first + lines.length) return lines.slice(r.l - first, r.e - first + 1);
      }
      return null;
    };
    for (const list of [F, C, V, T, E, X]) for (const r of list) if (!r.x) { const x = text(r); if (x) r.x = x; }
  }
  // The branches of #if that the compilation did not keep, by file (a model made before they were known has none).
  const SKIPPED = new Map(M.skipped || []);
  // For each line of a text in such a branch: the branch, [line of its directive, line of the next one, [[line, directive]]].
  function skippedIn(rec) {
    const out = new Map();
    for (const b of SKIPPED.get(rec.f) || []) for (let l = Math.max(b[0] + 1, rec.l); l < b[1] && l <= rec.e; l++) out.set(l, b);
    return out;
  }
  // The condition of a branch: its directive, and for an #elif or an #else, those before it with their lines.
  function conditionOf([, , chain]) {
    const own = chain[chain.length - 1], before = chain.slice(0, -1);
    return own ? own[1] + (before.length ? " de " + before.map(([l, t]) => t + " (l. " + l + ")").join(", ") : "") : "";
  }
  // The names that a condition tests, those that the settings can define: a button for each.
  function optionsOf([, , chain]) {
    const words = new Set(chain.flatMap(([, t]) => t.replace(/^#\w+/, "").match(/[A-Za-z_]\w*/g) || []));
    return hooks.option ? [...words].filter((w) => hooks.option(w)) : [];
  }
  // What the code leaves without a name, clang calls by its place: the file and the
  // line are enough.
  const unnamed = (q) => q.replace(/\((?:unnamed|anonymous)(?: \w+)? at (?:[^():]*\/)?([^():\/]+):(\d+):\d+\)/g, "(sans nom, $1 l. $2)");
  for (const [list, key] of [[C, "q"], [T, "q"], [E, "q"], [F, "q"], [FD, "t"], [V, "t"]]) {
    for (const r of list) if (typeof r[key] === "string" && r[key].includes(" at ")) r[key] = unnamed(r[key]);
  }
  // A card shows a unit: a function (its rank in F), or a declaration (from
  // F.length on): a class, whose steps are its fields; and with ariane-model/3 a
  // typedef, an enumeration, a global variable, a macro.
  const NF = F.length;
  const D = [], first = new Map();          // the declarations; the unit of the first of each sort
  for (const [sort, list] of [["classe", C], ["typedef", T], ["énumération", E], ["variable globale", V], ["macro", X]]) {
    if (sort !== "classe" && !M.src) continue;
    first.set(sort, NF + D.length);
    list.forEach((rec, i) => D.push({ sort, rec, i }));
  }
  // What a sort is called: in TypeScript, an interface is read as a class, and the text of a file as a function.
  const said = (u) => { const sort = sortOf(u); return !TS ? sort : sort === "classe" && U(u).i ? "interface" : sort === "typedef" ? "type" : sort === "variable globale" ? "variable du module" : u < NF && F[u].m ? (F[u].m === 2 ? "page" : "module") : sort; };
  const unitOf = (sort, i) => first.get(sort) + i;
  const classUnit = (k) => unitOf("classe", k);
  const isData = (u) => u >= NF;
  const isClass = (u) => u >= NF && D[u - NF].sort === "classe";
  const U = (u) => (u >= NF ? D[u - NF].rec : F[u]);
  const sortOf = (u) => (u >= NF ? D[u - NF].sort : "fonction");
  // The identifier of a unit, the same in every reading of the same code (the one of clang, with ariane-model/4).
  const ids = F.map((rec) => rec.u || rec.q).concat(D.map(({ sort, rec }) => rec.u || sort + " " + rec.q));
  const unitById = new Map(ids.map((id, u) => [id, u]));
  // Where the walk starts: one function, or several.
  const entries = (M.source.entries || [M.source.entry]).filter((u) => F[u]);
  const shortName = (u) => (isData(u) ? (TS && U(u).n) || U(u).q.split(SEP).pop() : F[u].n);

  // ---- the facts --------------------------------------------------------------------
  const stepCache = new Map();
  // The steps of a body: its calls to functions of the model. The steps of a
  // class: its fields, where their names are written in its declaration (d: the
  // field). Another declaration has none.
  function steps(fn) {
    if (!stepCache.has(fn)) {
      const rec = U(fn);
      stepCache.set(fn, isClass(fn)
        ? (rec.d || []).filter((i) => FD[i].a).map((i) => ({ n: FD[i].n, l: rec.l + FD[i].a[0], a: FD[i].a, d: i }))
        : isData(fn) ? [] : rec.s.filter((s) => s.t !== undefined));
    }
    return stepCache.get(fn);
  }
  // The names of a text that lead somewhere, in the order of the text: the line
  // (off: in the text; l: in the file), where the name is written (col, len,
  // name), what it names (kind, see KINDS; target: its rank in the table of its
  // kind, for a local the line of its declaration) and whether the text assigns
  // it there (write). ariane-model/3: every name libclang resolves, taken from
  // the names of the file; ariane-model/2: the data named in a body.
  const KINDS = ["field", "var", "class", "fn", "method", "typedef", "enum", "const", "macro", "local", "property"];
  // A name in the text. In TypeScript a name may be written as a text: the file of an import, a property ("a b": 1).
  const IDENT = TS ? /(?<=")[^"]+|(?<=')[^']+|(?<=`)[^`]+|#?[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*/uy : /[A-Za-z_][A-Za-z_0-9]*/y;
  // The lines of a module that the texts it declares show: they are not in its card.
  const foldedIn = (rec) => { const out = new Set(); for (const [a, b] of rec.z || []) for (let l = a; l <= b; l++) out.add(l - rec.l); return out; };
  const byFile = new Map((M.names || []).map(([fi, flat]) => [fi, flat]));
  const fileNames = new Map();
  function namesOfFile(fi) {         // [{ l, col, kind, target, write }], by line
    if (!fileNames.has(fi)) {
      const flat = byFile.get(fi) || [], out = [];
      let l = 0;
      for (let j = 0; j + 3 < flat.length; j += 4) {
        l += flat[j];
        const kind = flat[j + 2] >> 1;
        out.push({ l, col: flat[j + 1], kind, target: kind === 9 ? l + flat[j + 3] : flat[j + 3], write: (flat[j + 2] & 1) === 1 });
      }
      fileNames.set(fi, out);
    }
    return fileNames.get(fi);
  }
  const nameCache = new Map();
  function namesOf(u) {
    if (!nameCache.has(u)) {
      const rec = U(u), out = [], folded = foldedIn(rec);
      const push = (off, col, kind, target, write) => {
        const text = rec.x[off];
        if (text === undefined || folded.has(off)) return;
        IDENT.lastIndex = col;
        const m = IDENT.exec(text);
        if (m) out.push(Object.freeze({ i: out.length, off, l: rec.l + off, col, len: m[0].length, name: m[0], kind, target, write }));
      };
      if (M.names) {
        const all = namesOfFile(rec.f), last = rec.l + rec.x.length - 1;
        let lo = 0, hi = all.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid].l < rec.l) lo = mid + 1; else hi = mid; }
        for (let j = lo; j < all.length && all[j].l <= last; j++) push(all[j].l - rec.l, all[j].col, all[j].kind, all[j].target, all[j].write);
      } else if (!isData(u)) {
        for (const [off, col, , kind, target, w] of F[u].d || []) push(off, col, kind, target, !!w);
      }
      nameCache.set(u, out);
    }
    return nameCache.get(u);
  }
  const isRef = (via) => !!via && via.kind !== undefined;
  // The innermost function of the model whose text, in file fi, holds lines a and b.
  const fnSpans = new Map();
  function enclosingFn(fi, a, b) {
    if (!fnSpans.has(fi)) fnSpans.set(fi, F.map((rec, u) => [rec, u]).filter(([rec]) => rec.f === fi && rec.x));
    let best = null;
    for (const [rec, u] of fnSpans.get(fi)) {
      const e = rec.l + rec.x.length - 1;
      if (rec.l <= Math.min(a, b) && Math.max(a, b) <= e && (best === null || e - rec.l < best[1])) best = [u, e - rec.l];
    }
    return best === null ? null : best[0];
  }
  // Where a name leads (rule Lien): the card of the definition of what it names
  // (u), the line read there (line, in the file), and the field of a class card
  // (field). The card itself for a local. Null when the model does not hold it.
  function defOf(r, u) {
    let d = null;
    const t = r.target;
    switch (r.kind) {
      case 0: d = { u: classUnit(FD[t].k), line: FD[t].l, field: t }; break;
      case 1: d = V[t].x ? { u: unitOf("variable globale", t), line: V[t].l }        // ariane-model/2: the class of its type
        : V[t].k === undefined ? null : { u: classUnit(V[t].k), line: C[V[t].k].l }; break;
      case 2: d = { u: classUnit(t), line: C[t].l }; break;
      // A module is entered at its first line of code: its text may begin with a comment.
      case 3: d = { u: t, line: F[t].l + (F[t].m ? Math.max(0, split(t).lines.findIndex((ln) => ln.code && !ln.folded)) : 0) }; break;
      case 4: d = { u: classUnit(G[t].k), line: G[t].l }; break;
      case 5: d = { u: unitOf("typedef", t), line: T[t].l }; break;
      case 6: d = { u: unitOf("énumération", t), line: E[t].l }; break;
      case 7: d = { u: unitOf("énumération", KS[t].e), line: KS[t].l }; break;
      case 8: d = { u: unitOf("macro", t), line: X[t].l }; break;
      case 10: { const [kind, i] = P[t].h; d = { u: kind === "f" ? i : unitOf({ c: "classe", t: "typedef", e: "énumération", v: "variable globale" }[kind], i), line: P[t].l }; break; }
      case 9: {                  // in the text itself; or in the body that declares it, for a class declared there
        const rec = U(u);
        if (t >= rec.l && t < rec.l + rec.x.length) d = { u, line: t };
        else { const w = M.src ? enclosingFn(rec.f, t, r.l) : null; d = w === null ? null : { u: w, line: t }; }
        break;
      }
      default: return null;
    }
    const rec = d && U(d.u);
    if (!rec || !rec.x || d.line < rec.l || d.line >= rec.l + rec.x.length) return null;
    return d;
  }
  // What a name names, in words.
  function nameSays(r) {
    const t = r.target;
    switch (r.kind) {
      case 0: return "champ de " + C[FD[t].k].q + " : " + FD[t].t;
      case 1: return (TS ? "variable du module : " : "variable globale : ") + V[t].t;
      case 2: return (C[t].i ? "interface " : "classe ") + C[t].q;
      case 3: return F[t].m ? said(t) + " " + F[t].q : (F[t].o === 2 ? "fonction de l'infrastructure " : F[t].o === 1 ? "fonction que le déroulé n'atteint pas " : "fonction ") + F[t].q;
      case 4: return "méthode de " + C[G[t].k].q + ", déclarée sans corps dans le projet";
      case 5: return (TS ? "type " : "typedef ") + T[t].q;
      case 6: return "énumération " + E[t].q;
      case 7: return "constante de l'énumération " + E[KS[t].e].q;
      case 8: return "macro";
      case 9: return "variable locale ou paramètre, déclaré l. " + t;
      case 10: return "propriété écrite dans " + U(defOf(r, 0).u).q;
      default: return "";
    }
  }
  const nameHow = (r) => (r.kind === 0 ? (r.write ? "champ écrit" : "champ lu")
    : r.kind === 1 ? (TS ? "variable du module " : "variable globale ") + (r.write ? "écrite" : "lue")
    : r.kind === 3 && F[r.target].m ? "module nommé"
    : ["", "", "classe nommée", "fonction nommée", "méthode déclarée", TS ? "type nommé" : "typedef nommé", "énumération nommée",
       "constante nommée", "macro nommée", "", "propriété nommée"][r.kind]);
  function phases(fn) {          // the -time phases of a body, as line ranges
    if (isData(fn)) return [];
    const out = [], open = [];
    for (const s of F[fn].s) {
      if (s.m !== undefined) open.push({ label: s.m, from: s.l, to: null });
      if (s.me !== undefined) {
        const i = open.map((p) => p.label).lastIndexOf(s.me);
        if (i >= 0) { open[i].to = s.l; out.push(open[i]); open.splice(i, 1); }
      }
    }
    return out;
  }
  function ancestors(c) {        // c, then its bases, nearest first
    const out = [], queue = [c], seen = new Set([c]);
    while (queue.length) {
      const x = queue.shift();
      out.push(x);
      for (const b of C[x].b) if (!seen.has(b)) { seen.add(b); queue.push(b); }
    }
    return out;
  }
  const isConstructor = (fn) => F[fn].k !== undefined && (TS ? F[fn].n === "constructor" : C[F[fn].k].q.split("::").pop() === F[fn].n);
  // What a step with several targets is: the files that a computed address may name, else a virtual call.
  const severalSay = (s) => (s.i ? "adresse calculée, " + s.t.length + " fichiers possibles" : (TS ? "appel à choix, " : "appel virtuel, ") + s.t.length + (TS ? " fonctions possibles" : " méthodes possibles"));
  const firstSentence = (text) => {
    const t = text.replace(/@brief\s+/g, "").replace(/\s+/g, " ").trim();
    const m = /^(.+?[.!?])(\s|$)/.exec(t);
    const s = m ? m[1] : t;
    return s.length > 170 ? s.slice(0, 167) + "…" : s;
  };

  // ---- the state: a tree of cards, one at the front; and the time line of all the states ----
  // A frame (the state of a card): the function, the cursor (0..n-1 on its steps;
  // 0 when it has none), whether the call at the cursor has been walked (done: one
  // came back from it), the class of its object when known (dyn, with sure), how it
  // was reached, the card it was opened from (parent, by id) and the call that
  // opened it (via: a step of the parent, a field of a data card, or a reference
  // to data), and the line where it is read when it is not that of the cursor
  // (line, an index in its body: opened at a use of a field, or come back to from
  // a card opened by a name) and the name marked there (ref, its rank among the
  // names of the text: the one followed). A state: the frames open, each after its parent, and the front,
  // the card the reader is on. The path of the front, from the entry, is the pile
  // of calls of a debugger.
  let nextId = 1;
  const frame = (fn, extra) => Object.freeze(Object.assign(
    { id: nextId++, fn, cursor: 0, done: false, dyn: null, sure: false, via: null, how: "", parent: null, line: null, ref: null, instead: null }, extra));
  const at = (f, cursor) => Object.freeze(Object.assign({}, f, { cursor, done: false, line: null, ref: null }));
  const with_ = (f, extra) => Object.freeze(Object.assign({}, f, extra));
  // The rank of what opened a card among the steps of its parent ("d" and the
  // rank for a reference to data), and back.
  const viaRank = (fn, via) => (isRef(via) ? "d" + via.i : steps(fn).indexOf(via));
  const viaAt = (fn, k) => (typeof k === "string" && k[0] === "d" ? namesOf(fn)[Number(k.slice(1))] : steps(fn)[k]) || null;
  const lastStep = (fn) => Math.max(0, steps(fn).length - 1);
  const state = (frames, front) => Object.freeze({ frames: Object.freeze(frames), front });

  let times = (() => { const entry = frame(entries[0], {}); return [state([entry], entry.id)]; })();
  let now = 0;
  const cur = () => times[now];
  const byId = new WeakMap(), paths = new WeakMap();
  const framesOf = (S) => {
    if (!byId.has(S)) byId.set(S, new Map(S.frames.map((f) => [f.id, f])));
    return byId.get(S);
  };
  const get = (id, S = cur()) => framesOf(S).get(id);
  function pathOf(S) {             // the path of the front, from the entry
    if (!paths.has(S)) {
      const out = [];
      for (let f = get(S.front, S); f; f = f.parent === null ? null : get(f.parent, S)) out.push(f);
      paths.set(S, Object.freeze(out.reverse()));
    }
    return paths.get(S);
  }
  const pile = () => pathOf(cur());
  const top = () => get(cur().front);
  // A state written out: for each frame, the rank of its parent, its function,
  // its cursor and whether walked; then the rank of the front.
  const signature = (S) => {
    const rank = new Map(S.frames.map((f, i) => [f.id, i]));
    return S.frames.map((f) => (f.parent === null ? "" : rank.get(f.parent) + ">") + f.fn + ":" + f.cursor + (f.done ? "+" : "")
      + (f.line !== null ? "~" + f.line : "") + (f.ref !== null ? "." + f.ref : "")).join("/") + "@" + rank.get(S.front);
  };
  // The cards opened from a card, it included (the frames come after their parent).
  const subtree = (S, id) => {
    const out = new Set([id]);
    for (const f of S.frames) if (f.parent !== null && out.has(f.parent)) out.add(f.id);
    return out;
  };
  const change = (S, f, front = S.front) => state(S.frames.map((g) => (g.id === f.id ? f : g)), front);

  // The table written out, to be read back in another reading of the same code: what a card shows by its
  // identifier, a call by its place in the text (stepKey), a name by its line and column. `whole`: with the
  // time line; else the state of now, alone. The frames are written once: the states share them.
  const stepKey = (fn, k) => {
    const ss = steps(fn), key = (s) => s.l + ":" + (s.a ? s.a[1] : "") + ":" + s.n, mine = ss[k] && key(ss[k]);
    return mine === undefined ? null : mine + ":" + ss.slice(0, k).filter((s) => key(s) === mine).length;
  };
  const stepOf = (fn, key) => steps(fn).findIndex((_, k) => stepKey(fn, k) === key);
  const nameKey = (r) => r.off + ":" + r.col;
  const nameAt = (fn, key) => namesOf(fn).find((r) => nameKey(r) === key) || null;
  function snapshot(whole) {
    const states = whole ? times : [cur()], rank = new Map(), rows = [];
    const viaKey = (f, p) => (!f.via || !p ? null : isRef(f.via) ? "n" + nameKey(f.via) : "s" + stepKey(p.fn, steps(p.fn).indexOf(f.via)));
    for (const S of states) for (const f of S.frames) {
      if (rank.has(f)) continue;
      rank.set(f, rows.length);
      rows.push([f.id, ids[f.fn], f.cursor || f.done ? stepKey(f.fn, f.cursor) : null, f.done, f.dyn === null ? null : ids[classUnit(f.dyn)], f.sure, f.how, f.parent,
        viaKey(f, f.parent === null ? null : get(f.parent, S)), f.line, f.ref === null ? null : nameKey(namesOf(f.fn)[f.ref]), f.instead]);
    }
    const there = reading && reading.p === cur() ? { i: reading.i, r: reading.r ? nameKey(reading.r) : null } : null;
    return { version: 2, bubbles, depth: depthLimit, frames: rows, states: states.map((S) => [S.frames.map((f) => rank.get(f)), S.front]), now: whole ? now : 0, nextId,
      reading: there, unfolded: [...unfolded], scrolls: [...cards.values()].map((c) => { const pre = c.el.querySelector("pre"); return [c.id, pre ? pre.scrollTop : 0, pre ? pre.scrollLeft : 0]; }),
      table: { zoom, nextHeap, heaps: [...heaps].map(([id, h]) => [id, h]), of: [...heapOf], trail: trailBox } };
  }
  // The states back, from what was written; an error when a card is of something the model does not have.
  function readBack(kept) {
    const frames = kept.frames.map(([id, unit, step, done, dyn, sure, how, parent, , line, ref, instead]) => {
      const fn = unitById.get(unit);
      if (fn === undefined || !U(fn).x) throw new Error("absent : " + unit);
      const k = step === null ? 0 : stepOf(fn, step), d = dyn === null ? undefined : unitById.get(dyn), r = ref === null ? null : nameAt(fn, ref);
      const inText = Number.isInteger(line) && line >= 0 && line < U(fn).x.length;
      return { id, fn, cursor: Math.max(0, k), done: !!done && k >= 0, dyn: d === undefined ? null : d - classUnit(0), sure: !!sure, how: String(how), parent,
        line: inText ? line : null, ref: inText && r && r.off === line ? r.i : null, instead, via: null };
    });
    kept.states.forEach(([ranks]) => {
      const byId = new Map(ranks.map((i) => [frames[i].id, frames[i]]));
      for (const i of ranks) {
        const f = frames[i], via = kept.frames[i][8], p = f.parent === null ? null : byId.get(f.parent);
        if (f.parent !== null && !p) throw new Error("absent");
        if (p && via) f.via = via[0] === "n" ? nameAt(p.fn, via.slice(1)) : steps(p.fn)[stepOf(p.fn, via.slice(1))] || null;
      }
    });
    frames.forEach(Object.freeze);
    const states = kept.states.map(([ranks, front]) => state(ranks.map((i) => frames[i]), front));
    if (!states.length || states.some((S) => !S.frames.some((f) => f.id === S.front))) throw new Error("absent");
    return states;
  }
  let bubbles = saved && saved.bubbles !== undefined ? !!saved.bubbles : true;       // the comments apart, in bubbles (the default), or in the code
  let restored = false;
  if (saved && saved.version === 2) {
    try {
      times = readBack(saved);
      now = Math.min(Math.max(0, saved.now | 0), times.length - 1);
      nextId = Math.max(saved.nextId | 0, ...times.flatMap((S) => S.frames.map((f) => f.id + 1)));
      restored = true;
    } catch (e) { /* cards of another code: start afresh */ }
  }
  // The line the reader is on in the card at the front, and the name marked there:
  // a view, kept apart from the walk; it starts on the line of the cursor and is
  // forgotten at every move in time.
  let reading = null;              // { p: the state it belongs to, i: the index of the line in the body, r: the name, or undefined }

  function commit(S) {
    if (now + 1 < times.length && signature(times[now + 1]) === signature(S)) now++;   // replay
    else { times = times.slice(0, now + 1).concat([S]); now++; }
    render();
    return true;
  }

  // ---- the moves -------------------------------------------------------------------------
  function next() {
    const f = top();
    if (f.cursor < lastStep(f.fn)) return commit(change(cur(), at(f, f.cursor + 1)));
    return out();
  }
  // Escape: the card at the front closed.
  function out() { return close(cur().front); }
  // A card closed, with the cards opened from it. If the front was among them, the
  // front goes back to the card it was opened from: on the line of the call, the
  // call marked as walked; on the field it was opened from, in a data card; on the
  // name followed, marked, for a card opened by a name; where it was read, for the
  // class of a method, opened by the search.
  function close(id) {
    const S = cur(), f = get(id);
    const gone = f && subtree(S, id), frames = f && S.frames.filter((g) => !gone.has(g.id));
    if (!f || !frames.length) { nudge(); return false; }
    if (!gone.has(S.front)) return commit(state(frames, S.front));
    if (f.parent === null) return commit(state(frames, frames[frames.length - 1].id));     // opened from none: to the last card opened
    const p = get(f.parent), k = steps(p.fn).indexOf(f.via);
    const back = f.via === null ? p : isRef(f.via) ? with_(p, { line: f.via.off, ref: f.via.i })
      : with_(p, { cursor: k < 0 ? p.cursor : k, done: !isData(p.fn), line: null, ref: null });
    return commit(state(frames.map((g) => (g.id === p.id ? back : g)), p.id));
  }
  // A card brought to the front: nothing closed.
  function focus(id) {
    const S = cur();
    if (id === S.front || !get(id)) return false;
    return commit(state(S.frames, id));
  }
  function back() {
    if (now === 0) { nudge(); return false; }
    now--;
    reading = null;
    render();
    return true;
  }
  function forward() {
    if (now + 1 >= times.length) { nudge(); return false; }
    now++;
    reading = null;
    render();
    return true;
  }

  // The line the reader is on (its index in the body), and the call on it: the
  // call at the cursor if it is there, else the first call of the line, if any.
  function readingIndex(f) {
    if (reading && reading.p === cur()) return reading.i;
    const i = lineOf(f);
    return i >= 0 ? i : Math.max(0, split(f.fn).lines.findIndex((ln) => ln.code));
  }
  // The line of a card: where it is read, or the line of its cursor (-1: none).
  function lineOf(f) {
    if (f.line !== null) return f.line;
    const s = steps(f.fn)[f.cursor];
    return s ? s.l - U(f.fn).l : -1;
  }
  function selectedStep(f) {
    const ss = steps(f.fn), no = U(f.fn).l + readingIndex(f);
    if (ss[f.cursor] && ss[f.cursor].l === no) return f.cursor;
    const k = ss.findIndex((s) => s.l === no);
    return k < 0 ? null : k;
  }
  // The name marked in the card at work, if the link marked is a name: the one the
  // arrows stopped at, or the one followed from here and come back to.
  function selectedRef(f) {
    if (reading && reading.p === cur()) return reading.r || null;
    return f.ref === null ? null : namesOf(f.fn)[f.ref] || null;
  }
  // Where the name r of the text u leads, when it is elsewhere than its own line
  // (a name at its own definition leads nowhere else; in a class card, a field
  // where it is declared); else null.
  function leads(r, u) {
    const d = defOf(r, u);
    if (!d || (d.u === u && d.line === r.l && d.field === undefined)) return null;
    if (d.u === u && d.field !== undefined && steps(u).some((s) => s.d === d.field && s.l === r.l)) return null;
    return d;
  }
  // The links the arrows stop at in a text, in its order: its steps (calls, or
  // the fields of a class: k) and the names that lead elsewhere (r), but not the
  // local variables. A step is where its name is written; one whose name is not in
  // the text (an implicit constructor, a call out of a macro) comes after the step
  // before it on its line.
  const stopCache = new Map();
  function stopsOf(u) {
    if (!stopCache.has(u)) {
      const out = [], first = U(u).l, stepAt = new Set();
      steps(u).forEach((s, k) => {
        const off = s.a ? s.a[0] : s.l - first, last = out[k - 1];
        if (s.a) for (let c = 0; c < s.a[2]; c++) stepAt.add(s.a[0] + ":" + (s.a[1] + c));      // ~Node: the call, and not the class
        out.push({ off, col: s.a ? s.a[1] : last && last.off === off ? last.col : -1, k, r: null });
      });
      for (const r of namesOf(u)) {
        if (KINDS[r.kind] !== "local" && !stepAt.has(r.off + ":" + r.col) && leads(r, u)) out.push({ off: r.off, col: r.col, k: null, r });
      }
      out.sort((x, y) => x.off - y.off || x.col - y.col || (x.r ? 1 : 0) - (y.r ? 1 : 0) || x.k - y.k);
      stopCache.set(u, out);
    }
    return stopCache.get(u);
  }
  // Among stops in their order, the first after a place of the text (d = 1), or
  // the last before it (d = -1), if any.
  function stopFrom(stops, off, col, d) {
    const past = (x) => x.off > off || (x.off === off && x.col > col), short = (x) => x.off < off || (x.off === off && x.col < col);
    return d > 0 ? stops.find(past) : stops.filter(short).pop();
  }
  // To the next link (d = 1) or the previous one (d = -1), in the order of the
  // text, from the link marked, or from the line read when it has none. On a
  // name, a way to read: the walk and the time stay. On a step, a move of the walk.
  // Past the first link or the last, nothing moves.
  function item(d) {
    const f = top(), stops = stopsOf(f.fn), r = selectedRef(f), k = r ? null : selectedStep(f);
    const to = r ? stopFrom(stops, r.off, r.col, d)
      : k !== null ? stops[stops.findIndex((x) => x.k === k) + d] : stopFrom(stops, readingIndex(f), -2, d);
    if (!to) { nudge(); return false; }
    if (!to.r) return toStep(to.k);
    reading = { p: cur(), i: to.off, r: to.r };
    markCursor();
    return true;
  }
  // The same from step to step (calls, or the fields of a class), in the order of
  // the walk, the names passed over.
  function step(d) {
    const f = top(), r = selectedRef(f), k = r ? null : selectedStep(f);
    if (k !== null) return k + d >= 0 && k + d < steps(f.fn).length ? toStep(k + d) : (nudge(), false);
    const to = stopFrom(stopsOf(f.fn).filter((x) => !x.r).sort((x, y) => x.k - y.k), r ? r.off : readingIndex(f), r ? r.col : -2, d);
    return to ? toStep(to.k) : (nudge(), false);
  }
  // The cursor of the walk on the step k: a move in time; back to the step at the
  // cursor, the walk stays.
  function toStep(k) {
    const f = top();
    if (k === f.cursor && f.line === null) { reading = null; markCursor(); return true; }
    return commit(change(cur(), at(f, k)));
  }

  // What the call at the cursor runs: the callee, or for a virtual call the method
  // C++ would run, found from the class of the object, or a choice for the reader.
  function resolve(s, f) {
    if (!Array.isArray(s.t)) {
      if (s.s && f.dyn !== null) return { fn: s.t, dyn: f.dyn, sure: f.sure, how: "appel sur l'objet lui-même" };
      if (isConstructor(s.t)) return { fn: s.t, dyn: F[s.t].k, sure: true, how: "constructeur : l'objet est un " + C[F[s.t].k].q };
      const k = F[s.t].k;
      return { fn: s.t, dyn: k === undefined ? null : k, sure: false, how: "" };
    }
    if (s.s && f.dyn !== null && f.sure) {
      for (const c of ancestors(f.dyn)) {
        const a = s.t.find((x) => F[x].k === c);
        if (a !== undefined) {
          return { fn: a, dyn: f.dyn, sure: true, how: (TS ? "appel à choix résolu" : "appel virtuel résolu") + " : l'objet est un " + C[f.dyn].q };
        }
      }
    }
    return { choices: s.t, hint: s.s && f.dyn !== null ? C[f.dyn].q : null };
  }

  // Into the call k (the call at the cursor by default): the cursor of the caller
  // moves to it, in the same move. Its card, if it is open already (left open on
  // another path), comes to the front; else a new card is opened from the front.
  // The openers start from the current state, or from the state S that turn gives.
  function enter(choice, k, S = cur()) {
    const f = get(S.front, S), ss = steps(f.fn);
    if (k === undefined) k = f.cursor;
    const s = ss[k];
    if (!s) { nudge(); return false; }
    if (isData(f.fn)) return openType(f, k, S);
    let r = resolve(s, f);
    if (r.choices) {
      if (choice === undefined) { openChooser(s, r, k, S); return false; }
      const a = r.choices[choice];
      if (a === undefined) return false;
      r = { fn: a, dyn: F[a].k === undefined ? null : F[a].k, sure: true,
            how: (s.i ? "fichier choisi" : TS ? "fonction choisie" : "méthode choisie") + " par le lecteur, parmi " + r.choices.length };
    }
    const caller = k !== f.cursor || f.done || f.line !== null ? at(f, k) : f;   // into it again: no longer walked
    const frames = S.frames.map((g) => (g.id === f.id ? caller : g));
    const open = S.frames.find((g) => g.parent === f.id && g.via === s && g.fn === r.fn);
    if (open) return commit(state(frames, open.id));
    const c = frame(r.fn, { dyn: r.dyn, sure: r.sure, via: s, how: r.how, parent: f.id, instead: S.instead || null });
    return commit(state(frames.concat([c]), c.id));
  }
  function openSelected() {        // Enter: the link marked followed: to the definition of the name, or into the call of the line
    const r = selectedRef(top()), k = selectedStep(top());
    if (r) return follow(r);
    if (k === null) { nudge(); return false; }
    return enter(undefined, k);
  }

  function goToStep(i) {           // a name clicked in the lines: into that call; in a data card, to that field
    const f = top();
    if (!isData(f.fn)) { enter(undefined, i); return; }
    if (i !== f.cursor || f.line !== null) commit(change(cur(), at(f, i)));
    else { reading = null; markCursor(); }
  }

  // ---- the data ----------------------------------------------------------------------------
  // A card opened from the card at the front f, by via (a step, a field of a data
  // card, a name), its caller written as caller; if it is open from there
  // already, it comes to the front, read where it is asked (cursor, line).
  function openCard(f, caller, via, u, extra, S = cur()) {
    const frames = S.frames.map((g) => (g.id === f.id ? caller : g));
    const open = S.frames.find((g) => g.parent === f.id && g.via === via && g.fn === u);
    if (open) {
      let again = extra.cursor !== undefined && extra.cursor !== open.cursor ? at(open, extra.cursor) : open;
      if (extra.line !== undefined && (extra.line !== again.line || again.ref !== null)) again = with_(again, { line: extra.line, ref: null });
      return commit(state(frames.map((g) => (g.id === open.id ? again : g)), open.id));
    }
    const c = frame(u, Object.assign({ via, parent: f.id, instead: S.instead || null }, extra));
    return commit(state(frames.concat([c]), c.id));
  }
  // A name followed, from the card at the front (rule Lien): to the definition of
  // what it names. In the text itself (a local, a name at its own definition),
  // the reading moves to its line; in a class card, to the field named. Else the
  // card of the definition is laid on the card at the front, read at the line of
  // the definition (a class card at the field named; a body at its first call
  // from there), the card at the front read at the name, marked.
  function follow(r, S = cur()) {
    const f = get(S.front, S), d = r && defOf(r, f.fn);
    if (!d) { nudge(); return false; }
    if (d.u === f.fn) {
      const k = d.field !== undefined ? steps(f.fn).findIndex((s) => s.d === d.field) : -1;
      if (k >= 0) { goToStep(k); return true; }
      reading = { p: cur(), i: d.line - U(f.fn).l };
      markCursor();
      return true;
    }
    return openCard(f, with_(f, { line: r.off, ref: r.i }), r, d.u, openedBy(r, d, f.fn), S);
  }
  // Where the card of the definition d is read: its cursor, its line.
  function readAt(d) {
    const ss = steps(d.u);
    let cursor = 0, line = d.line - U(d.u).l;
    if (d.field !== undefined) {
      cursor = Math.max(0, ss.findIndex((s) => s.d === d.field));
      line = null;
    } else if (!isData(d.u) && ss.length) {
      cursor = ss.findIndex((s) => s.l >= d.line);
      if (cursor < 0) cursor = lastStep(d.u);
    }
    return { cursor, line };
  }
  // The card of the definition d, opened by the name r of the text u.
  function openedBy(r, d, u) {
    const extra = Object.assign(readAt(d), { how: nameHow(r) + ", l. " + r.l + " de " + U(u).q });
    return isData(d.u) ? extra : Object.assign(extra, { dyn: F[d.u].k === undefined ? null : F[d.u].k, sure: false });
  }
  // In a data card, Enter on a field whose type is a class of the model: its card.
  const typeOf = (s) => { const y = FD[s.d].y; return y === undefined || !C[y].x ? null : y; };
  function openType(f, k, S) {
    const s = steps(f.fn)[k], fd = FD[s.d];
    if (typeOf(s) === null) { nudge(); return false; }
    return openCard(f, k === f.cursor && f.line === null ? f : at(f, k), s, classUnit(fd.y), { how: "type du champ " + fd.n + " : " + fd.t }, S);
  }
  // From the data card at the front, a function of the slice that assigns
  // (write) or reads its field k: its card, laid on the data card, read at the
  // first line where it does so, its cursor on the first call from there on.
  function openUse(u, k, write, S = cur()) {
    const f = get(S.front, S), s = steps(f.fn)[k];
    if (!isData(f.fn) || !s || !F[u]) { nudge(); return false; }
    const uses = namesOf(u).filter((r) => r.kind === 0 && r.target === s.d);
    const r = uses.find((x) => x.write === write) || uses[0];
    const ss = steps(u);
    let cursor = r ? ss.findIndex((x) => x.l >= r.l) : 0;
    if (cursor < 0) cursor = lastStep(u);
    return openCard(f, k === f.cursor && f.line === null ? f : at(f, k), s, u,
      { cursor, line: r ? r.off : null, dyn: F[u].k === undefined ? null : F[u].k, sure: false,
        how: (write ? WRITES : READS) + s.n + (r ? ", l. " + r.l : "") }, S);
  }
  const WRITES = "écrit ", READS = "lit ";
  // The links of the line read, once each (by where they lead), in the order of
  // the text: the calls of the walk on it, and the names; not those that lead to
  // the line read itself (a name at its own definition). A name assigned
  // anywhere on the line is said written.
  function lineLinks(f) {
    const i = readingIndex(f), no = U(f.fn).l + i, items = [];
    const calls = isData(f.fn) ? [] : steps(f.fn).map((s, k) => ({ s, k })).filter(({ s }) => s.l === no);
    const callCols = new Set(calls.filter(({ s }) => s.a && s.a[0] === i).map(({ s }) => s.a[1]));
    for (const { s, k } of calls) items.push({ col: s.a && s.a[0] === i ? s.a[1] : -1, call: k, key: "appel " + k });
    for (const r of namesOf(f.fn)) {
      if (r.off !== i || callCols.has(r.col)) continue;
      const d = leads(r, f.fn);
      if (!d) continue;
      items.push({ col: r.col, r, key: d.u + ":" + d.line + ":" + (d.field === undefined ? "" : d.field) });
    }
    items.sort((a, b) => a.col - b.col);
    const out = [], byKey = new Map();
    for (const it of items) {
      const was = byKey.get(it.key);
      if (!was) { byKey.set(it.key, it); out.push(it); } else if (it.r && it.r.write && !was.r.write) was.r = it.r;
    }
    return out;
  }
  // On the field read in a class card: the functions of the slice that assign it, then those that read it.
  function fieldUses(f, k = isClass(f.fn) ? selectedStep(f) : null) {
    if (k === null) return [];
    const fd = FD[steps(f.fn)[k].d];
    return (fd.w || []).map((u) => ({ use: u, write: true, k })).concat((fd.r || []).map((u) => ({ use: u, write: false, k })));
  }
  const takeLink = (it, S) => (it.call !== undefined ? enter(undefined, it.call, S) : it.r ? follow(it.r, S) : openUse(it.use, it.k, it.write, S));
  function linkLabel(it) {
    if (it.call !== undefined) {
      const s = steps(top().fn)[it.call];
      return [el("b", {}, s.n), Array.isArray(s.t) ? " — " + severalSay(s) : (F[s.t].m ? " — module " : " — appel de ") + F[s.t].q];
    }
    if (it.r) return [el("b", {}, it.r.name), " — " + nameSays(it.r) + (it.r.write ? " · écrit ici" : "")];
    return [el("b", {}, F[it.use].q), it.write ? " — écrit ce champ" : " — lit ce champ"];
  }
  const linkName = (it) => (it.call !== undefined ? steps(top().fn)[it.call].n : it.r ? it.r.name : F[it.use].q);
  // Shift+Enter: the links of the line read; with several, a choice.
  function openLineLinks() {
    const f = top(), items = lineLinks(f).concat(fieldUses(f));
    if (!items.length) { nudge(); return false; }
    if (items.length === 1) return takeLink(items[0]);
    offer("Liens de la ligne " + (U(f.fn).l + readingIndex(f)), "Choisir où aller (1–9, ↑ ↓ et Entrée ; Échap annule).",
      items.map(linkLabel), items.map(linkName), (i) => takeLink(items[i]));
    return false;
  }

  // ---- from a card to the one beside it ---------------------------------------------------------
  // What the caller of the card f opens just after it (d = 1), or just before it
  // (d = -1), by a link of the same sort, in the order of the text. After a call,
  // the next call; after a name, the next name that opens a card, the calls and the
  // locals passed over; in a class card, after the class of a field, the next field
  // whose type has its card, and after a function that assigns or reads a field, the
  // next one in the list of that field. So the one after, then the one before, is
  // the same card again. As a link of the line ({ call }, { r }, or { use, write, k });
  // null at either end, for the entry, and for a card no link opened.
  function beside(f, d) {
    const p = f.parent === null || f.via === null ? null : get(f.parent);
    if (!p) return null;
    if (isRef(f.via)) {
      const names = stopsOf(p.fn).filter((x) => x.r && defOf(x.r, p.fn).u !== p.fn), j = names.findIndex((x) => x.r === f.via);
      const to = j >= 0 ? names[j + d] : stopFrom(names, f.via.off, f.via.col, d);
      return to ? { r: to.r } : null;
    }
    const ss = steps(p.fn);
    let k = ss.indexOf(f.via);
    if (isData(p.fn) && !isData(f.fn)) {
      const uses = fieldUses(p, k), write = f.how.startsWith(WRITES);
      return uses[uses.findIndex((x) => x.use === f.fn && x.write === write) + d] || null;
    }
    do k += d; while (ss[k] && isData(p.fn) && typeOf(ss[k]) === null);
    return ss[k] ? { call: k } : null;
  }
  // To that card, in one move: the card at the front closed, with the cards opened
  // from it, and the other opened in its place (instead: the card it replaces, and
  // which way), or brought to the front if it is open from there already.
  function turn(d) {
    const S = cur(), f = top(), it = beside(f, d);
    if (!it) { nudge(); return false; }
    const gone = subtree(S, f.id);
    return takeLink(it, Object.freeze({ frames: S.frames.filter((g) => !gone.has(g.id)), front: f.parent, instead: { id: f.id, d } }));
  }
  // The arrow of a card to the one beside it: the line of the link in the caller,
  // what it opens, and the condition of the text on it.
  function besideArrow(f, d) {
    const it = beside(f, d), p = it && get(f.parent), out = [];
    if (!it) return null;
    if (it.use !== undefined) out.push(el("b", {}, F[it.use].q), el("span", { class: "says" }, (it.write ? WRITES : READS) + steps(p.fn)[it.k].n));
    else if (it.r) out.push(el("span", { class: "at" }, "l. " + it.r.l), el("b", {}, it.r.name), el("span", { class: "says" }, nameSays(it.r)));
    else {
      const s = steps(p.fn)[it.call];
      out.push(el("span", { class: "at" }, "l. " + s.l));
      if (isData(p.fn)) out.push(el("b", {}, C[typeOf(s)].q), el("span", { class: "says" }, "type du champ " + s.n));
      else {
        const r = resolve(s, p);
        out.push(el("b", {}, r.choices ? s.n : F[r.fn].q));
        if (r.choices) out.push(el("span", { class: "says" }, severalSay(s)));
        if (s.g) out.push(el("span", { class: "badge guard", title: "condition du texte, non évaluée" }, M.guards[s.g[s.g.length - 1]]));
      }
    }
    const what = it.use !== undefined ? "la fonction" : it.r ? "le nom" : isData(p.fn) ? "le champ" : "l'appel";
    return el("button", { class: "beside " + (d < 0 ? "before" : "after"), type: "button",
      title: what + (d < 0 ? " d'avant" : " d'après") + " dans " + U(p.fn).q + ", à la place de cette carte (Maj+" + (d < 0 ? "↑" : "↓") + ")",
      onclick: (e) => { e.stopPropagation(); command(d < 0 ? "beside up" : "beside down"); } },
      el("span", { class: "arrow" }, d < 0 ? "↑" : "↓"), ...out);
  }

  // ---- the search of a name -------------------------------------------------------------------
  // What can be found: every name the model defines, but the locals. One that has
  // its card: a function, a class, a typedef, an enumeration, a global variable, a
  // macro (u: its unit). One written in the card of another: a field, a constant,
  // a method without a body (u: that card; key: its kind and rank, as names give them).
  let index = null;
  function searchIndex() {
    if (index) return index;
    const out = [], add = (name, sort, u, key, l) => { if (U(u) && U(u).x) out.push({ name, low: name.toLowerCase(), sort, u, key, l }); };
    F.forEach((rec, i) => add(rec.q, said(i) + (rec.o === 2 ? " de l'infrastructure" : rec.o === 1 ? " hors de la tranche" : ""), i, null, rec.l));
    D.forEach(({ rec }, i) => add(rec.q, said(NF + i), NF + i, null, rec.l));
    const inside = (kind, list, name, sort, unit) => list.forEach((x, i) => { if (unit(x) !== undefined) add(name(x), sort(x), unit(x), KINDS.indexOf(kind) + ":" + i, x.l); });
    if (first.has("classe")) {
      inside("field", FD, (x) => C[x.k].q + SEP + x.n, (x) => "champ : " + x.t, (x) => classUnit(x.k));
      inside("method", G, (x) => C[x.k].q + SEP + x.n, () => "méthode déclarée sans corps", (x) => classUnit(x.k));
    }
    if (first.has("énumération")) inside("const", KS, (x) => x.n, (x) => "constante de " + E[x.e].q, (x) => unitOf("énumération", x.e));
    return (index = out);
  }
  // The shortest ways from the entry. By calls: from a card to the ones Enter can
  // open from it, as resolve says; the state of a card counts its class when it is
  // sure, for it decides its virtual calls. A method that no such way reaches (on
  // all of them the class known runs another) is reached all the same, from the
  // nearest of its calls, and its card says so. Then to what those calls do not
  // reach, from the card nearest to the entry that names it, or calls it (a
  // function out of the walk), or is a method of it (a class named nowhere). And
  // for each name (kind and rank), the nearest card where it is written, and where.
  let ways = null;
  function waysFromEntry() {
    if (ways) return ways;
    const called = new Map(), named = new Map(), at = new Map();
    const seen = new Set(), levels = [], others = [], ofMethod = (fn) => (F[fn].k === undefined ? null : F[fn].k);
    const put = (table, c) => { (table[c.far] = table[c.far] || []).push(c); };
    // The cards of a table, by their distance; what they open goes one further.
    const spread = (table) => {
      for (let far = 0; far < table.length; far++) {
        for (const c of table[far] || []) {
          const key = c.fn + (c.sure ? ":" + c.dyn : "");
          if (seen.has(key) || (c.other && called.has(c.fn))) continue;
          seen.add(key);
          if (!called.has(c.fn)) { called.set(c.fn, c); (levels[far] = levels[far] || []).push(c.fn); }
          for (const s of steps(c.fn)) {
            const r = resolve(s, c), to = { far: far + 1, from: c, s };
            if (!r.choices) put(table, Object.assign({ fn: r.fn, dyn: r.dyn, sure: r.sure }, to));
            for (const fn of [].concat(s.t)) {
              if (r.choices) put(table, Object.assign({ fn, dyn: ofMethod(fn), sure: true }, to));
              else if (fn !== r.fn) put(others, Object.assign({ fn, dyn: ofMethod(fn), sure: true, other: true }, to));
            }
          }
        }
      }
    };
    spread([entries.map((fn) => ({ fn, dyn: null, sure: false, far: 0, from: null, s: null }))]);
    spread(others);
    for (let far = 0; far < levels.length; far++) {
      for (const u of levels[far] || []) {
        const reach = (v, by) => {
          if (called.has(v) || named.has(v) || !U(v).x) return;
          named.set(v, { u, by });
          (levels[far + 1] = levels[far + 1] || []).push(v);
        };
        for (const r of namesOf(u)) {
          if (KINDS[r.kind] === "local") continue;
          const key = r.kind + ":" + r.target, d = at.has(key) ? null : defOf(r, u);
          if (!d) continue;
          at.set(key, { u, r });
          reach(d.u, r);
        }
        if (isData(u)) continue;
        for (const s of steps(u)) for (const v of [].concat(s.t)) reach(v, s);
        if (F[u].k !== undefined && first.has("classe")) reach(classUnit(F[u].k), null);
      }
    }
    return (ways = { called, named, at });
  }
  // The way to what is found, as the steps and the names to follow from the entry:
  // [{ u: the card, by: the step or the name that opens it; null for the entry, and
  // for the class of the method before it; other: a method that the class known does
  // not run }]; and where the last one is read (read), if it is not a card that
  // Enter opens. What no way reaches opens alone.
  function wayTo(x) {
    const { called, named, at } = waysFromEntry();
    const toCard = (u) => {
      const out = [];
      while (!called.has(u)) {
        const n = named.get(u);
        if (!n) return null;
        out.unshift({ u, by: n.by });
        u = n.u;
      }
      for (let c = called.get(u); c; c = c.from) out.unshift({ u: c.fn, by: c.s, other: !!c.other });
      return out;
    };
    // Written in the card of another: by its name, from the nearest text that names it.
    const n = x.key && at.get(x.key), other = n && n.u !== x.u;
    const near = toCard(other ? n.u : x.u), cards = !near ? [{ u: x.u, by: null }] : other ? near.concat([{ u: x.u, by: n.r }]) : near;
    const last = cards[cards.length - 1].by;
    if (!x.key) return { cards, read: cards.length === 1 || (last && !isRef(last)) ? null : readAt({ u: x.u, line: x.l }) };
    const [kind, target] = x.key.split(":").map(Number);
    return { cards, read: readAt(defOf({ kind, target }, x.u)) };
  }
  // The cards of a way opened from its first one, in one move: each as Enter opens it,
  // or brought back if it is open from there already; the other cards stay open.
  // The last one at the front, read at the definition asked.
  function openWay({ cards: way, read }) {
    const S = cur();
    let frames = S.frames.slice(), f = frames.find((g) => g.parent === null && g.fn === way[0].u);
    if (!f) { f = frame(way[0].u, {}); frames.push(f); }
    const put = (g) => { frames = frames.map((h) => (h.id === g.id ? g : h)); return g; };
    way.slice(1).forEach(({ u, by }) => {
      let extra;
      if (by === null) extra = { line: isData(u) ? 0 : null, how: !isData(f.fn) && F[f.fn].k !== undefined && classUnit(F[f.fn].k) === u ? "la classe de " + F[f.fn].q : "ouverte par un lien" };
      else if (isRef(by)) {
        if (f.line !== by.off || f.ref !== by.i) f = put(with_(f, { line: by.off, ref: by.i }));
        extra = openedBy(by, defOf(by, f.fn), f.fn);
      } else {
        const k = steps(f.fn).indexOf(by);
        let r = resolve(by, f);
        if (r.choices || r.fn !== u) {
          r = { fn: u, dyn: F[u].k === undefined ? null : F[u].k, sure: true, how: "méthode choisie par la recherche, parmi " + by.t.length
            + (r.choices ? "" : " : un " + C[f.dyn].q + ", l'objet de ce chemin, en exécute une autre") };
        }
        if (k !== f.cursor || f.done || f.line !== null) f = put(at(f, k));
        extra = { dyn: r.dyn, sure: r.sure, how: r.how };
      }
      let c = frames.find((g) => g.parent === f.id && g.via === by && g.fn === u);
      if (!c) { c = frame(u, Object.assign({ via: by, parent: f.id }, extra)); frames.push(c); }
      f = c;
    });
    if (read && (f.cursor !== read.cursor || f.line !== read.line || f.ref !== null)) f = put(with_(at(f, read.cursor), { line: read.line }));
    const next = state(frames, f.id);
    if (signature(next) === signature(S)) { reading = null; render(); return true; }      // there already
    return commit(next);
  }
  // The names that hold every word typed, whatever the case: first those whose
  // own name (without its class) is what is typed, then begins with it, then
  // holds it; the functions of the walk first, then the nearest, then by name.
  function find(text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const { called } = waysFromEntry(), out = [];
    for (const x of searchIndex()) {
      if (!words.every((w) => x.low.includes(w))) continue;
      const own = x.low.slice(x.low.lastIndexOf(!TS ? "::" : x.u < NF && F[x.u].m ? "/" : ".") + 1).replace(/^:/, "");
      const rank = Math.max(...words.map((w) => (own === w || x.low === w ? 0 : own.startsWith(w) ? 1 : own.includes(w) ? 2 : 3)));
      out.push({ x, rank, off: x.key || !called.has(x.u) ? 1 : 0, far: called.has(x.u) ? called.get(x.u).far : Infinity });
    }
    return out.sort((a, b) => a.rank - b.rank || a.off - b.off || (a.far === b.far ? 0 : a.far - b.far)
      || (a.x.name < b.x.name ? -1 : a.x.name > b.x.name ? 1 : a.x.l - b.x.l)).map((o) => o.x);
  }
  // The panel: what is typed, the names found (SHOWN at most), the way to the one selected.
  const SHOWN = 60;
  let searching = null;            // { found, at: the one selected } while the panel is open
  function openSearch(text = "") {
    stop();
    const input = el("input", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": "une partie du nom", placeholder: "une partie du nom, ou plusieurs" });
    $("search").replaceChildren(el("h2", {}, "Chercher un nom"), input, el("p", { class: "note" }), el("ol", {}), el("p", { class: "path" }));
    $("search").hidden = false;
    searching = { found: [], at: 0 };
    input.addEventListener("input", () => showFound(input.value));
    input.value = text;
    showFound(text);
    input.focus();
  }
  function closeSearch() { searching = null; $("search").hidden = true; $("search").replaceChildren(); }
  function showFound(text) {
    const found = find(text), box = $("search"), n = found.length;
    searching = { found: found.slice(0, SHOWN), at: 0 };
    box.querySelector(".note").textContent = !text.trim()
      ? (TS ? "Modules, fonctions, classes, champs, types, constantes, variables des modules. Entrée" : "Fonctions, classes, champs, types, constantes, macros, variables globales. Entrée") + " ouvre les cartes du plus court chemin depuis " + entries.map((u) => F[u].q).join(", ") + " ; Échap ferme."
      : n === 0 ? "Aucun nom du modèle ne contient « " + text.trim() + " »."
        : n + (n > 1 ? " noms" : " nom") + (n > SHOWN ? ", les " + SHOWN + " premiers" : "") + " : ↑ ↓ et Entrée, ou un clic.";
    box.querySelector("ol").replaceChildren(...searching.found.map((x, i) => {
      const way = wayTo(x).cards;
      return el("li", { onclick: () => takeFound(i) }, el("b", {}, x.name),
        el("span", { class: "sort" }, x.sort + (M.files && U(x.u).f !== undefined ? " · " + M.files[U(x.u).f] + ", l. " + x.l : "")),
        el("span", { class: "cards" }, way.length > 1 ? way.length + " cartes" : entries.includes(way[0].u) ? "1 carte" : "seule"));
    }));
    selectFound(0);
  }
  function selectFound(i) {
    const items = [...$("search").querySelectorAll("li")];
    if (items.length) searching.at = (i + items.length) % items.length;
    items.forEach((li, j) => li.classList.toggle("selected", j === searching.at));
    if (items.length) items[searching.at].scrollIntoView({ block: "nearest" });
    const x = searching.found[searching.at], way = x && wayTo(x).cards;
    $("search").querySelector(".path").textContent = way ? way.map(({ u }) => U(u).q).join(" › ") : "";
  }
  function takeFound(i) {
    const x = searching.found[i];
    if (!x) { nudge(); return false; }
    closeSearch();
    return openWay(wayTo(x));
  }

  // ---- the pile of the front, as names: what the address of the page says ---------------------
  // A unit is named by its qualified name when it has it alone, else with its file, else by its identifier.
  let named = null;
  function namesOfUnits() {
    if (named) return named;
    const all = new Map(), put = (name, u) => { const l = all.get(name); if (!l) all.set(name, [u]); else if (!l.includes(u)) l.push(u); };
    for (let u = 0; u < NF + D.length; u++) { put(U(u).q, u); if (M.files) put(M.files[U(u).f] + "#" + U(u).q, u); }
    return (named = all);
  }
  const alone = (name) => { const l = namesOfUnits().get(name); return !!l && l.length === 1; };
  const nameOfUnit = (u) => { const q = U(u).q, there = M.files && M.files[U(u).f] + "#" + q; return alone(q) ? q : there && alone(there) ? there : ids[u]; };
  // The units that a name of an address may mean: an identifier, a qualified name, or the end of one.
  function unitsNamed(name) {
    if (unitById.has(name)) return [unitById.get(name)];
    const l = namesOfUnits().get(name);
    if (l) return l;
    const out = [];
    for (let u = 0; u < NF + D.length; u++) if (U(u).q.endsWith(SEP + name)) out.push(u);
    return out;
  }
  const stack = () => pile().map((f) => nameOfUnit(f.fn));
  // The pile of an address opened, on a table with nothing else: each card from the one before, by the first
  // call that runs it, else by the first name that leads to it, else laid on it all the same. One name alone:
  // by its shortest way from the entry. Returns what stopped it: { absent: name }, { several: name }, or null.
  function openStack(list) {
    const way = [];
    let stopped = null;
    for (const name of list) {
      const us = unitsNamed(name), p = way.length ? way[way.length - 1].u : null;
      const by = (u) => (p === null ? null : (!isData(p) && steps(p).find((s) => [].concat(s.t).includes(u))) || namesOf(p).find((r) => { const d = defOf(r, p); return d && d.u === u; }) || null);
      const u = us.length === 1 ? us[0] : us.find((x) => by(x) !== null);
      if (u === undefined) { stopped = us.length ? { several: name } : { absent: name }; break; }
      way.push({ u, by: by(u) });
    }
    if (way.length) {
      const to = list.length === 1 ? wayTo({ u: way[0].u, key: null, l: U(way[0].u).l }) : { cards: way, read: null };
      const there = pile();
      if (times.length === 1 && cur().frames.length === there.length && there.length === to.cards.length
        && there.every((f, i) => f.fn === to.cards[i].u && (i === 0 || (f.via || null) === (to.cards[i].by || null)))) return stopped;      // it is the one shown
      const f = frame(to.cards[0].u, {});
      times = [state([f], f.id)];
      now = 0;
      heaps.clear();
      heapOf.clear();
      heaps.set(0, firstHeap());
      if (to.cards.length > 1 || to.read) openWay(to); else render();
      times = [cur()];
      now = 0;
      render();
    }
    return stopped;
  }

  // ---- playing the walk by itself ----------------------------------------------------------
  let playing = null;
  let depthLimit = 3;
  const SPEED = 450;
  function onPile(fn) { return pile().some((f) => f.fn === fn); }
  function tick() {
    if (isData(top().fn)) { stop(); return; }        // the walk never enters the data, and stops on them
    const p = pile(), f = top(), s = steps(f.fn)[f.cursor];
    if (s && !f.done && p.length - 1 < depthLimit) {
      const r = resolve(s, f);
      if (r.choices) { stop(); openChooser(s, r, f.cursor); return; }
      if (!onPile(r.fn) && steps(r.fn).length) { enter(); return; }
    }
    if (p.length === 1 && f.cursor >= lastStep(f.fn)) { stop(); return; }
    next();
  }
  function play() { if (!playing) { playing = setInterval(tick, SPEED); render(); } }
  function stop() { if (playing) { clearInterval(playing); playing = null; render(); } }
  function toggle() { if (playing) stop(); else play(); }

  // ---- drawing -----------------------------------------------------------------------------
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") e.className = v;
      else if (k === "onclick") e.addEventListener("click", v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null && k !== false) e.append(k);
    return e;
  }
  function nudge() {
    const s = $("stage");
    s.classList.remove("nudge");
    void s.offsetWidth;
    s.classList.add("nudge");
  }
  const why = (fn, full) => (U(fn).c ? el("div", { class: "why" }, full ? U(fn).c : firstSentence(U(fn).c)) : null);
  // The comment that goes with a card, as a post-it stuck at its top, always in
  // sight; nothing when it has none. Below it, the one of another declaration (c2), under
  // the name of its file, when each says something of its own.
  const unfolded = new Set((restored && saved.unfolded) || []);      // the cards whose comment is unfolded
  const scrolls = new Map(restored && saved.scrolls ? saved.scrolls.map(([id, y, x]) => [id, [y, x]]) : []);       // where the lines of a card were, on the table read back
  function whyNote(f) {
    if (!U(f.fn).c) return null;
    const more = el("button", { class: "more", type: "button", onclick: (e) => {
      e.stopPropagation();
      e.currentTarget.blur();
      if (!unfolded.delete(f.id)) unfolded.add(f.id);
      foldNote(e.currentTarget.closest(".card"));
    } });
    const { c, c2 } = U(f.fn), path = c2 && M.files[c2[1]];
    const note = el("div", { class: "postit" }, el("div", { class: "text" }, ...laidOut(c.split("\n")),
      ...(c2 ? [el("div", { class: "from", title: path }, "autre déclaration, " + path.split("/").pop() + ", l. " + c2[2]), ...laidOut(c2[0].split("\n"))] : [])), more);
    note.dataset.id = f.id;
    return note;
  }
  // A comment of more than SHORT lines, as wide as its post-it is, shows its first
  // lines and says there are more; so does one that does not fit in its card.
  const SHORT = 7;
  function foldNote(card) {
    const note = card.querySelector(".postit");
    if (!note) return;
    const text = note.querySelector(".text"), open = unfolded.has(Number(note.dataset.id));
    note.classList.remove("long", "open");
    const line = parseFloat(getComputedStyle(text).lineHeight);
    const long = text.scrollHeight > SHORT * line + 6 || text.scrollHeight > text.clientHeight + 1;
    note.classList.toggle("long", long);
    note.classList.toggle("open", long && open);
    const under = long && !open && [...text.querySelectorAll(".fresh, .before")].some((x) => x.offsetTop + x.offsetHeight > text.offsetTop + text.clientHeight + 2);
    note.querySelector(".more").textContent = open ? "▴ réduire" : "▾ tout le commentaire" + (under ? ", changé plus bas" : "");
    card.dataset.noted = String(card.offsetWidth);
  }

  // ---- the layout of a comment ------------------------------------------------------------------
  // The lines of a comment were cut to the width of the source: they are joined, and
  // cut again to the width they are shown in. A cut that was meant is kept: an empty
  // line (or a gap: null), an item of a list, a tag (@param), and a line left short:
  // the first word of the next one would have fitted well within the longest line of
  // prose of the comment, its tags apart, and it is not the middle of a sentence (of more
  // than three words: a title is not joined to what it is the title of). A line that says something by its shape is kept as it is (code): aligned
  // by spaces, set in, or that reads as code. No word is added, lost or moved.
  const TAG = /^\s*[@\\](?:t?param|returns?|retval|brief|details|remarks?|note|see|sa|warning|todo|throws?|exception|pre|post|invariant|par|bug|deprecated|since|author|date|file|class|struct|fn|ingroup|defgroup|addtogroup|name|test|example)\b(?:\[[a-z, ]*\])?/;
  const ITEM = /^\s*(?:[-*+•–]|\d+[.)]|\([a-z0-9]\))\s+\S/;
  const ALIGNED = /\S(?:\t| {3,})\S/, SET_IN = /^(?:\t| {3,})/;
  const CODE = /[)\]\w"'];$|^[^"'`]*[{}]$|^\s*#\s*(?:if|ifdef|ifndef|else|endif|define|include|undef|pragma)\b/;
  const WORDS = /(?:^|\s)[a-z]{2,} [a-z]{2,} [a-z]{2,}(?=[\s,.;:]|$)/;        // three words in a row: a sentence, not code
  const readsAsCode = (t) => CODE.test(t) && !WORDS.test(t.replace(/"[^"]*"/g, "")) && (!/;$/.test(t) || /[=()[\]<>]|^\s*(?:return|break|continue|goto)\b/.test(t));
  function layout(lines) {
    const out = [], said = lines.filter((t) => t && t.trim()), set = Math.min(...said.map((t) => /^\s*/.exec(t)[0].length));
    const plain = (t) => !readsAsCode(t) && (TAG.test(t) || !ALIGNED.test(t));
    const prose = said.filter((t) => plain(t) && !TAG.test(t)), longest = Math.max(0, ...(prose.length ? prose : said).map((t) => t.trim().length));
    let last = null, gap = false, before = "";             // the block being written, if the next line may go on with it
    for (const raw of lines) {
      if (raw === null || !raw.trim()) { last = null; gap = out.length > 0; continue; }
      const t = raw.slice(set).trimEnd(), word = /\S+/.exec(t)[0], open = last && last.kind !== "code";
      const block = (kind, text, more) => { last = Object.assign({ kind, text, gap }, more); out.push(last); gap = false; before = t; };
      if (TAG.test(t)) block("tagged", t.trim());
      else if (ITEM.test(t) && !ALIGNED.test(t)) block("item", t.trim(), { deep: /^\s{2,}/.test(t) });
      else if (!plain(t) || (SET_IN.test(t) && !(open && last.kind !== "p"))) {
        if (last && last.kind === "code") last.text += "\n" + t;
        else block("code", t);
      } else if (open && ((!/[.:;!?]$/.test(before) && /\S+\s+\S+\s+\S+\s+\S/.test(before) && /^[a-zà-ÿ]+,?(?:\s|$)/.test(t.trim())) || before.trim().length + 1 + word.length > 0.8 * longest || (last.kind !== "p" && /^\s{2,}/.test(t)))) {
        last.text += " " + t.trim();
        before = t;
      } else block("p", t.trim());
    }
    for (const b of out) {                                  // the lines kept, set out by what they all have
      if (b.kind !== "code") continue;
      const ls = b.text.split("\n"), k = Math.min(...ls.map((t) => /^\s*/.exec(t)[0].length));
      b.text = ls.map((t) => t.slice(k)).join("\n");
    }
    return out;
  }
  const laidOut = (lines) => layout(lines).map((b) => {
    const cls = "said " + b.kind + (b.gap ? " gap" : "") + (b.deep ? " deep" : ""), tag = b.kind === "tagged" ? TAG.exec(b.text)[0] : "";
    return el(b.kind === "code" ? "code" : "p", { class: cls }, tag ? el("span", { class: "tag" }, tag) : null, b.text.slice(tag.length));
  });
  const progress = (f) => {
    const n = steps(f.fn).length;
    return n ? (f.cursor + (f.done ? 1 : 0)) / n : 1;
  };
  const progressText = (f) => {
    const n = steps(f.fn).length;
    if (isData(f.fn)) return !isClass(f.fn) ? "" : n === 0 ? "aucun champ" : "champ " + (f.cursor + 1) + " sur " + n;
    return n === 0 ? "aucun pas" : "pas " + (f.cursor + 1) + " sur " + n;
  };

  function render() {
    drawHeader();
    $("bubbles").textContent = bubbles ? "commentaires en bulles" : "commentaires dans le code";
    $("bubbles").setAttribute("aria-pressed", bubbles ? "true" : "false");
    renderPile();
    renderState();
    renderTrail();
    tendDraw();
    if (hooks.changed) hooks.changed();
  }
  // The name of the project and its version, and what the model holds.
  function drawHeader() {
    const s = M.source, name = s.project || s.describe || "", title = [name, s.version].filter(Boolean).join(" · ");
    if ($("project").textContent !== title) $("project").textContent = title;
    $("project").title = ["départ : " + entries.map((u) => F[u].q).join(", "), s.date || "",
      s.functions - (s.modules || 0) - (s.pages || 0) + " fonctions atteintes" + (s.modules ? ", dans " + s.modules + " modules" : "") + ", dont " + s.with_pourquoi + " avec un commentaire qui dise à quoi elles servent",
      TS ? F.filter((r) => !r.m).length + " fonctions, " + F.filter((r) => r.m === 1).length + " modules, " + C.length + " classes et interfaces, " + T.length + " types, " + E.length + " énumérations, " + V.length + " variables de module"
        : F.length + " fonctions, " + C.length + " classes, " + T.length + " typedefs, " + E.length + " énumérations, " + V.length + " variables globales, " + X.length + " macros"].filter(Boolean).join("\n");
  }

  // ---- the table: the cards, in piles -------------------------------------------------------
  // Every card open lies on the table, in piles the reader arranges. A pile is a
  // heap of cards, the last put on it on top. A card opened is laid on the card it
  // is opened from, in its pile; the card at the front comes on top of its pile,
  // and its pile over the others. Dragging a card by its band moves that card
  // alone, out of its pile (the cards above it close up); with shift, or when it
  // lies alone, its whole pile. Let go on the top band of the pile it came out of,
  // it goes back to its place there; no other pile takes it: a pile is not made by
  // hand. Where the cards lie is not a move of the
  // walk: the piles are kept by the identity of the cards, apart from the time
  // line, so going back in time finds the cards where they were.
  //
  // In a pile, a card lies over the one below, shifted a little right and down,
  // so that the top band of every card below stays in sight. Only the last
  // VISIBLE cards of a pile are shown: the deeper ones are kept, hidden, under the
  // deepest card shown, whose paper edges and band say how many there are. A card
  // covered by another comes up whole while the pointer rests on its top band;
  // a click on a card brings it to the front. The cross of a card closes it, with
  // the cards opened from it. The cards are kept from one move to the next, so a
  // card is found again as it was left. A new card is brought in from the right
  // (BRING ms), a card closed taken away there.
  //
  // The thread of Ariane: the card at the front has a green edge, the card it was
  // opened from a lighter one, and so on to the entry, each lighter; the cards of
  // the other paths have none.
  // The table is drawn at a scale (zoom, --z in the styles); what is measured here follows it.
  let zoom = savedZoom();
  let DX, DY;                      // the shift of a card on the one below
  const VISIBLE = 5;               // the cards of a pile shown, the top one included
  const EDGES = 3;                 // the paper edges of the hidden cards: the most drawn, and their step
  let EDGE, MARGIN;                // room kept up and left for those edges
  function scale() {
    DX = Math.round(16 * zoom); DY = Math.round(34 * zoom); EDGE = Math.max(2, Math.round(4 * zoom)); MARGIN = EDGE * EDGES;
    document.querySelector("main").style.setProperty("--z", String(zoom));
    $("zoom").textContent = Math.round(100 * zoom) + " %";
  }
  scale();
  const BRING = 650, TAKE = 380, TURN = 300;   // ms to bring a card in from the right, to take one away, to slide one off its neighbour
  const cards = new Map();         // frame id -> { id, frame, el }: one card for each card open
  // The piles: id -> { left, top, w, h (null: the width of the table), z, order:
  // the ids of the cards put on it, from the bottom, from: the pile its first card
  // came out of, or null }; and the pile of each card. A card out of a pile keeps
  // its place in the order of that pile, though it lies in another.
  const heaps = new Map(), heapOf = new Map();
  let nextHeap = 1;
  const firstHeap = () => ({ left: MARGIN, top: MARGIN, w: null, h: null, z: 0, order: [], from: null });
  heaps.set(0, firstHeap());
  // The cards open that lie in a pile, from the bottom.
  const lying = (id) => { const live = framesOf(cur()); return heaps.get(id).order.filter((x) => live.has(x) && heapOf.get(x) === id); };
  // The trail is a window of the table too: in its place below the first pile
  // (left null) until its band drags it; over the piles or under them, as they
  // were brought up (its z among theirs).
  const trailBox = { left: null, top: null, w: null, z: -1 };
  let drawn = [];                  // the piles drawn: { id, ids (the cards open, from the bottom), first (the deepest shown) }
  // The pile drawn a pile came out of; if it is no longer on the table, the one that came out of.
  function homeOf(id) {
    let h = heaps.get(id);
    while (h && h.from !== null) {
      const q = drawn.find((x) => x.id === h.from);
      if (q) return q;
      h = heaps.get(h.from);
    }
    return null;
  }
  // The table larger or smaller: what lies on it keeps its place, from its top left corner.
  function setZoom(z) {
    z = Math.min(ZOOMS[ZOOMS.length - 1], Math.max(ZOOMS[0], Math.round(100 * z) / 100));
    if (z === zoom) return;
    rescale(z / zoom);
    zoom = z;
    try { localStorage.setItem("ariane.zoom", String(z)); } catch (e) { /* private mode */ }
    scale();
    for (const h of heaps.values()) if (h.first) { h.left = MARGIN; h.top = MARGIN; }
    measureColumns();
    render();
  }
  const zoomStep = (d) => setZoom(d > 0 ? ZOOMS.find((z) => z > zoom + 0.001) || zoom : [...ZOOMS].reverse().find((z) => z < zoom - 0.001) || zoom);
  function rescale(k, margin = MARGIN) {
    const by = (x) => (x === null ? null : Math.round(x * k));
    for (const h of [...heaps.values(), trailBox]) { h.first = h.left === margin && h.top === margin; for (const p of ["left", "top", "w", "h"]) if (h[p] !== undefined) h[p] = by(h[p]); }
  }
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The edge of a card at distance d from the front on its path: green, lighter
  // and thinner as d grows, never quite gone.
  const GREEN = "30, 150, 80";
  const threadEdge = (d) => `${[3, 2.5, 2, 2, 1.5][d] || 1.5}px solid rgba(${GREEN}, ${[1, 0.62, 0.42, 0.3, 0.22][d] || 0.16})`;
  // A card is as wide as COLUMNS columns of code with their line numbers, or as
  // the table when it is narrower: measured in the font of the lines, once the
  // page is laid out. A page loaded hidden (in a frame not shown) measures
  // nothing: it measures again when the table takes a size.
  const COLUMNS = 120;
  function measureColumns() {
    const probe = el("pre", { class: "measure" }, "0".repeat(COLUMNS));
    document.querySelector("main").append(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    const v = Math.ceil(w + 110 * zoom) + "px";
    if (w > 0 && $("pile").style.getPropertyValue("--card-w") !== v) $("pile").style.setProperty("--card-w", v);
  }
  measureColumns();
  watch(measureColumns).observe($("pile"));

  // The piles kept up to date with the cards open: a card new on the table goes
  // on the pile of the card it was opened from, or takes the place of the card it
  // was opened instead of; the front on top of its pile, and
  // its pile over the others (the z of the piles kept 0..n-1, in their order).
  function arrange() {
    const S = cur();
    for (const f of S.frames) {
      if (heapOf.has(f.id) && heaps.has(heapOf.get(f.id))) continue;
      const old = f.instead ? heapOf.get(f.instead.id) : undefined;
      if (old !== undefined && heaps.has(old)) {       // the place of the card it replaces, in every order that keeps it
        for (const h of heaps.values()) {
          const i = h.order.indexOf(f.instead.id);
          if (i >= 0) h.order.splice(i + 1, 0, f.id);
        }
        heapOf.set(f.id, old);
        continue;
      }
      const hp = f.parent === null ? undefined : heapOf.get(f.parent);
      const h = hp !== undefined && heaps.has(hp) ? hp : 0;
      if (!heaps.has(h)) heaps.set(h, firstHeap());
      heaps.get(h).order.push(f.id);
      heapOf.set(f.id, h);
    }
    const hf = heaps.get(heapOf.get(S.front));
    if (hf.order[hf.order.length - 1] !== S.front) hf.order = hf.order.filter((x) => x !== S.front).concat([S.front]);
    // The pile of a new front comes over the others; the trail, if it was over
    // them all, stays there (one clicks it to move in time), until a press on a card.
    if (raisedFor !== S.front) {
      const up = onTop(trailBox);
      raise(hf);
      if (up) raise(trailBox);
      raisedFor = S.front;
    }
  }
  let raisedFor = null;            // the front whose pile was last brought over the others
  function raise(h) {
    h.z = Infinity;
    [...heaps.values(), trailBox].sort((a, b) => a.z - b.z).forEach((x, i) => { x.z = i; });
  }
  const onTop = (h) => h.z === heaps.size;     // the z run from 0 to the number of piles, the trail counted

  function makeCard(f) {
    const c = { id: f.id, frame: null, el: el("div", { class: "card" }) };
    let timer = null;
    const stopIt = (e) => { e.preventDefault(); e.stopPropagation(); };
    // A click on a card brings it to the front; on the name of a call in it, also
    // into that call. The card at the front works as it is.
    c.el.addEventListener("click", (e) => {
      if (dragged) { stopIt(e); return; }
      if (e.target.closest(".close") || c.id === cur().front) return;
      stopIt(e);
      clearTimeout(timer);
      const link = c.el.classList.contains("covered") ? null : e.target.closest("a.call, a.name");
      stop();
      focus(c.id);
      if (link && link.classList.contains("name")) follow(namesOf(top().fn)[Number(link.dataset.r)]);
      else if (link) goToStep(Number(link.dataset.k));
    }, true);
    // Peek: the pointer resting on the top band of a covered card brings it up whole.
    const peekable = () => c.el.classList.contains("covered") && !c.el.classList.contains("buried");
    c.el.addEventListener("mouseover", (e) => {
      if (!peekable() || !e.target.closest(".title") || timer || drag) return;
      timer = setTimeout(() => { if (peekable()) c.el.classList.add("peek"); }, 250);
    });
    c.el.addEventListener("mouseout", (e) => {
      const to = e.relatedTarget;
      if (to && to.closest && to.closest(".title") && c.el.contains(to)) return;
      clearTimeout(timer);
      timer = null;
      c.el.classList.remove("peek");
    });
    sized.observe(c.el);
    return c;
  }

  let tableReady = false;
  function renderPile() {
    const S = cur(), live = framesOf(S), box = $("pile");
    if (!tableReady) { box.replaceChildren(); tableReady = true; }      // the word of the loading, if any
    // From a card to the one beside it, and back in time: the one left slides away over the other.
    const front = live.get(S.front);
    let turned = false;
    for (const [id, c] of cards) {
      if (live.has(id)) continue;
      cards.delete(id);
      const to = front.instead, was = c.frame.instead;
      const d = to && to.id === id ? to.d : was && was.id === front.id ? -was.d : 0;
      if (d) turned = true;
      if (to && to.id === id) {                      // the place of the one it replaces, even if it was opened before, elsewhere
        for (const h of heaps.values()) h.order = h.order.filter((x) => x !== front.id);
        heapOf.delete(front.id);
      }
      takeAway(c.el, d);
    }
    arrange();
    const thread = new Map();                       // card -> its distance to the front, on the path of the front
    pathOf(S).slice().reverse().forEach((f, d) => thread.set(f.id, d));
    const rank = new Map(S.frames.map((f, i) => [f.id, i]));
    drawn = [];
    for (const id of [...heaps.keys()].sort((a, b) => a - b)) {
      const ids = lying(id);
      if (ids.length) drawn.push({ id, ids, first: Math.max(0, ids.length - VISIBLE) });
    }
    const q0 = drawn.find((q) => q.id === 0);
    const shown0 = q0 ? q0.ids.length - q0.first : 1;
    box.style.height = "calc(var(--card-h) + " + (MARGIN + (shown0 - 1) * DY) + "px)";
    box.style.setProperty("--shift", MARGIN + (shown0 - 1) * DX + "px");
    let arrived = null;
    drawn.forEach((q, k) => {
      q.ids.forEach((id, j) => {
        const f = live.get(id);
        let c = cards.get(id), isNew = false;
        if (!c) { c = makeCard(f); cards.set(id, c); box.append(c.el); isNew = true; }
        if (c.frame !== f) { fill(c.el, f); c.frame = f; }
        markLines(c.el, f, id === S.front);
        // The post-it of the line read, on the card at the front; on a card that
        // was at the front, the comments of its line alone again.
        if (id === S.front || c.atFront !== (id === S.front)) {
          c.atFront = id === S.front;
          const pre = c.el.querySelector("pre");
          if (pre && pre.isConnected) showNote(pre, f.fn, pre.querySelector(".ln.cur"));
        }
        const cls = c.el.classList, last = j === q.ids.length - 1;
        c.el.dataset.pile = String(k);
        c.el.dataset.at = String(rank.get(id));        // its rank on the table, in the order of opening
        cls.toggle("side", heaps.get(q.id).w !== null);
        cls.toggle("buried", j < q.first);
        cls.toggle("under", id !== S.front);
        cls.toggle("covered", !last);
        cls.toggle("top", id === S.front);
        cls.toggle("root", f.parent === null && subtree(S, id).size === S.frames.length);      // the only one opened from none: not closed
        cls.toggle("data", isData(f.fn));
        if (last) cls.remove("peek");
        const d = thread.get(id);
        c.el.style.outline = d === undefined ? "" : threadEdge(d);
        c.el.dataset.thread = d === undefined ? "" : String(d);
        c.el.title = id === S.front ? "" : "amener cette carte au front";
        // The deepest card shown in a pile carries the hidden ones: their edges, their number, their names.
        const hidden = j === q.first ? q.first : 0;
        cls.toggle("on-hidden", hidden > 0);
        c.el.style.setProperty("--edges", edges(Math.min(hidden, EDGES)));
        const mark = c.el.querySelector(".hidden-below");
        mark.textContent = hidden ? "+ " + hidden + (hidden > 1 ? " cartes dessous" : " carte dessous") : "";
        mark.title = hidden ? "Dessous, de la plus profonde : " + q.ids.slice(0, q.first).map((x) => U(live.get(x).fn).q).join(" › ") : "";
        c.el.querySelector(".title").title = "glisser : déplacer cette carte seule (Maj : toute sa pile) ; "
          + "la ramener sur la bande de la pile d'où elle vient l'y remet à sa place";
        const close = c.el.querySelector(".close"), opened = subtree(S, id).size - 1;
        const backTo = f.parent === null || f.via === null ? "" : isRef(f.via) ? ", sur la ligne qui la nomme"
          : isData(get(f.parent).fn) ? ", sur le champ" : ", sur la ligne de l'appel";
        close.title = "Fermer cette carte" + (opened ? " et les " + opened + " cartes ouvertes depuis elle" : "")
          + (thread.has(id) && f.parent !== null ? " : revenir à " + U(get(f.parent).fn).q + backTo + (id === S.front ? " (Échap)" : "") : "");
        if (isNew && id === S.front && f.parent !== null) arrived = c.el;
      });
    });
    placeCards();
    if (arrived && !turned) arrive(arrived);
  }

  // Where every card lies: its pile's place, shifted by its rank among those shown. A card moves there, but a
  // new one, which is there at once: what is under the pointer is what a second click finds.
  function placeCards() {
    const fresh = [];
    for (const q of drawn) {
      const h = heaps.get(q.id);
      q.ids.forEach((id, j) => {
        const c = cards.get(id);
        if (!c) return;
        const r = Math.max(0, j - q.first);
        if (!c.placed) { c.placed = true; c.el.style.transition = "none"; fresh.push(c.el); }
        c.el.style.left = h.left + r * DX + "px";
        c.el.style.top = h.top + r * DY + "px";
        c.el.style.zIndex = String(10 + 1000 * h.z + j);
        c.el.style.width = h.w !== null ? h.w + "px" : "";
        c.el.style.height = h.h !== null ? h.h + "px" : "";
      });
    }
    if (fresh.length) { void $("pile").offsetWidth; for (const x of fresh) x.style.transition = ""; }
    placeTrail();
  }
  function placeTrail() {
    const t = $("trail"), placed = trailBox.left !== null;
    t.classList.toggle("placed", placed);
    t.style.zIndex = String(Math.max(1, 10 + 1000 * trailBox.z));
    t.style.left = placed ? trailBox.left + "px" : "";
    t.style.top = placed ? trailBox.top + "px" : "";
    t.style.width = placed && trailBox.w !== null ? trailBox.w + "px" : "";
  }

  // The top card of a pile apart resized by its corner: the whole pile takes that size.
  const sized = watch((entries) => {
    let changed = false;
    for (const { target } of entries) {
      if (!target.classList.contains("side") || target.classList.contains("covered") || !target.isConnected) continue;
      const q = drawn[Number(target.dataset.pile)], h = q && heaps.get(q.id);
      if (!h || h.w === null) continue;
      const w = target.offsetWidth, hh = target.offsetHeight;
      if (Math.abs(w - h.w) > 1 || Math.abs(hh - h.h) > 1) { h.w = w; h.h = hh; changed = true; }
    }
    if (changed) placeCards();
  });

  // R: one pile again, where it was at the start: the cards of the other paths
  // below, in the order of opening, then the path of the front, the front on top.
  function tidy() {
    const S = cur(), path = pathOf(S), on = new Set(path.map((f) => f.id));
    heaps.clear();
    heapOf.clear();
    nextHeap = 1;
    raisedFor = null;
    Object.assign(trailBox, { left: null, top: null, w: null });
    const h = firstHeap();
    h.order = S.frames.filter((f) => !on.has(f.id)).concat(path).map((f) => f.id);
    heaps.set(0, h);
    h.order.forEach((id) => heapOf.set(id, 0));
    render();
  }

  // The paper edges of k hidden cards, up and left of the card that carries them.
  function edges(k) {
    const out = [];
    for (let e = 1; e <= k; e++) {
      out.push(`-${e * EDGE}px -${e * EDGE}px 0 -1px var(--card)`, `-${e * EDGE}px -${e * EDGE}px 0 0 #aeaeb8`);
    }
    return out.length ? out.join(", ") : "0 0 transparent";
  }

  // A new card on top is brought in from the right, as by a hand: from beyond the
  // right edge of the window, lifted (a little larger, tilted, its shadow wide),
  // it slides over the pile, slowing down, and is put down in its place.
  const LIFTED = "0 26px 60px rgba(0,0,0,0.30)", LAID = "0 10px 30px rgba(0,0,0,0.22)";
  function arrive(card) {
    if (reduced()) return;
    const dx = window.innerWidth - card.getBoundingClientRect().left + 40;
    card.animate([
      { transform: `translateX(${dx}px) rotate(2.5deg) scale(1.03)`, boxShadow: LIFTED,
        easing: "cubic-bezier(0.25, 0.7, 0.3, 1)" },
      { offset: 0.8, transform: "translateX(0) rotate(0deg) scale(1.015)", boxShadow: LIFTED, easing: "ease-in" },
      { transform: "none", boxShadow: LAID },
    ], { duration: BRING });
  }

  // A card closed is taken away to the right, lifted first, then gone. Left for the
  // one after (d = 1) or before (d = -1), it slides up, or down, over the card that
  // takes its place, at once in sight and at work under it.
  function takeAway(card, d) {
    card.querySelectorAll("pre").forEach((pre) => resized.unobserve(pre));
    sized.unobserve(card);
    card.classList.add("leaving");
    card.classList.remove("top");                   // the card on top is the one that stays
    if (reduced()) { card.remove(); return; }
    if (d) {
      card.style.zIndex = String(Number(card.style.zIndex) + 1);
      card.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-d * 40}%)`, opacity: 0 }],
        { duration: TURN, easing: "ease-in", fill: "forwards" }).finished.then(() => card.remove(), () => card.remove());
      return;
    }
    const dx = window.innerWidth - card.getBoundingClientRect().left + 40;
    card.animate([
      { transform: "none", boxShadow: LAID, easing: "ease-out" },
      { offset: 0.2, transform: "scale(1.015)", boxShadow: LIFTED, easing: "cubic-bezier(0.6, 0, 0.8, 0.4)" },
      { transform: `translateX(${dx}px) rotate(2.5deg) scale(1.03)`, boxShadow: LIFTED },
    ], { duration: TAKE, fill: "forwards" }).finished.then(() => card.remove(), () => card.remove());
  }

  function barFill(x) {
    const d = el("div", {});
    d.style.width = (100 * x).toFixed(1) + "%";
    return d;
  }

  // A card, whole: its title band (the function, the line where it stands, its
  // progress), the class of its object, its pourquoi, and all its lines.
  function fill(card, f) {
    const fn = f.fn, rec = U(fn), ss = steps(fn), data = isData(fn);
    const s = ss[f.cursor];
    const pre = card.querySelector("pre");
    const before_ = scrolls.get(f.id), scroll = pre ? pre.scrollTop : before_ ? before_[0] : null;
    scrolls.delete(f.id);
    if (pre) resized.unobserve(pre);
    // The lines of a card moved along are those there were, but for the calls walked, and stay in place: a
    // body may have thousands.
    const drawnFor = fn + (bubbles ? " bubbles" : ""), kept = pre && pre.dataset.for === drawnFor;
    for (const x of [...card.childNodes]) if ((!kept || x !== pre) && !(bar && x === bar.el)) x.remove();
    const add = (x) => { if (kept) pre.before(x); else card.append(x); };
    const where = s ? "l. " + s.l + " · " + s.n : isClass(fn) ? "aucun champ" : data ? "" : "aucun appel";
    const path = M.files && M.files[rec.f], last = rec.l + rec.x.length - 1;
    const out = !data && rec.o ? (rec.o === 2 ? "infrastructure" : "hors déroulé") : null;
    add(el("div", { class: "title" },
      data ? el("span", { class: "kind", title: "une carte de déclaration : " + said(fn) }, said(fn)) : null,
      rec.m && !data ? el("span", { class: "kind", title: rec.m === 2 ? "une page : ses pas sont ses scripts" : "ce que le fichier exécute à son chargement ; ce qu'il déclare y est replié sur sa première ligne" }, said(fn)) : null,
      out ? el("span", { class: "kind out", title: rec.o === 2 ? "une fonction de l'infrastructure : ses appels ne sont pas des pas"
        : "une fonction que le déroulé depuis l'entrée n'atteint pas" }, out) : null,
      el("span", { class: "name" }, rec.q),
      path && path !== rec.q ? el("span", { class: "file", title: path + ", lignes " + rec.l + " à " + last }, path) : null,
      where ? el("span", { class: "where" }, where) : null,
      chips(fn),
      f.done && !data ? el("span", { class: "walked", title: "appel déjà parcouru : Entrée y entre de nouveau" }, "✓ parcouru") : null,
      el("span", { class: "hidden-below" }),
      el("span", { class: "progress" }, progressText(f)),
      el("button", { class: "close", type: "button", "aria-label": "fermer la carte",
                     onclick: (e) => { e.stopPropagation(); stop(); close(f.id); } }, "×")));
    if (!data) add(el("div", { class: "bar" }, barFill(progress(f))));
    const before = besideArrow(f, -1), after = besideArrow(f, 1);
    if (before) add(before);
    const badges = el("div", { class: "badges" });
    if (f.how) badges.append(el("span", { class: "badge" + (f.how.startsWith("méthode choisie") ? " guess" : "") }, f.how));
    if (f.dyn !== null && !f.how.includes(C[f.dyn].q)) {
      badges.append(el("span", { class: "badge" }, (f.sure ? "objet : " : "objet, au moins : ") + C[f.dyn].q));
    }
    if (f.via && f.via.r) badges.append(el("span", { class: "badge" }, TS ? "donnée comme valeur : appelée plus tard, si elle l'est" : "passée par pointeur : appelée plus tard"));
    if (f.via && f.via.g) {
      const g = M.guards[f.via.g[f.via.g.length - 1]];
      badges.append(el("span", { class: "badge guard", title: "condition du texte, non évaluée" }, g));
    }
    if (badges.childNodes.length) add(badges);
    const note = whyNote(f);
    if (note) add(note);
    const lines = kept ? pre : linesOf(f);
    if (!kept) card.append(lines);
    else if (!data) for (const a of pre.querySelectorAll("a.call")) a.classList.toggle("done", walked(f, Number(a.dataset.k)));
    if (after) card.append(after);
    lines.dataset.fn = fn;
    lines.dataset.for = drawnFor;
    dress(card, f);
    resized.observe(lines);
    requestAnimationFrame(() => {        // marked by then (markLines)
      foldNote(card);
      const cur = lines.querySelector(".ln.cur");
      if (scroll !== null && !kept) lines.scrollTop = scroll;
      if (before_) { lines.scrollLeft = before_[1]; showNote(lines, f.fn, cur); return; }      // the table drawn again: as it was
      if (cur) {                           // the pre holds its lines (position: relative)
        const target = Math.max(0, cur.offsetTop + cur.offsetHeight / 2 - lines.clientHeight / 2);
        lines.scrollTo({ top: target, behavior: scroll === null ? "auto" : "smooth" });
        linkInSight(lines);
      }
      showNote(lines, f.fn, cur);
    });
  }

  // The marks of the lines of a card: its line (.cur) and its link (.here). On
  // the card at work, the line the reader is on and the link marked on it, a name
  // or a call; on a card below, the call or the name that opened the card above it. A line that is not
  // shown (a comment line, in bubbles) gives way to the next line shown.
  const lineAt = (pre, i) => {
    let found = null;
    for (const x of pre.querySelectorAll(".ln")) { found = x; if (Number(x.dataset.i) >= i) break; }
    return found;
  };
  function markLines(cardEl, f, atWork) {
    const pre = cardEl.querySelector("pre");
    if (!pre) return null;
    const ss = steps(f.fn);
    const i = atWork ? readingIndex(f) : lineOf(f);
    const was = pre.querySelector(".ln.cur");
    const line = i >= 0 ? lineAt(pre, i) : null;
    if (atWork && line && reading && reading.p === cur()) reading.i = Number(line.dataset.i);
    const r = atWork ? selectedRef(f) : f.ref === null ? null : namesOf(f.fn)[f.ref];
    const k = r ? null : atWork ? selectedStep(f) : ss.length && f.line === null ? f.cursor : null;
    if (was && was !== line) was.classList.remove("cur");
    if (line) line.classList.add("cur");
    pre.querySelectorAll("a.here").forEach((x) => x.classList.remove("here"));
    const a = r ? pre.querySelector(`a.name[data-r="${r.i}"]`) : k === null ? null : pre.querySelector(`a.call[data-k="${k}"]`);
    if (a) a.classList.add("here");
    tellPlace(cardEl, atWork && line ? Number(line.dataset.i) : -1);
    return line;
  }

  // Up and down: the line before or after, among those shown, in the card at work.
  function moveLine(d) {
    const f = top(), c = cards.get(f.id), pre = c && c.el.querySelector("pre");
    if (!pre) return false;
    const lines = [...pre.querySelectorAll(".ln")];
    const j = lines.indexOf(lineAt(pre, readingIndex(f))) + d;
    if (j < 0 || j >= lines.length) { nudge(); return false; }
    reading = { p: cur(), i: Number(lines[j].dataset.i) };
    markCursor();
    return true;
  }
  // The card at work marked again, its line kept in sight, its post-it shown.
  // The link marked kept in sight across a long line.
  function linkInSight(pre) {
    const a = pre.querySelector("a.here");
    if (!a) return;
    const x = a.offsetLeft, e = x + a.offsetWidth, m = 40;
    if (e + m > pre.scrollLeft + pre.clientWidth) pre.scrollLeft = Math.min(x - m, e + m - pre.clientWidth);
    else if (x - m < pre.scrollLeft) pre.scrollLeft = e + m <= pre.clientWidth ? 0 : x - m;
  }
  function markCursor() {
    const f = top(), c = cards.get(f.id);
    if (!c) return;
    const line = markLines(c.el, f, true), pre = c.el.querySelector("pre");
    if (line && pre) {
      const h = line.offsetHeight, m = 2 * h, y = line.offsetTop;
      if (y - m < pre.scrollTop) pre.scrollTop = Math.max(0, y - m);
      else if (y + h + m > pre.scrollTop + pre.clientHeight) pre.scrollTop = y + h + m - pre.clientHeight;
      linkInSight(pre);
      showNote(pre, f.fn, line);
    }
  }

  // ---- the lines of a body, and its comments -------------------------------------------
  // Two ways to show them: as written, the comments in place; or the code alone,
  // each comment in a bubble beside the line it goes with: at the cursor, and on
  // the line the pointer rests on. A block of comment lines goes with the next
  // line of code (what it speaks of), a comment at the end of a line with that
  // line. A line marked ❝ has comments; the line numbers stay those of the file,
  // so a gap in them says where comments were taken out. B switches.

  // Where the comments and the literal texts of a file are, as the TypeScript reader says it: [{ l, col, e, end, comment }],
  // from its line and its column to its last line and the column after it. One can only tell a comment from a
  // regular expression, or from what a template holds, by reading the whole text: here nothing is guessed.
  const marksOf = new Map();
  function marksIn(rec) {
    if (!marksOf.has(rec.f)) {
      const flat = (M.marks || []).find(([fi]) => fi === rec.f), out = [];
      let l = 0;
      for (let j = 0; flat && j < flat[1].length; j += 5) { l += flat[1][j]; out.push({ l, col: flat[1][j + 1], e: l + flat[1][j + 2], end: flat[1][j + 3], comment: flat[1][j + 4] === 1 }); }
      marksOf.set(rec.f, out);
    }
    return marksOf.get(rec.f).filter((m) => m.e >= rec.l && m.l < rec.l + rec.x.length);
  }
  function commentsIn(rec) {
    const kinds = rec.x.map((text) => new Array(text.length).fill(""));
    for (const m of marksIn(rec)) if (m.comment) for (let l = Math.max(m.l, rec.l); l <= Math.min(m.e, rec.l + rec.x.length - 1); l++) kinds[l - rec.l].fill("cm", l === m.l ? m.col : 0, l === m.e ? m.end : undefined);
    return kinds;
  }

  // The comment characters of a line ("cm"), strings skipped; state.block carries
  // a /* comment */ from one line to the next.
  function lex(text, state) {
    const kind = new Array(text.length).fill("");
    let i = 0;
    while (i < text.length) {
      if (state.block) {
        const e = text.indexOf("*/", i);
        const stop = e < 0 ? text.length : e + 2;
        for (let j = i; j < stop; j++) kind[j] = "cm";
        if (e >= 0) state.block = false;
        i = stop;
      } else if (text.startsWith("//", i)) {
        for (let j = i; j < text.length; j++) kind[j] = "cm";
        i = text.length;
      } else if (text.startsWith("/*", i)) {
        state.block = true;
      } else if (text[i] === '"' || text[i] === "'") {
        const q = text[i];
        let j = i + 1;
        while (j < text.length && text[j] !== q) j += text[j] === "\\" ? 2 : 1;
        i = j + 1;
      } else i++;
    }
    return kind;
  }

  // A body split: for each line, where its code ends (a comment running to the end
  // of the line comes after), whether it has code, and its comment; and the
  // comments of each line of code (notes: index of the line -> indices of the
  // lines whose comments go with it, in order).
  const splits = new Map();
  function split(fn) {
    if (splits.has(fn)) return splits.get(fn);
    const state = { block: false }, rec = U(fn), folded = foldedIn(rec), known = TS ? commentsIn(rec) : null;
    const lines = rec.x.map((text, i) => {
      if (folded.has(i)) return { text, kind: [], end: 0, code: false, comment: "", folded: true };
      const kind = known ? known[i] : lex(text, state);
      let end = text.length;
      while (end > 0 && (kind[end - 1] === "cm" || /\s/.test(text[end - 1]))) end--;
      const comment = kind.slice(end).includes("cm") ? text.slice(end).trim() : "";
      return { text, kind, end, code: end > 0 && /\S/.test(text.slice(0, end)), comment };
    });
    const notes = new Map();
    let pending = [], lastCode = -1;
    lines.forEach((ln, i) => {
      if (!ln.code) { if (ln.comment) pending.push(i); return; }
      const at = ln.comment ? pending.concat([i]) : pending;
      if (at.length) notes.set(i, at);
      pending = [];
      lastCode = i;
    });
    if (pending.length && lastCode >= 0) notes.set(lastCode, (notes.get(lastCode) || []).concat(pending));
    const sp = { lines, notes };
    splits.set(fn, sp);
    return sp;
  }

  // The line whose comments a line shows: its own, or else those of the start of
  // the statement it continues (the lines before it that end neither with ; { }
  // nor with :, nor are a directive).
  function noteFor(sp, i) {
    if (sp.notes.has(i)) return i;
    for (let j = i - 1, k = 0; j >= 0 && k < 8; j--) {
      const ln = sp.lines[j];
      if (!ln.code) continue;
      const t = ln.text.slice(0, ln.end).trim();
      if (/[;{}:]$/.test(t) || t.startsWith("#")) return null;
      if (sp.notes.has(j)) return j;
      k++;
    }
    return null;
  }

  // The text of one line of comment, without its marks.
  const bare = (t) => (TS ? t.replace(/^<!--\s?|\s?-->$/g, "") : t).replace(/^\/\*+!?\s?/, "").replace(/\s*\*+\/$/, "").replace(/^\/\/+[!<]?\s?/, "")
    .replace(/^\*(?!\/)\s?/, "").trimEnd();
  // The comments of a line, as the lines of a comment: a gap (null) between lines that
  // do not follow each other, and before and after a comment at the end of a line of code.
  function saidLines(sp, at) {
    const out = [];
    at.forEach((i, k) => {
      if (k && (i !== at[k - 1] + 1 || sp.lines[i].code || sp.lines[at[k - 1]].code)) out.push(null);
      out.push(bare(sp.lines[i].comment.trim()));
    });
    return out;
  }

  function linesOf(f) {
    const rec = U(f.fn), ss = steps(f.fn);
    const index = new Map(ss.map((s, i) => [s, i]));
    const links = new Map();
    const link = (off, x) => { if (!links.has(off)) links.set(off, []); links.get(off).push(x); };
    for (const s of ss) if (s.a) link(s.a[0], [s.a[1], s.a[2], index.get(s), null]);
    for (const r of namesOf(f.fn)) link(r.off, [r.col, r.len, null, r]);
    const ph = phases(f.fn);
    const sp = split(f.fn), off = skippedIn(rec), told = new Set();
    const pre = el("pre", { class: bubbles ? "bubbles" : "" });
    let blank = false;
    sp.lines.forEach((ln, i) => {
      if (ln.folded) return;
      if (bubbles && !ln.code) {
        if (ln.comment || blank) return;        // a comment line goes to a bubble; one blank line for many
        blank = true;
      } else blank = false;
      const no = rec.l + i;
      const inPhase = ph.find((q) => no >= q.from && no <= (q.to || q.from));
      const noted = bubbles && sp.notes.has(i), out = off.get(no), condition = out ? conditionOf(out) : "";
      const line = el("span", { class: "ln" + (inPhase ? " phase" : "") + (noted ? " noted" : "") + (out ? " off" : ""),
        title: out ? "non compilé" + (condition ? " : " + condition : "") : inPhase ? "phase -time « " + inPhase.label + " »" : "" }, el("span", { class: "no" }, String(no)));
      if (bubbles) line.append(el("span", { class: "mk" }, noted ? "❝" : ""));
      line.dataset.i = String(i);
      const tx = el("span", { class: "tx" });
      code(tx, bubbles ? ln.text.slice(0, ln.end) : ln.text, ln.kind, links.get(i) || [], f);
      line.append(tx);
      if (i + 1 < sp.lines.length && sp.lines[i + 1].folded) {
        let n = 1;
        while (i + n + 1 < sp.lines.length && sp.lines[i + n + 1].folded) n++;
        line.append(el("span", { class: "fold", title: "ce texte a sa carte : suivre son nom" }, "… " + many(n, "ligne")));
      }
      // A branch not kept says so once: at its directive, or at its first line when the text begins in it.
      const opens = off.get(no + 1), said = opens && opens[0] === no ? opens : out;
      if (said && !told.has(said)) {
        told.add(said);
        const what = said === out || said[2].length > 1 ? conditionOf(said) : "";
        line.append(el("span", { class: "why-off" }, "non compilé" + (what ? " : " + what : ""),
          ...optionsOf(said).map((w) => el("button", { type: "button", title: "L'option " + w + " dans les réglages", onclick: (e) => { e.stopPropagation(); hooks.settle(w); } }, w))));
      }
      pre.append(line);
    });
    pre.append(el("div", { class: "leader", hidden: "" }), el("div", { class: "bubble", hidden: "" }));
    if (bubbles) {
      let timer = null;
      const showSoon = (line) => {
        clearTimeout(timer);
        timer = setTimeout(() => showNote(pre, f.fn, line || pre.querySelector(".ln.cur"), !!line), 90);
      };
      pre.addEventListener("mouseover", (e) => {
        if (e.target.closest(".bubble")) { clearTimeout(timer); return; }
        const line = e.target.closest(".ln");
        if (line) showSoon(line);
      });
      pre.addEventListener("mouseleave", () => showSoon(null));
    }
    return pre;
  }

  // The post-it of a line, at the right of the card, level with the line and
  // tied to its end by a dotted leader; under the line when the line reaches it.
  // On the card at the front, at the line the reader is on, it says the call on
  // that line: the function it goes to, why (the first sentence of its
  // pourquoi), how many steps it has, the conditions around it in the text; for
  // a virtual call, the methods to choose from. In bubbles, it also carries the
  // comments of the line. On the other cards it carries the comments of their
  // line, and the pointer resting on a line with comments shows them; nothing on
  // a line with neither.
  // A card narrowed (laid out of the pile) or resized by its corner: its post-it
  // placed again, beside or under its line.
  const resized = watch((entries) => {
    for (const { target: pre } of entries) {
      const line = pre.querySelector(".ln.shown") || pre.querySelector(".ln.cur");
      const card = pre.closest(".card");
      if (card && card.dataset.noted !== String(card.offsetWidth)) foldNote(card);
      if (line && pre.isConnected) showNote(pre, Number(pre.dataset.fn), line, !line.classList.contains("cur"));
    }
  });
  function showNote(pre, fn, line, hover) {
    const bubble = pre.querySelector(".bubble"), leader = pre.querySelector(".leader");
    if (!bubble) return;
    const sp = split(fn), rec = U(fn);
    const at = pre.querySelector(".ln.cur");
    // A line without comments under the pointer: the post-it of the line read stays.
    if (hover && line && (!bubbles || noteFor(sp, Number(line.dataset.i)) === null)) line = at;
    const i = line ? Number(line.dataset.i) : -1;
    const j = bubbles && i >= 0 ? noteFor(sp, i) : null;
    pre.querySelectorAll(".ln.shown").forEach((x) => x.classList.remove("shown"));
    if (j === null) { bubble.hidden = true; leader.hidden = true; return; }
    const parts = [];
    {
      const notes = sp.notes.get(j);
      const from = rec.l + notes[0], to = rec.l + notes[notes.length - 1];
      const head = "commentaire" + (to > from ? "s des l. " + from + "–" + to : " de la l. " + from)
        + (j !== i ? ", pour l'instruction de la l. " + (rec.l + j) : "");
      const comment = el("div", { class: "comment" }, el("div", { class: "head" }, head), ...laidOut(saidLines(sp, notes)));
      tintSaid(comment, fn, notes);
      parts.push(comment);
    }
    bubble.replaceChildren(...parts);
    bubble.hidden = false;
    if (line !== at) line.classList.add("shown");
    const W = pre.clientWidth;
    const width = Math.round(Math.min(460 * zoom, Math.max(240 * zoom, W * 0.42)));
    bubble.style.width = width + "px";
    const left = pre.scrollLeft + W - width - 14;
    const tx = line.querySelector(".why-off") || line.querySelector(".tx");
    const end = tx.offsetLeft + tx.offsetWidth;
    bubble.style.left = left + "px";
    if (end + 30 <= left) {
      bubble.classList.remove("below");
      bubble.style.top = Math.max(0, line.offsetTop - 5) + "px";
      leader.hidden = false;
      leader.style.left = end + 8 + "px";
      leader.style.width = left - end - 12 + "px";
      leader.style.top = line.offsetTop + Math.round(line.offsetHeight / 2) + "px";
    } else {
      bubble.classList.add("below");
      bubble.style.top = line.offsetTop + line.offsetHeight + 6 + "px";
      leader.hidden = true;
    }
  }

  // ---- moving cards ----------------------------------------------------------------------------
  // Dragging the band of a card moves that card alone: it leaves its pile (the
  // cards above it close up) for a pile of its own, as wide as the card was; the
  // pile it leaves keeps its width, and the place of the card. With shift, or when
  // the card lies alone, its whole pile moves. Let go on the top band of the pile
  // it came out of, it goes back to its place there, at the width of that pile;
  // anywhere else, on another pile too, it stays where it is let go. Below 6 px it
  // is a click.
  let drag = null, dragged = false;
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".close")) return;
    const band = e.target.closest("#pile .card .title");
    if (!band) return;
    const card = band.closest(".card");
    if (card.classList.contains("leaving") || card.classList.contains("buried")) return;
    const entry = [...cards.values()].find((c) => c.el === card);
    if (!entry) return;
    e.preventDefault();                              // no text selected on the way
    drag = { id: entry.id, el: card, x: e.clientX, y: e.clientY, whole: e.shiftKey, started: false };
  }, listening);
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (e.buttons === 0) { endDrag(); return; }      // let go where the page did not see it
    const box = $("pile"), pr = box.getBoundingClientRect(), m = document.querySelector("main").getBoundingClientRect();
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      if (!drag.el.isConnected || !heapOf.has(drag.id)) { drag = null; return; }
      drag.started = true;
      stop();
      const r = drag.el.getBoundingClientRect(), from = heaps.get(heapOf.get(drag.id));
      const ids = lying(heapOf.get(drag.id));
      drag.grab = { x: drag.x - r.left, y: drag.y - r.top };
      if (drag.whole || ids.length === 1) {          // the whole pile, held by this card
        const q = drawn.find((x) => x.id === heapOf.get(drag.id));
        drag.heap = heapOf.get(drag.id);
        drag.rank = q ? Math.max(0, q.ids.indexOf(drag.id) - q.first) : 0;
      } else {                                       // this card alone, in a pile of its own
        // As wide and high as the card was (its pile, resized by its corner, or 120
        // columns of code); the pile it leaves keeps that size too, a pile apart
        // from now on (resized by its corner).
        const w = from.w !== null ? from.w : Math.round(r.width);
        const h = from.h !== null ? from.h : Math.round(r.height);
        if (from.w === null) { from.w = w; from.h = h; }
        const gx = Math.min(drag.grab.x, w - 40);
        const out = heapOf.get(drag.id);             // its place kept in the order of that pile
        drag.heap = nextHeap++;
        heaps.set(drag.heap, { left: Math.round(drag.x - gx - pr.left), top: Math.round(r.top - pr.top), w, h, z: 0, order: [drag.id], from: out });
        heapOf.set(drag.id, drag.heap);
        drag.grab.x = gx;
        drag.rank = 0;
      }
      raise(heaps.get(drag.heap));
      drag.el.classList.remove("peek");
      box.classList.add("dragging");
      render();
    }
    const h = heaps.get(drag.heap);
    if (!h) { drag = null; box.classList.remove("dragging"); return; }
    const w = drag.el.offsetWidth;
    // Within the table, room kept on the right for five cards shown in the pile.
    const right = m.right - w - (VISIBLE - 1 - drag.rank) * DX;
    h.left = Math.round(Math.min(Math.max(m.left, e.clientX - drag.grab.x), Math.max(m.left, right)) - pr.left - drag.rank * DX);
    h.top = Math.round(Math.max(m.top, e.clientY - drag.grab.y) - pr.top - drag.rank * DY);
    placeCards();
    // Over the top band of the pile it came out of, unless a pile lies over it
    // there: let go, it goes back to its place.
    const home = homeOf(drag.heap);
    drag.home = null;
    if (home) {
      const r = cards.get(home.ids[home.ids.length - 1]).el.getBoundingClientRect(), held = drawn.findIndex((q) => q.id === drag.heap);
      const seen = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest("#pile .card:not(.leaving)"))
        .find((c) => c && Number(c.dataset.pile) !== held);
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 10 && e.clientY <= r.top + DY + 30
          && (!seen || drawn[Number(seen.dataset.pile)] === home)) drag.home = home.id;
    }
    for (const q of drawn) cards.get(q.ids[q.ids.length - 1]).el.classList.toggle("target", q.id === drag.home);
    putBackHint(drag.home === null ? null : e);
  }, listening);
  // The words by the pointer, while letting go puts the card back in its pile.
  const hint = el("div", { id: "putback", hidden: "" }, "remettre ici");
  document.body.append(hint);
  function putBackHint(e) {
    hint.hidden = !e;
    if (!e) return;
    const w = hint.offsetWidth, h = hint.offsetHeight;
    hint.style.left = (e.clientX + 14 + w < innerWidth ? e.clientX + 14 : e.clientX - 14 - w) + "px";
    hint.style.top = (e.clientY + 18 + h < innerHeight ? e.clientY + 18 : e.clientY - 18 - h) + "px";
  }
  function endDrag() {
    if (!drag) return;
    if (drag.started) {
      $("pile").classList.remove("dragging");
      document.querySelectorAll("#pile .card.target").forEach((x) => x.classList.remove("target"));
      putBackHint(null);
      if (heaps.has(drag.heap) && heaps.has(drag.home)) putBack(drag.heap, drag.home);
      render();
      dragged = true;                                // the click that follows is not one
      setTimeout(() => { dragged = false; }, 0);
    }
    drag = null;
  }
  // A pile put back in the one it came out of: its cards, in their order, where
  // the card it was made with has kept its place (and those it was replaced by,
  // with it); the piles that came out of it
  // now come out of the other. The front is put on top when the piles are arranged.
  function putBack(id, home) {
    const h = heaps.get(id), t = heaps.get(home), own = new Set(h.order), k = t.order.findIndex((x) => own.has(x));
    const others = t.order.filter((x) => !own.has(x));
    t.order = k < 0 ? others.concat(h.order) : others.slice(0, k).concat(h.order, others.slice(k));
    h.order.forEach((x) => { if (heapOf.get(x) === id) heapOf.set(x, home); });
    heaps.delete(id);
    for (const x of heaps.values()) if (x.from === id) x.from = home;
    raise(t);
  }
  document.addEventListener("pointerup", endDrag, listening);
  document.addEventListener("pointercancel", endDrag, listening);

  // A press on a card brings its pile over the others, and over the trail; a
  // press on the trail brings it over the piles. Nothing else changes.
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const card = e.target.closest("#pile .card:not(.leaving)");
    const entry = card && [...cards.values()].find((c) => c.el === card);
    const h = entry ? heaps.get(heapOf.get(entry.id)) : e.target.closest("#trail") ? trailBox : null;
    if (h && !onTop(h)) { raise(h); placeCards(); }
  }, { capture: true, signal: over.signal });
  // The trail dragged by its band: out of its place, where it is let go.
  let trailDrag = null;
  $("trail").addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.target.closest("#trail > .title")) return;
    e.preventDefault();
    trailDrag = { x: e.clientX, y: e.clientY, started: false };
  }, listening);
  document.addEventListener("pointermove", (e) => {
    if (!trailDrag) return;
    if (e.buttons === 0) { endTrailDrag(); return; }
    const t = $("trail"), m = document.querySelector("main").getBoundingClientRect();
    if (!trailDrag.started) {
      if (Math.hypot(e.clientX - trailDrag.x, e.clientY - trailDrag.y) < 6) return;
      const r = t.getBoundingClientRect();
      trailDrag.started = true;
      trailDrag.grab = { x: trailDrag.x - r.left, y: trailDrag.y - r.top };
      if (trailBox.left === null) trailBox.w = Math.round(r.width);
      t.classList.add("moving");
    }
    trailBox.left = Math.round(Math.min(Math.max(0, e.clientX - trailDrag.grab.x - m.left), Math.max(0, m.width - t.offsetWidth)));
    trailBox.top = Math.round(Math.max(0, e.clientY - trailDrag.grab.y - m.top));
    placeTrail();
  }, listening);
  function endTrailDrag() {
    if (trailDrag && trailDrag.started) $("trail").classList.remove("moving");
    trailDrag = null;
  }
  document.addEventListener("pointerup", endTrailDrag, listening);
  document.addEventListener("pointercancel", endTrailDrag, listening);
  // Widened or narrowed by its right edge, once moved: the width kept.
  watch(() => {
    const t = $("trail");
    if (trailBox.left !== null && t.style.width) trailBox.w = Math.round(parseFloat(t.style.width));
  }).observe($("trail"));

  function toggleBubbles() {
    bubbles = !bubbles;
    for (const c of cards.values()) c.frame = null;     // every card drawn again, the other way
    render();
  }

  const walked = (f, k) => k < f.cursor || (k === f.cursor && f.done);      // the call k of a card, gone through
  // One line: comments greyed; the calls of the walk as links.
  function code(line, text, kind, links, f) {
    const plain = (a, b) => {
      let s = a;
      for (let j = a + 1; j <= b; j++) {
        if (j === b || kind[j] !== kind[s]) {
          const t = text.slice(s, j);
          line.append(kind[s] ? el("span", { class: kind[s] }, t) : document.createTextNode(t));
          s = j;
        }
      }
    };
    let pos = 0;
    const data = isData(f.fn);
    // In the order of the text; a call and a name of data at the same place: the call.
    for (const [col, len, k, r] of links.sort((a, b) => a[0] - b[0] || (a[3] ? 1 : 0) - (b[3] ? 1 : 0))) {
      if (col < pos || col + len > text.length) continue;
      plain(pos, col);
      const t = text.slice(col, col + len);
      if (r) line.append(nameLink(r, t, f));
      else if (data) {
        line.append(el("a", { class: "call field", href: "#", "data-k": String(k), title: "ce champ",
          onclick: (e) => { e.preventDefault(); stop(); goToStep(k); } }, t));
      } else {
        line.append(el("a", { class: "call" + (walked(f, k) ? " done" : ""), href: "#", "data-k": String(k), title: "entrer dans cet appel",
          onclick: (e) => { e.preventDefault(); goToStep(k); } }, t));
      }
      pos = col + len;
    }
    plain(pos, text.length);
  }
  // A name in the lines: a link to the definition of what it names (rule Lien),
  // in the colour of its kind; a name assigned there underlined in full.
  function nameLink(r, t, f) {
    const d = defOf(r, f.fn);
    const cls = "name k-" + KINDS[r.kind] + (r.write ? " write" : "");
    const says = nameSays(r) + (r.write ? " ; écrit ici" : "");
    if (!d) return el("span", { class: cls, title: says }, t);
    return el("a", { class: cls, href: "#", "data-r": String(r.i),
      title: says + (d.u === f.fn ? " ; aller à sa ligne" : " ; ouvrir sa définition") + " (Maj+Entrée : les liens de la ligne)",
      onclick: (e) => { e.preventDefault(); stop(); follow(r); } }, t);
  }

  // ---- the state of the table, in the header ------------------------------------------------
  // The conditions around a call, in the text; a long chain of « else if » shortened.
  function guardList(g) {
    const texts = g.map((i) => M.guards[i]);
    const outList = [];
    for (let i = 0; i < texts.length; i++) {
      let j = i;
      while (j + 1 < texts.length && texts[i].startsWith("else de ") && texts[j + 1].startsWith("else de ")) j++;
      if (j - i >= 2) { outList.push(texts[i], "… " + (j - i - 1) + " autres « else if » …", texts[j]); i = j; }
      else outList.push(texts[i]);
    }
    return el("ul", { class: "guards" }, ...outList.map((t) => el("li", {}, t)));
  }

  // In the header, which the cards never cover: the piles and the cards open, and
  // making one pile again; the automatic walk, and its depth.
  function renderState() {
    const S = cur(), k = drawn.length, open = S.frames.length, others = open - pile().length;
    const arranged = k > 1 || others > 0 || heaps.get(0) === undefined || heaps.get(0).left !== MARGIN
      || heaps.get(0).top !== MARGIN || trailBox.left !== null;
    $("tablebar").hidden = !arranged;
    $("tablecount").textContent = k + (k > 1 ? " piles" : " pile") + ", " + open + (open > 1 ? " cartes" : " carte")
      + (others ? ", dont " + others + " sur d'autres chemins" : "");
    $("playstate").textContent = "lecture automatique, profondeur " + depthLimit + " (Espace l'arrête)";
    $("playstate").hidden = !playing;
    $("playstate").classList.toggle("play", !!playing);
  }

  // ---- the trail: every state of the walk, over time -----------------------------------------
  function renderTrail() {
    const ns = "http://www.w3.org/2000/svg";
    const T = times.length, W = 1000, H = 13;
    // A card on the path of the front for a run of states, at its depth: a bar.
    const spans = [], open = new Map();
    let depth = 1;
    times.forEach((S, t) => {
      const p = pathOf(S);
      depth = Math.max(depth, p.length);
      p.forEach((f, d) => {
        const sp = open.get(f.id);
        if (sp && sp.t1 === t - 1 && sp.d === d) sp.t1 = t;
        else { const n = { d, t0: t, t1: t, fn: f.fn, id: f.id }; spans.push(n); open.set(f.id, n); }
      });
    });
    const live = new Set(pile().map((f) => f.id));
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${depth * H + 4}`);
    const w = W / T;
    for (const sp of spans) {
      const r = document.createElementNS(ns, "rect");
      const x = sp.t0 * w, width = (sp.t1 - sp.t0 + 1) * w;
      r.setAttribute("x", x); r.setAttribute("y", sp.d * H);
      r.setAttribute("width", width); r.setAttribute("height", H - 1);
      r.setAttribute("fill", sp.t0 > now ? "#ececf0" : live.has(sp.id) && sp.t1 >= now ? "#f2c94c"
        : isData(sp.fn) ? "#cdb3e0" : F[sp.fn].p ? "#c9ccd6" : "#e8b4ae");
      const title = document.createElementNS(ns, "title");
      title.textContent = (isData(sp.fn) ? sortOf(sp.fn) + " : " : "") + U(sp.fn).q;
      r.append(title);
      svg.append(r);
      if (width > 46) {
        const tx = document.createElementNS(ns, "text");
        tx.setAttribute("x", x + 3); tx.setAttribute("y", sp.d * H + 9.5);
        tx.textContent = shortName(sp.fn).slice(0, Math.floor(width / 5.5));
        svg.append(tx);
      }
    }
    const line = document.createElementNS(ns, "rect");
    line.setAttribute("x", (now + 0.5) * w - 1); line.setAttribute("y", 0);
    line.setAttribute("width", 2); line.setAttribute("height", depth * H + 4);
    line.setAttribute("fill", "#b8860b");
    svg.append(line);
    svg.addEventListener("click", (e) => {
      const box = svg.getBoundingClientRect();
      const t = Math.min(T - 1, Math.max(0, Math.floor((e.clientX - box.left) / box.width * T)));
      stop();
      now = t;
      reading = null;
      render();
    });
    $("trail").replaceChildren(el("div", { class: "title", title: "glisser : déplacer le parcours ; son bord droit l'élargit, une fois déplacé ; R le remet à sa place" },
      el("span", { class: "name" }, "Le parcours"),
      el("span", { class: "count" }, "état " + (now + 1) + " sur " + T + (T > now + 1 ? ", " + (T - now - 1) + " défait" + (T - now - 1 > 1 ? "s" : "") : "") + " · "),
      "le temps de gauche à droite, le chemin du front de haut en bas ; en jaune le chemin actuel, en rose les fonctions sans commentaire qui dise à quoi elles servent, en violet les déclarations, en gris clair ce qui a été défait. Un clic y ramène."), svg);
  }

  // ---- the chooser of a virtual call ------------------------------------------------------------
  // A choice offered: a title, a note, the items (each a list of nodes), their
  // names, and what taking the item i does.
  let choosing = null, chosen = 0, pick = null;     // the names offered, the one selected, what taking one does
  function offer(title, note, items, names, take) {
    choosing = names;
    chosen = 0;
    pick = take;
    const ol = el("ol", {}, ...items.map((nodes, i) => el("li", { class: i === 0 ? "selected" : "",
      onclick: () => { closeChooser(); take(i); } }, ...nodes)));
    $("chooser").replaceChildren(el("h2", {}, title), el("p", { class: "note" }, note), ol);
    $("chooser").hidden = false;
  }
  function openChooser(s, r, k, S) {
    offer((s.i ? "Adresse calculée : " : TS ? "Appel à choix : " : "Appel virtuel : ") + s.n, (r.hint ? "L'objet est au moins un " + r.hint + ". " : "")
        + (s.i ? "Le texte ne dit pas quel fichier est chargé" : TS ? "Le texte ne dit pas quelle fonction s'exécute" : "Le texte ne dit pas quelle méthode s'exécute") + " : choisir (1–9, ↑ ↓ et Entrée ; Échap annule).",
      r.choices.map((a) => [el("b", {}, F[a].q), why(a, false)]), r.choices.map((a) => F[a].q), (i) => enter(i, k, S));
  }
  function take(i) { const p = pick; closeChooser(); return p(i); }
  function closeChooser() { choosing = null; pick = null; $("chooser").hidden = true; }

  // ---- keys and gamepad ---------------------------------------------------------------------------
  $("bubbles").addEventListener("click", (e) => { e.currentTarget.blur(); toggleBubbles(); }, listening);
  $("find").addEventListener("click", (e) => { e.currentTarget.blur(); if (!choosing) command("find"); }, listening);
  document.addEventListener("pointerdown", (e) => { if (searching && !e.target.closest("#search")) closeSearch(); }, { capture: true, signal: over.signal });
  $("tidy").addEventListener("click", (e) => { e.currentTarget.blur(); tidy(); }, listening);
  // One command, from the keyboard or the gamepad. While a virtual call waits for
  // its method, up and down go through the methods, open takes one, close gives
  // up, back and forward in time give up too; the rest waits.
  function command(name) {
    if (searching) {               // the search is open: the arrows are its own
      if (name === "close") closeSearch();
      else if (name === "up" || name === "down") selectFound(searching.at + (name === "down" ? 1 : -1));
      else if (name === "open") takeFound(searching.at);
      return;
    }
    if (bar) { if (name === "close") closeBar(); return; }      // what it says is typed
    if (picked()) {                // lines are being chosen: up and down extend, C takes them, the rest gives them up
      if (name === "up" || name === "down") { extendPick(name === "up" ? -1 : 1); return; }
      if (name !== "note") unpick();
      if (name === "close" || name === "pick") return;
    }
    if (choosing) {
      const items = [...$("chooser").querySelectorAll("li")];
      name = name.replace("beside ", "");
      if (name === "close") closeChooser();
      else if (name === "up" || name === "down") {
        chosen = (chosen + (name === "down" ? 1 : items.length - 1)) % items.length;
        items.forEach((li, i) => li.classList.toggle("selected", i === chosen));
        items[chosen].scrollIntoView({ block: "nearest" });
      } else if (name === "open") take(chosen);
      else if (name === "undo" || name === "redo") { closeChooser(); stop(); (name === "undo" ? back : forward)(); }
      return;
    }
    if (name !== "play") stop();
    watchHand.gesture(clock());                  // the gamepad, which the page does not hear
    const moves = {
      up: () => moveLine(-1), down: () => moveLine(1), left: () => item(-1), right: () => item(1),
      "step left": () => step(-1), "step right": () => step(1), "beside up": () => turn(-1), "beside down": () => turn(1),
      open: openSelected, data: openLineLinks, close: out, undo: back, redo: forward, play: toggle,
      deeper: () => { depthLimit++; render(); }, shallower: () => { depthLimit = Math.max(1, depthLimit - 1); render(); },
      full: fullScreen, help: openHelp, note: openBar, pick: beginPick, notes: openNotes, draws: openDraws, since: openSince, "next note": () => nextNote(1), "previous note": () => nextNote(-1), "next place": () => nextPlace(1), "previous place": () => nextPlace(-1), older: toggleOlder, bubbles: toggleBubbles, tidy, find: () => openSearch(),
    };
    moves[name]();
  }
  $("smaller").addEventListener("click", (e) => { e.currentTarget.blur(); zoomStep(-1); }, listening);
  $("larger").addEventListener("click", (e) => { e.currentTarget.blur(); zoomStep(1); }, listening);
  $("zoom").addEventListener("click", (e) => { e.currentTarget.blur(); setZoom(1); }, listening);
  $("full").addEventListener("click", (e) => { e.currentTarget.blur(); fullScreen(); }, listening);
  $("help").addEventListener("click", (e) => { e.currentTarget.blur(); openHelp(); }, listening);
  document.addEventListener("fullscreenchange", () => $("full").setAttribute("aria-pressed", String(!!document.fullscreenElement)), listening);
  // A pinch: a wheel with Ctrl, for the browsers; a gesture, for Safari.
  document.querySelector("main").addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    pinched *= Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * 0.01);
    if (Math.abs(pinched - 1) > 0.04) { setZoom(zoom * pinched); pinched = 1; }
  }, { passive: false, signal: over.signal });
  let pinched = 1, gesture = 1;
  document.addEventListener("gesturestart", (e) => { e.preventDefault(); gesture = zoom; }, listening);
  document.addEventListener("gesturechange", (e) => { e.preventDefault(); if (e.scale) setZoom(gesture * e.scale); }, listening);
  function fullScreen() {
    const root = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(() => nudge());
    else nudge();
  }
  const KEYS = { Backspace: "close", f: "full", F: "full", "?": "help", c: "note", C: "note", v: "pick", V: "pick", l: "notes", L: "notes", t: "draws", T: "draws", d: "since", D: "since", n: "next note", N: "next note", e: "next place", E: "next place", a: "older", A: "older", ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "open", Escape: "close",
                 " ": "play", "+": "deeper", "=": "deeper", "-": "shallower", b: "bubbles", B: "bubbles", r: "tidy", R: "tidy", "/": "find" };
  // Shift, or the left trigger held: from call to call, to the card beside, all the links of the line.
  const withShift = (name) => ({ open: "data", left: "step left", right: "step right", up: "beside up", down: "beside down", "next note": "previous note", "next place": "previous place" }[name] || name);
  document.addEventListener("keydown", (e) => {
    hideTip();
    if (bar) { barKey(e); return; }
    // The search is open: up, down, Enter and Escape are its own, the rest is typed.
    if (searching) {
      const name = { ArrowUp: "up", ArrowDown: "down", Enter: "open", Escape: "close" }[e.key];
      if (name && !e.isComposing) { e.preventDefault(); command(name); }
      return;
    }
    if (panel) {
      if (e.key !== "Escape" && e.target.closest && e.target.closest("input, textarea, select")) return;        // it is typed
      if (/^n$/i.test(e.key) && (panel === "draws" ? followed : panel === "since" && following()) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); closePanel(); command(e.shiftKey ? "previous note" : "next note"); }
      else if (e.key === "Escape" || (KEYS[e.key] === panel && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); closePanel(); }
      else if (["notes", "draws", "since", "help"].includes(KEYS[e.key]) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); command(KEYS[e.key]); }        // from one to the other
      else if (panel !== "help" && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); selectNote(e.key === "ArrowUp" ? -1 : 1); }
      else if (panel !== "help" && e.key === "Enter" && !e.target.closest("button, summary, a")) { e.preventDefault(); goNote(); }
      return;
    }
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    // Ctrl or Cmd and + - 0: the scale of the table.
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (/^[-+=_]$/.test(e.key) || e.key === "0" || e.code === "Digit0")) {
      e.preventDefault();
      if (/^[-_]$/.test(e.key)) zoomStep(-1); else if (/^[+=]$/.test(e.key)) zoomStep(1); else setZoom(1);
      return;
    }
    // Cmd+Z, Ctrl+Z: back in time; with Shift, forward. By the letter, whatever the keyboard.
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      command(e.shiftKey ? "redo" : "undo");
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (choosing && digitOf(e)) {
      e.preventDefault();
      if (digitOf(e) <= choosing.length) take(digitOf(e) - 1);
      return;
    }
    const plain = KEYS[e.key];
    const name = e.shiftKey ? withShift(plain) : plain;
    if (name) { e.preventDefault(); command(name); }
    else if (choosing) e.preventDefault();
  }, listening);

  // The gamepad (standard mapping): the cross as the arrows, A opens, B closes,
  // X and Y back and forward in time, Start plays, the bumpers set the depth, the
  // right trigger opens the links of the line; the left trigger held, the cross
  // goes from call to call, and to the card beside.
  const PAD = { 12: "up", 13: "down", 14: "left", 15: "right", 0: "open", 1: "close", 2: "undo", 3: "redo",
                9: "play", 4: "shallower", 5: "deeper", 7: "data" };
  const pad = { running: false, prev: {} };
  function poll() {
    if (over.signal.aborted) return;
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
    if (gp) {
      for (const [i, name] of Object.entries(PAD)) {
        const pressed = !!(gp.buttons[i] && gp.buttons[i].pressed);
        const held = !!(gp.buttons[6] && gp.buttons[6].pressed) && Number(i) >= 12;
        if (pressed && !pad.prev[i]) command(held ? withShift(name) : name);
        pad.prev[i] = pressed;
      }
    }
    requestAnimationFrame(poll);
  }
  const usePad = () => { if (!pad.running) { pad.running = true; requestAnimationFrame(poll); } };
  window.addEventListener("gamepadconnected", usePad, listening);
  if (navigator.getGamepads && [...navigator.getGamepads()].some(Boolean)) usePad();

  // ---- a panel over the table: the annotations, the help --------------------------------------------------
  let panel = null;                // its name, while one is open
  function openPanel(name, ...content) {
    stop();
    panel = name;
    $("panel").replaceChildren(...content.filter(Boolean));
    $("panel").dataset.name = name;
    $("panel").hidden = false;
  }
  function closePanel() { panel = null; $("panel").hidden = true; $("panel").replaceChildren(); }
  document.addEventListener("pointerdown", (e) => { if (panel && !e.target.closest("#panel")) closePanel(); }, { capture: true, signal: over.signal });
  const openHelp = () => (panel === "help" ? closePanel() : openPanel("help", $("helptext").content.cloneNode(true)));

  // ---- the annotations ------------------------------------------------------------------------------
  // What the reader says of a card, or of some of its lines: what they are, when they are to be read again
  // and where they are kept is in notes.js. Here: C and a digit lays one on the card at the front, and
  // moves nothing; V chooses lines; the band and the margin of a card show them; L lists them, N goes from
  // one to the next.
  const Notes = window.ArianeNotes, Draw = window.ArianeDraw, project = hooks.key || M.source.project || M.source.describe || "page";
  const whole = () => !hooks.whole || hooks.whole();             // all of the project has been read
  for (const by of [heldBy, drawsBy]) if (!by.has(project)) by.set(project, new Map());
  const held = heldBy.get(project), drawsHeld = drawsBy.get(project);          // the annotations of the project, and its draws, by their uid
  const LOOKS = { commentaire: "k1", code: "k2", "désaccord": "k3", compris: "k4", "pas compris": "k5" };
  const DAY = { day: "numeric", month: "long", year: "numeric" }, dayOf = (at) => new Date(at).toLocaleDateString("fr-FR", DAY);
  const many = (n, one, more = one + "s") => n.toLocaleString("fr-FR") + " " + (n > 1 ? more : one);
  const complain = (text) => { if (hooks.say) hooks.say(text, true); nudge(); };

  // The text of a unit as its card shows it, a line of a module that is folded being blank: what changes there is seen
  // in its own card. And its comments and literal texts, by the lines of this text.
  const shownOf = (rec) => { const folded = foldedIn(rec); return !folded.size ? rec.x || [] : rec.x.map((l, i) => (folded.has(i) ? "" : l)); };
  const marksOn = (rec) => { const folded = foldedIn(rec); return !rec.x ? [] : marksIn(rec).filter((m) => m.l >= rec.l && m.e < rec.l + rec.x.length && !folded.has(m.l - rec.l)).map((m) => [m.l - rec.l, m.col, m.e - rec.l, m.end, m.comment]); };
  // What a unit says, as its fingerprints and its lines are compared with those of another version (see since.js).
  function textOf(u) {
    const rec = U(u);
    return { name: rec.n || rec.q.replace(/<.*$/, "").split(SEP).pop(), lines: shownOf(rec), said: [rec.c, rec.c2 && rec.c2[0]].filter(Boolean), marks: TS ? marksOn(rec) : null };
  }
  const printsOf = (t) => Notes.fingerprints(t.lines, t.name, t.said, t.marks);
  // The two fingerprints of a unit, as it is in the version open.
  const printCache = new Map();
  function printOf(u) {
    if (!printCache.has(u)) printCache.set(u, printsOf(textOf(u)));
    return printCache.get(u);
  }
  // The units that have a body, by its fingerprint: where an entity that has another identifier is found again.
  let bodies = null;
  function unitsLike(h) {
    if (!bodies) {
      bodies = new Map();
      for (let u = 0; u < ids.length; u++) if (U(u).x) { const p = printOf(u).h; if (!bodies.has(p)) bodies.set(p, []); bodies.get(p).push(u); }
    }
    return bodies.get(h) || [];
  }

  // Every annotation, in the version open: { v: what it is (see notes.js view), u: its unit, or null, moved: found
  // again under another name, review: to be read again, at: where its lines are now, or null }.
  const viewed = new WeakMap();
  const viewOf = (n) => { if (!viewed.has(n)) viewed.set(n, Notes.view(n)); return viewed.get(n); };
  let placed = [], onUnits = new Map();
  function survey() {
    placed = [];
    onUnits = new Map();
    for (const n of held.values()) {
      const v = viewOf(n);
      if (!v || v.state === "retirée") continue;
      let u = unitById.get(v.on.id);
      if (u !== undefined && !U(u).x) u = undefined;
      const like = u === undefined && v.on.h && whole() ? unitsLike(v.on.h) : [], moved = like.length === 1;
      if (moved) u = like[0];
      const x = { v, u: u === undefined ? null : u, moved, review: u !== undefined && Notes.toReview(v, printOf(u)), at: u !== undefined && v.lines ? Notes.findLines(v.lines, U(u).x) : null };
      placed.push(x);
      if (x.u !== null) { if (!onUnits.has(x.u)) onUnits.set(x.u, []); onUnits.get(x.u).push(x); }
    }
    for (const list of onUnits.values()) list.sort((a, b) => (a.v.at < b.v.at ? -1 : 1));
    surveyDraws();
  }
  const notesOn = (u) => onUnits.get(u) || [];
  const isOver = (x) => x.v.state === "fermée";
  // Of a unit: its verdict, or null; and what is said of it that still holds.
  function verdictOn(u) { const v = Notes.verdictOf(notesOn(u).map((x) => x.v)); return v && notesOn(u).find((x) => x.v === v); }
  const saidOf = (u) => notesOn(u).filter((x) => !isOver(x) && !Notes.isVerdict(x.v.says)).concat(verdictOn(u) || []);
  // Why it is to be read again, in words.
  function reviewSays(x) {
    if (x.v.on.h === null) return "une marque d'avant, qui ne retenait pas ce qui était écrit";
    const now = printOf(x.u), h = now.h !== x.v.on.h, c = now.c !== x.v.on.c;
    return h && c ? "le code et le commentaire ont changé depuis" : h ? "le code a changé depuis" : "le commentaire a changé depuis";
  }

  // The answer of a session, and what this version shows of it.
  function answered(x) {
    const done = x.u === null ? null : Notes.checked(x.v, printOf(x.u));
    return ["Réponse : " + Notes.answerSays(x.v.answer), done ? el("div", { class: done.ok ? "seen" : "again" }, "Dans cette version, " + done.says + ".") : ""].filter(Boolean);
  }
  // The address of the version that an answer names, at this function; null when it is the one open, or has no address.
  function openedAt(x) {
    const commit = x.v.answer && x.v.answer.commit, here = M.source.version || "";
    if (!commit || !hooks.at || (here && (here.startsWith(commit) || commit.startsWith(here)))) return null;
    return hooks.at(commit, x.u === null ? null : nameOfUnit(x.u));
  }

  // What the reader does is shown at once, then kept: one write after the other, and what is not written yet
  // (its number of writes, by uid) is not lost when the annotations are read again.
  let writing = Promise.resolve(), savedAt = null, stored = true;
  const unwritten = new Map();
  function keep(list, what = "notes") {
    const into = what === "draws" ? drawsHeld : held;
    for (const n of list) {
      into.set(n.uid, into.has(n.uid) ? Notes.join(into.get(n.uid), n) : n);
      unwritten.set(n.uid, (unwritten.get(n.uid) || 0) + 1);
    }
    survey();
    dressAll();
    tendDraw();
    writing = writing.then(() => Notes.store.add(list, what)).then(() => { for (const n of list) unwritten.set(n.uid, unwritten.get(n.uid) - 1); },
      () => complain("Le navigateur refuse de garder les annotations : les sauvegarder (L) avant de fermer la page."));
  }
  const act = (x, does, more) => keep([Notes.after(held.get(x.v.uid), Notes.event(does, more))]);
  // Those that the browser keeps: read at the opening, and when another tab has changed them.
  async function readNotes() {
    const [list, drawn, date, kept] = await Promise.all([Notes.store.load(project), Notes.store.load(project, "draws"), Notes.store.saved(project), Notes.store.kept()]);
    if (over.signal.aborted) return;
    for (const [into, there] of [[held, list], [drawsHeld, drawn]]) {
      const mine = [...into.values()].filter((n) => unwritten.get(n.uid));
      into.clear();
      for (const n of [...there, ...mine]) into.set(n.uid, into.has(n.uid) ? Notes.join(into.get(n.uid), n) : n);
    }
    savedAt = date;
    stored = kept;
    survey();
    dressAll();
    tendDraw();
    if (panel === "notes") openNotes();
    else if (panel === "draws" && !$("panel").contains(document.activeElement)) openDraws();        // unless something is being typed there
  }
  const reread = () => (writing = writing.then(readNotes).catch(() => complain("Les annotations gardées par ce navigateur ne se lisent pas.")));
  writing = Notes.store.adopt(project).catch(() => {});
  reread();
  over.signal.addEventListener("abort", Notes.store.listen((p) => { if (p === project) { reread(); readSeen(); } }));

  // -- on the cards
  // The band says the verdict and the remarks; the margin has a stroke beside the lines annotated; what quoted
  // lines that are no longer there is shown at the head. Nothing else of the card is drawn again.
  function chips(u) {
    const box = el("span", { class: "said-of" }), said = saidOf(u), drawn = drawnAs(u), change = since && since.of.get(u);
    if (change) box.append(el("span", { class: "chip since" + (change.review ? " again" : ""), title: changeSays(change) }, stateSays(change) + (change.review ? " · commentaire à revoir" : ""), el("span", { class: "places" })));
    if (drawn) box.append(el("span", { class: "chip drawn", title: "tirée au sort : numéro " + (drawn.i + 1) + " sur " + followed.list.length }, "tirage " + (drawn.i + 1) + " · " + drawn.r.state));
    for (const says of ["compris", "pas compris", "commentaire", "code", "désaccord"]) {
      const list = said.filter((x) => x.v.says === says), back = list.filter((x) => x.v.state === "répondue"), again = list.filter((x) => x.review || back.includes(x));
      if (!list.length) continue;
      const chip = el("span", { class: "chip " + LOOKS[says] + (again.length ? " again" : "") }, (says === "compris" ? "✓ " : says === "pas compris" ? "? " : "") + says + (list.length > 1 ? " " + list.length : "")
        + (back.length ? " · à relire" : again.length ? " · à revoir" : ""));
      chip.notes = list;
      box.append(chip);
    }
    return box;
  }
  function dress(card, f) {
    const u = f.fn, box = card.querySelector(".title .said-of"), pre = card.querySelector("pre");
    if (box) box.replaceWith(chips(u));
    const lost = saidOf(u).filter((x) => x.v.lines && x.at === null), was = card.querySelector(".quoted");
    const quoted = lost.length ? el("div", { class: "quoted" }, ...lost.map((x) => { const d = el("div", { class: LOOKS[x.v.says] }, el("b", {}, x.v.says), " sur des lignes qui ne sont plus là : ", el("code", {}, x.v.lines.text.join("\n"))); d.notes = [x]; return d; })) : null;
    if (was && quoted) was.replaceWith(quoted); else if (was) was.remove(); else if (quoted && pre) pre.before(quoted);
    if (!pre) return;
    paint(card, f);
    for (const ln of pre.querySelectorAll(".ln.told")) { ln.classList.remove("told"); ln.style.boxShadow = ""; ln.notes = null; }
    const there = saidOf(u).filter((x) => x.at !== null), all = there.length ? [...pre.querySelectorAll(".ln")] : [], touched = new Set();
    for (const x of there) {
      const last = x.at + x.v.lines.text.length - 1, lines = all.filter((ln) => Number(ln.dataset.i) >= x.at && Number(ln.dataset.i) <= last);
      if (!lines.length) lines.push(lineAt(pre, x.at));                   // lines of comment, in bubbles: the line they speak of
      for (const ln of lines) { (ln.notes ||= []).push(x); touched.add(ln); }
    }
    for (const ln of touched) {
      const strokes = [...new Set(ln.notes.map((x) => LOOKS[x.v.says]))].map((k) => `var(--${k})`);
      if (ln.classList.contains("phase")) strokes.push("#6aa36f");
      ln.classList.add("told");
      ln.style.boxShadow = strokes.map((c, i) => `inset ${3 * (i + 1)}px 0 0 ${c}`).join(", ");
    }
  }
  function dressAll() { for (const c of cards.values()) if (c.frame) dress(c.el, c.frame); }

  // What an annotation says, under the pointer, or when N has led to it: until the next key.
  const tip = el("div", { id: "said", hidden: "" });
  document.body.append(tip);
  function told(list) {
    return list.map((x) => el("div", { class: "one " + LOOKS[x.v.says] },
      el("div", { class: "head" }, el("b", {}, x.v.says), ", le " + dayOf(x.v.at) + (x.moved ? ", sous le nom " + x.v.on.q : "")
        + (isOver(x) ? ", fermée" : x.v.state === "répondue" ? ", à relire" : x.v.fix ? ", à corriger" : "")),
      x.review && x.v.state === "ouverte" ? el("div", { class: "again" }, "à revoir : " + reviewSays(x)) : null,
      ...x.v.said.map((t) => (t.note ? el("p", {}, t.note) : el("div", { class: "answer" }, ...(t.answer === x.v.answer ? answered(x) : ["Réponse : " + Notes.answerSays(t.answer)]))))));
  }
  const showTip = (list, box) => sayTip(told(list), box);
  function sayTip(content, box) {
    tip.replaceChildren(...content);
    tip.hidden = false;
    tip.classList.toggle("cut", tip.scrollHeight > tip.clientHeight + 1);        // too long: the list has all of it, and it is said
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(4, Math.min(box.left + 24, innerWidth - w - 8)) + "px";
    tip.style.top = (box.bottom + 6 + h < innerHeight ? box.bottom + 6 : Math.max(4, box.top - 6 - h)) + "px";
  }
  let led = null, shown = null;      // the annotation that N shows, or is about to, until a key or a press; those under the pointer
  function hideTip() { clearTimeout(led); led = shown = null; tip.hidden = true; }
  $("pile").addEventListener("mousemove", (e) => {
    if (e.buttons || bar) return;
    const at = e.target.closest(".chip, .quoted > div") || (e.target.closest(".no") && e.target.closest(".ln.told"));
    if (at && at.notes) { if (shown !== at.notes) { hideTip(); shown = at.notes; showTip(shown, at.getBoundingClientRect()); } } else if (!led) hideTip();
  }, listening);
  $("pile").addEventListener("mouseleave", () => { if (!led) hideTip(); }, listening);
  document.addEventListener("pointerdown", hideTip, { capture: true, signal: over.signal });

  // -- the lines chosen
  // V begins at the line read; up and down extend; the pointer dragged in the margin of the numbers does the
  // same. They are the lines of the card at the front, from one index to the other; anything else gives them up.
  let picking = null;                // { p: the state of the table, id: the card, a: where it began, b: where it is }
  const picked = () => (picking && picking.p === cur() ? [Math.min(picking.a, picking.b), Math.max(picking.a, picking.b)] : null);
  function setPick(a, b) {
    picking = { p: cur(), id: top().id, a, b };
    markPicked();
  }
  function unpick() { if (picking) { picking = null; markPicked(); } }
  function markPicked() {
    const at = picked();
    for (const c of cards.values()) {
      for (const ln of c.el.querySelectorAll(".ln.picked")) ln.classList.remove("picked");
      if (at && c.id === picking.id) for (const ln of c.el.querySelectorAll("pre .ln")) if (Number(ln.dataset.i) >= at[0] && Number(ln.dataset.i) <= at[1]) ln.classList.add("picked");
    }
  }
  function beginPick() {
    if (picked()) { unpick(); return; }
    const pre = cards.get(top().id).el.querySelector("pre"), ln = pre && lineAt(pre, readingIndex(top()));
    if (!ln) { nudge(); return; }
    setPick(Number(ln.dataset.i), Number(ln.dataset.i));
  }
  function extendPick(d) {
    const pre = cards.get(picking.id).el.querySelector("pre"), lines = [...pre.querySelectorAll(".ln")];
    const ln = lines[lines.indexOf(lineAt(pre, picking.b)) + d];
    if (!ln) { nudge(); return; }
    setPick(picking.a, Number(ln.dataset.i));
    inSight(pre, ln);
  }
  function inSight(pre, ln) {
    const h = ln.offsetHeight, y = ln.offsetTop;
    if (y - h < pre.scrollTop) pre.scrollTop = Math.max(0, y - h);
    else if (y + 2 * h > pre.scrollTop + pre.clientHeight) pre.scrollTop = y + 2 * h - pre.clientHeight;
  }
  // A press on a number chooses its line, or no longer; dragged, all the lines up to the pointer. A press elsewhere gives up.
  $("pile").addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".notebar")) return;
    const no = e.target.closest(".ln .no"), card = no && no.closest(".card.top"), was = picked();
    if (!card) { unpick(); return; }
    const pre = card.querySelector("pre"), a = Number(no.closest(".ln").dataset.i), done = new AbortController(), signal = done.signal;
    document.addEventListener("selectstart", (m) => m.preventDefault(), { signal });      // Safari selects the text it goes over
    if (was && was[0] === a && was[1] === a) unpick(); else setPick(a, a);
    document.addEventListener("pointermove", (m) => {
      const r = pre.getBoundingClientRect();
      if (m.clientY > r.bottom) pre.scrollTop += 18; else if (m.clientY < r.top) pre.scrollTop -= 18;
      const ln = (document.elementFromPoint(r.left + 12, Math.max(r.top + 3, Math.min(r.bottom - 3, m.clientY))) || pre).closest(".ln");
      if (ln && pre.contains(ln) && (picked() || Number(ln.dataset.i) !== a)) setPick(a, Number(ln.dataset.i));
    }, { signal });
    for (const end of ["pointerup", "pointercancel"]) document.addEventListener(end, () => done.abort(), { signal });
  }, listening);

  // -- the bar
  // C opens it at the bottom of the card at the front, over it: nothing moves. A digit says what the annotation
  // is, and closes it. Anything else typed begins its note; Enter ends the note, then a digit. Up and down choose an
  // annotation that is there already, and Enter offers what can be done with it.
  let bar = null;                    // { u, id, at: the lines chosen, mode: "say" | "write" | "act", text, on: the annotation chosen, or null, k, then }
  const drafts = new Map();          // the notes begun and left there, by the identifier of what they speak of
  const DIGITS = /^Digit([1-9])$/;
  // The digit of a key: by its place, with Shift or without (on a French keyboard, the digits ask for it); or by what it writes.
  const digitOf = (e) => { const m = DIGITS.exec(e.code || "") || /^([1-9])$/.exec(e.key); return m ? Number(m[1]) : 0; };
  function openBar() {
    const f = top(), c = cards.get(f.id);
    bar = { u: f.fn, id: f.id, at: picked(), mode: "say", text: drafts.get(ids[f.fn]) || "", on: null, k: 0, then: null, el: el("div", { class: "notebar", role: "dialog", "aria-label": "annoter" }) };
    hideTip();
    c.el.append(bar.el);
    drawBar();
  }
  function closeBar(drop) {
    if (!bar) return;
    const { u, text, then } = bar;
    if (drop || then || !text.trim()) drafts.delete(ids[u]); else drafts.set(ids[u], text);
    bar.el.remove();
    bar = null;
  }
  // What can be done with an annotation there already: [what, its words, what it does].
  function actsOf(x) {
    const open = x.v.state === "ouverte", out = [], href = openedAt(x);
    const write = (then) => () => { bar.mode = "write"; bar.text = ""; bar.then = then; drawBar(); };
    const note = ["noter", "ajouter une note", write((text) => { if (text) act(x, "noter", { text }); })];
    if (open) out.push(note);
    if (open && x.review) out.push(["maintenir", "toujours vrai", () => { act(x, "maintenir", { on: anchorOf(x.u), lines: x.at === null ? null : linesAt(x.u, x.at, x.at + x.v.lines.text.length - 1) }); closeBar(true); }]);
    if (!isOver(x)) out.push(["fermer", "fermer", () => { act(x, "fermer"); closeBar(true); }]);
    const again = (does) => write((text) => act(x, does, { text, on: anchorOf(x.u), lines: x.at === null ? x.v.lines : linesAt(x.u, x.at, x.at + x.v.lines.text.length - 1) }));
    if (!open) out.push(["rouvrir", "rouvrir", again("rouvrir")]);
    if (Notes.canFix(x.v)) out.push(["corriger", "faire corriger", again("corriger")]);
    if (x.v.state === "répondue") out.push(note);
    if (href && x.v.state === "répondue") out.push(["ouvrir", "ouvrir " + x.v.answer.commit.slice(0, 10), () => { closeBar(true); writing.then(() => location.assign(href)); }]);
    if (open && !x.v.exported) out.push(["retirer", "retirer", () => { act(x, "retirer"); closeBar(true); }]);
    return out;
  }
  // The closed ones above, the last ones nearest; the one that N has led to is the nearest.
  const rowsOf = (u) => { const order = (x) => (isOver(x) ? 0 : x.v.uid === tour.at ? 2 : 1); return notesOn(u).slice().sort((a, b) => order(a) - order(b)); };
  const rowSays = (x) => [el("b", { class: LOOKS[x.v.says] }, x.v.says), x.at === null ? "" : " l. " + (U(x.u).l + x.at) + (x.v.lines.text.length > 1 ? "–" + (U(x.u).l + x.at + x.v.lines.text.length - 1) : ""),
    isOver(x) ? " · fermée" : x.v.state === "répondue" ? " · à relire" : x.v.fix ? " · à corriger" : "", x.review && x.v.state === "ouverte" ? el("span", { class: "again" }, " · à revoir") : "", x.v.texts.length ? " · « " + x.v.texts.join(" / ") + " »" : "",
    x.v.state === "répondue" ? el("div", { class: "answer" }, ...answered(x)) : ""];
  function drawBar() {
    const { u, at, mode, on } = bar, rows = rowsOf(u), acts = mode === "act" ? actsOf(on) : [];
    const about = at ? "lignes " + (U(u).l + at[0]) + (at[1] > at[0] ? " à " + (U(u).l + at[1]) : "") + " de " + U(u).q : U(u).q;
    const keyed = (k, text, look, go) => { const b = el("button", { type: "button", class: look }, el("kbd", {}, String(k)), " " + text); b.addEventListener("click", (e) => { e.stopPropagation(); go(); }); return b; };
    const field = mode === "write" ? el("textarea", { rows: "2", maxlength: "20000", "aria-label": "la note" }) : null;
    bar.el.replaceChildren(...[
      rows.length && mode !== "write" ? el("ol", { class: "there" }, ...rows.map((x) => { const li = el("li", { class: x === on ? "selected" : "" }, ...rowSays(x)); li.addEventListener("click", (e) => { e.stopPropagation(); bar.on = x; bar.mode = "act"; bar.k = 0; drawBar(); }); return li; })) : null,
      field || (bar.text.trim() && mode === "say" ? el("p", { class: "text" }, "« " + bar.text.trim() + " »") : null),
      mode === "act" ? el("div", { class: "kinds" }, ...acts.map(([, text, go], i) => keyed(i + 1, text, i === bar.k ? "selected" : "", go)))
        : mode === "say" ? el("div", { class: "kinds" }, ...Notes.SAYS.map((says, i) => keyed(i + 1, says, LOOKS[says], () => lay(i))), canPass(u) ? keyed(Notes.SAYS.length + 1, "passer (tirage)", "", pass) : null) : null,
      el("p", { class: "note" }, mode === "write" ? "Entrée finit la note (Maj Entrée : une autre ligne) ; Échap y renonce." : mode === "act" ? "Un chiffre, ou ↑ ↓ et Entrée ; Échap revient."
        : about + " : un chiffre annote ; un texte commence une note, Entrée la finit" + (rows.length ? " ; ↑ choisit une annotation" : "") + " ; Échap renonce."),
    ].filter(Boolean));
    // Over the bottom of the card, or of the window when the card goes beyond it: where it lies, even if it is still coming.
    const card = bar.el.parentNode;
    bar.el.style.bottom = Math.max(0, $("pile").getBoundingClientRect().top + card.offsetTop + card.offsetHeight - innerHeight + 4) + "px";
    const chosen = bar.el.querySelector(".there .selected") || bar.el.querySelector(".there li:last-child");
    if (chosen) chosen.scrollIntoView({ block: "nearest" });
    if (field) {
      field.value = bar.text;
      field.addEventListener("input", () => { bar.text = field.value; });
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    }
  }
  function barKey(e) {
    const { mode } = bar, stay = () => e.preventDefault();
    if (e.isComposing) return;
    if (mode === "write") {
      if (e.key === "Enter" && !e.shiftKey) {
        stay();
        const { then } = bar, text = bar.text.trim();
        if (then) { then(text); closeBar(true); } else { bar.mode = "say"; drawBar(); }
      } else if (e.key === "Escape") { stay(); bar.text = ""; bar.mode = bar.then ? "act" : "say"; bar.then = null; drawBar(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = digitOf(e), rows = rowsOf(bar.u), acts = mode === "act" ? actsOf(bar.on) : null;
    if (e.key === "Escape") { stay(); if (acts) { bar.mode = "say"; drawBar(); } else closeBar(true); }
    else if (k === Notes.SAYS.length + 1 && !acts && canPass(bar.u)) { stay(); pass(); }
    else if (k && k <= (acts || Notes.SAYS).length) { stay(); if (acts) acts[k - 1][2](); else lay(k - 1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      stay();
      const d = e.key === "ArrowUp" ? -1 : 1;
      if (acts) bar.k = (bar.k + d + acts.length) % acts.length;
      else { const i = (bar.on ? rows.indexOf(bar.on) : rows.length) + d; if (i < 0 || i > rows.length) { nudge(); return; } bar.on = rows[i] || null; }
      drawBar();
    } else if (e.key === "Enter") {
      stay();
      if (acts) acts[bar.k][2](); else if (bar.on) { bar.mode = "act"; bar.k = 0; drawBar(); } else { bar.mode = "write"; drawBar(); }
    } else if (!acts && (e.key.length === 1 || e.key === "Dead" || e.key === "Process")) { bar.mode = "write"; bar.on = null; drawBar(); }      // the key goes on, into the note
  }
  document.addEventListener("pointerdown", (e) => { if (bar && !e.target.closest(".notebar")) closeBar(); }, { capture: true, signal: over.signal });

  // A function drawn that will not be read: it is counted, and none takes its place.
  const canPass = (u) => { const x = drawnAs(u); return !!x && x.r.state === "à lire"; };
  function pass() { const { u } = bar; closeBar(); actDraw(followed.v.uid, "passer", { fn: ids[u] }); }

  // -- laying one
  const linesAt = (u, a, b) => ({ at: a, text: U(u).x.slice(a, b + 1) });
  const anchorOf = (u) => ({ id: ids[u], q: U(u).q, file: M.files && U(u).f !== undefined ? M.files[U(u).f] : "", line: U(u).l, commit: M.source.version || M.source.describe || "", ...printOf(u) });
  // The annotation of the bar, of the i-th kind. What is understood is a whole card. A verdict takes the place of the one before.
  function lay(i) {
    const says = Notes.SAYS[i], { u, at, text } = bar;
    const note = Notes.lay(project, { says, on: anchorOf(u), lines: at && says !== "compris" ? linesAt(u, ...at) : null, path: pile().map((f) => U(f.fn).q), text: text.trim() }, [...held.keys()]);
    const before = Notes.isVerdict(says) ? notesOn(u).filter((x) => Notes.isVerdict(x.v.says) && !isOver(x)) : [];
    closeBar(true);
    unpick();
    keep([note, ...before.map((x) => Notes.after(held.get(x.v.uid), Notes.event("fermer")))]);
  }

  // -- the list
  // The order of the walk: the functions as the entry reaches them, in depth; then the rest, by file and line.
  let ranks = null;
  function rankOf(u) {
    if (!ranks) {
      ranks = new Map();
      const stack = entries.slice().reverse();
      while (stack.length) {
        const fn = stack.pop();
        if (ranks.has(fn)) continue;
        ranks.set(fn, ranks.size);
        stack.push(...steps(fn).flatMap((s) => s.t).reverse());
      }
    }
    return ranks.has(u) ? ranks.get(u) : Infinity;
  }
  const inWalk = (a, b) => { const x = rankOf(a.u), y = rankOf(b.u); return x !== y ? (x < y ? -1 : 1) : a.v.on.file !== b.v.on.file ? (a.v.on.file < b.v.on.file ? -1 : 1) : a.v.on.line - b.v.on.line || (a.at || 0) - (b.at || 0) || (a.v.at < b.v.at ? -1 : 1); };
  // [title, its annotations, folded]: every one is in one group.
  function groups() {
    const kinds = { read: [], review: [], open: [], lost: [], later: [], valid: [], over: [] };
    for (const x of placed) {
      const { v } = x, valid = v.says === "compris";
      kinds[isOver(x) ? "over" : x.u === null ? (whole() ? "lost" : "later") : v.state === "répondue" ? "read" : x.review ? "review" : valid ? "valid" : "open"].push(x);
    }
    for (const list of Object.values(kinds)) list.sort(inWalk);
    return [["À relire", kinds.read], ["À revoir", kinds.review], ["Ouvertes", kinds.open], ["Sans objet", kinds.lost], ["Pas encore lues dans cette version", kinds.later], ["Comprises", kinds.valid, true], ["Fermées", kinds.over, true]];
  }
  // To the card of an annotation, by the shortest way, at its lines; the card at the front stays, if it is that one.
  let tour = { uids: [], at: null };
  const tourOf = () => groups().slice(0, 3).flatMap(([, list]) => list);
  // Something shown beside a place of the card at the front, once the card is where it goes: find(its element), show(the box of the place).
  function sayThere(find, show) {
    hideTip();
    const say = () => {
      const c = cards.get(top().id);
      if (!c) return;
      if (c.el.getAnimations().some((a) => a.playState === "running")) { led = setTimeout(say, 60); return; }
      const at = find(c.el);
      if (at) show(at.getBoundingClientRect());
    };
    led = setTimeout(say, 30);
  }
  function visit(x) {
    tour = { uids: tourOf().map((y) => y.v.uid), at: x.v.uid };
    if (x.u === null) { nudge(); return false; }
    if (top().fn !== x.u) openWay({ cards: wayTo({ u: x.u, key: null, l: U(x.u).l }).cards, read: x.at === null ? null : readAt({ u: x.u, line: U(x.u).l + x.at }) });
    if (x.at !== null) { reading = { p: cur(), i: x.at }; markCursor(); }
    sayThere((card) => [...card.querySelectorAll(".chip, .quoted > div, .ln.told")].reverse().find((y) => y.notes && y.notes.some((z) => z.v === x.v)), (box) => showTip([x], box));
    return true;
  }
  // N: the next of the list as it was when one went to the last one, since what was done there may have taken it
  // elsewhere, or out of the list; at the end, round to the other.
  function nextNote(d) {
    if (followed) return nextDrawn(d);
    if (following()) return nextChange(d);
    const now = tourOf(), from = tour.uids.indexOf(tour.at), rest = from < 0 ? [] : d > 0 ? tour.uids.slice(from + 1) : tour.uids.slice(0, from).reverse();
    if (!now.length) { nudge(); return false; }
    const next = rest.map((uid) => now.find((x) => x.v.uid === uid)).find(Boolean);
    if (!next && from >= 0) nudge();
    return visit(next || now[d > 0 ? 0 : now.length - 1]);
  }

  const today = () => new Date().toLocaleDateString("sv-SE");
  function give(name, text, type) {
    const a = el("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const fileOf = () => project.replace(/^[^:]*:/, "").replace(/[^\p{L}\p{N}.-]+/gu, "-");
  // The demands of a batch that can go in its file: open, and there in this version. Those that went already wait
  // for their answer: they go again only if the reader asks for it, or has added something since.
  let resend = false;
  const demandsOf = (batch) => placed.filter((x) => Notes.batchOf(x.v) === batch && x.v.state === "ouverte" && x.u !== null).sort(inWalk);
  function fileFor(batch, list) {
    const names = Notes.names([...held.keys()]);
    return Notes.batchText(batch, { project: M.source.project || M.source.describe, version: M.source.version, date: dayOf(Date.now()) }, list.map((x) => {
      const { v, u, at } = x, rec = U(u), l = rec.l + (at || 0), n = at === null ? 1 : v.lines.text.length;
      return { name: names.get(v.uid), v, q: rec.q, place: (M.files ? M.files[rec.f] : "") + ":" + l + (n > 1 ? "-" + (l + n - 1) : ""), commit: M.source.version || "", id: ids[u], path: v.path,
        review: x.review ? reviewSays(x) : "", lines: v.lines && v.lines.text, comment: rec.c || "", other: rec.c2 ? { text: rec.c2[0], place: M.files[rec.c2[1]] + ":" + rec.c2[2] } : null };
    }));
  }
  const exported = (batch, list) => keep(list.map((x) => Notes.after(held.get(x.v.uid), Notes.event("exporter", { batch: batch.name }))));
  // What there is to give to a session, batch by batch.
  function batchesPart() {
    const demands = Notes.BATCHES.map((batch) => [batch, demandsOf(batch)]).filter(([, l]) => l.length), gone = demands.flatMap(([, l]) => l).filter((x) => x.v.sent).length;
    if (!demands.length) return null;
    const tick = el("input", { type: "checkbox" });
    tick.checked = resend;
    tick.addEventListener("change", () => { resend = tick.checked; openNotes(); });
    return el("section", { class: "batches" }, el("h3", {}, "À donner à une session"), ...demands.map(([batch, l]) => {
      const list = l.filter((x) => resend || !x.v.sent), n = many(list.length, "demande"), title = el("b", {}, batch.title);
      if (!list.length) return el("p", {}, title, " : " + many(l.length, "demande exportée", "demandes exportées") + ", sans réponse pour l'instant");
      const out = el("button", { type: "button" }, "Exporter"), copy = el("button", { type: "button" }, "Copier");
      out.addEventListener("click", () => { give(batch.file + "-" + fileOf() + "-" + today() + ".md", fileFor(batch, list), "text/markdown"); exported(batch, list); openNotes(batch.title + " : " + many(list.length, "demande exportée", "demandes exportées") + "."); });
      copy.addEventListener("click", () => { navigator.clipboard.writeText(fileFor(batch, list)).then(() => { exported(batch, list); openNotes(batch.title + " : " + many(list.length, "demande copiée", "demandes copiées") + "."); }, () => nudge()); });
      return el("p", { "data-batch": batch.name }, title, " : " + n + " ", out, " ", copy);
    }), gone ? el("label", {}, tick, " avec " + many(gone, "demande déjà exportée", "demandes déjà exportées")) : null);
  }

  // A text given back: the answers of a session, or a backup. What was read of it is said in the list.
  async function takeText(text) {
    try {
      const line = Draw.readLine(text);
      if (line && !/^\s*[{[]/.test(text)) { await replay(line); return; }
      if (/^\s*[{[]/.test(text)) {
        const read = Notes.readBackup(text), { notes } = read, kept = Draw.clean(read.draws), wrong = read.wrong + kept.wrong, others = [...notes, ...kept.draws].filter((n) => n.project !== project).length;
        const more = await Notes.store.add(notes), drawn = await Notes.store.add(kept.draws, "draws");
        await reread();
        openNotes(many(notes.length, "annotation lue", "annotations lues") + ", dont " + more + (more > 1 ? " nouvelles ou complétées" : " nouvelle ou complétée")
          + (kept.draws.length ? " ; " + many(kept.draws.length, "tirage lu", "tirages lus") + ", dont " + drawn + (drawn > 1 ? " nouveaux ou complétés" : " nouveau ou complété") : "") + (others ? " ; " + others + " d'un autre projet" : "") + (wrong ? " ; " + many(wrong, "partie illisible", "parties illisibles") + ", laissées de côté" : "") + ".");
        return;
      }
      const read = Notes.readAnswers(text);
      if (!read.length) throw new Error("Rien à lire dans ce texte : ni demande « A-… », ni sauvegarde d'Ariane.");
      await writing;                      // those that the browser keeps are held
      const r = Notes.take(held, read), some = (list) => { const l = [...new Set(list)]; return l.slice(0, 20).join(", ") + (l.length > 20 ? " et " + (l.length - 20) + " autres" : ""); };
      if (r.notes.length) { keep(r.notes); tour.at = null; suspend(true); }              // N begins again, at the first of them
      openNotes([r.notes.length ? many(r.notes.length, "réponse à relire", "réponses à relire") + (followed ? " : un tirage est en cours, et N le suit ; la liste mène à chacune." : " : N mène de l'une à l'autre" + (since && since.read.length ? " ; D reprend les changements." : ".")) : "Aucune réponse nouvelle.",
        r.again.length && many(r.again.length, "réponse déjà lue", "réponses déjà lues") + ".", r.none.length && "Sans réponse : " + some(r.none) + ".",
        ...r.wrong.slice(0, 20).map(([name, what]) => "Réponse illisible, " + name + " : « " + what + " »."), r.wrong.length > 20 && "Et " + (r.wrong.length - 20) + " autres réponses illisibles.",
        r.older.length && "Donnée avant la réouverture, donc laissée de côté : " + some(r.older) + ".", r.closed.length && "N'attend plus de réponse : " + some(r.closed) + ".",
        r.unknown.length && "Clé inconnue ici : " + some(r.unknown) + "."].filter(Boolean));
    } catch (e) { openNotes(e.message || String(e)); }
  }
  const takeFile = (file) => file.text().then(takeText, () => openNotes("Ce fichier ne se lit pas."));
  // Dropped anywhere on the table, or pasted when the list is open.
  document.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); }, { signal: over.signal });
  document.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files.length) takeFile(e.dataTransfer.files[0]); }, { signal: over.signal });
  document.addEventListener("paste", (e) => { const text = panel === "notes" && e.clipboardData.getData("text/plain"); if (text) { e.preventDefault(); takeText(text); } }, { signal: over.signal });

  function openNotes(message) {
    const at = panel === "notes" ? $("panel").scrollTop : 0, open = panel === "notes" ? [...$("panel").querySelectorAll("details")].map((d) => d.open) : [];
    const all = [...held.values()].map(viewOf).filter((v) => v && v.state !== "retirée"), fresh = (v) => !savedAt || v.last > savedAt, since = all.filter(fresh).length, drawn = draws.filter((x) => fresh(x.v)).length;
    const reached = F.filter((rec) => rec && !rec.o).length, understood = F.filter((rec, u) => { const x = rec && !rec.o && verdictOn(u); return x && x.v.says === "compris" && !x.review; }).length;
    const row = (x) => {
      const { v, u } = x, li = el("li", { class: x.u === null ? "gone" : "" }, el("b", { class: LOOKS[v.says] }, v.says), " ", el("span", { class: "name" }, u === null ? v.on.q : U(u).q),
        el("span", { class: "why" }, (u === null || !M.files ? v.on.file + (v.on.line ? ", l. " + v.on.line : "") : M.files[U(u).f] + ", l. " + (U(u).l + (x.at || 0)))
          + (x.moved ? " · annotée sous le nom " + v.on.q : "") + (x.review && v.state === "ouverte" ? " · " + reviewSays(x) : "") + (v.fix && v.state === "ouverte" ? " · à corriger" : "") + (v.sent && v.state === "ouverte" ? " · exportée le " + dayOf(v.sent) : "") + v.texts.map((t) => " · « " + t + " »").join("")));
      if (v.answer) li.append(el("div", { class: "answer" }, ...answered(x)));
      const href = v.state === "répondue" && openedAt(x);
      if (href) { const a = el("a", { href }, "ouvrir " + v.answer.commit.slice(0, 10)); a.addEventListener("click", (e) => e.stopPropagation()); li.append(a); }
      if (v.lines && x.at === null) li.append(el("code", {}, v.lines.text.join("\n")));
      if (u === null && !isOver(x) && whole()) li.append(el("button", { type: "button", onclick: (e) => { e.stopPropagation(); act(x, "fermer"); openNotes(); } }, "Fermer"));
      li.go = () => { closePanel(); suspend(true); visit(x); };
      li.addEventListener("click", () => { if (u === null) nudge(); else li.go(); });
      return li;
    };
    const file = el("input", { type: "file", accept: ".md,.txt,.json,text/markdown,text/plain,application/json", hidden: "" });
    file.addEventListener("change", () => { if (file.files.length) takeFile(file.files[0]); });
    const saveAll = () => {
      const when = new Date().toISOString();
      give("annotations-" + fileOf() + "-" + today() + ".json", Notes.backup([...held.values()], [...drawsHeld.values()]), "application/json");
      savedAt = when;
      Notes.store.saveNow(project, when).catch(() => {});
      openNotes("Sauvegarde écrite : " + many(all.length, "annotation") + (draws.length ? " et " + many(draws.length, "tirage") : "") + ".");
    };
    openPanel("notes", el("h2", {}, "Annotations"),
      message ? el("div", { class: "message", role: "status" }, ...[].concat(message).map((t) => el("p", {}, t))) : null,
      el("p", { class: "note" }, many(understood, "fonction comprise", "fonctions comprises") + " sur " + many(reached, "atteinte") + ". "
        + (!stored ? "Ce navigateur ne garde rien ici : sauvegarder avant de fermer la page." : since || drawn ? [since && many(since, "annotation posée ou modifiée", "annotations posées ou modifiées"), drawn && many(drawn, "tirage")].filter(Boolean).join(" et ") + (savedAt ? " depuis la sauvegarde du " + dayOf(savedAt) + "." : ", jamais sauvegardé" + (since ? "es" : drawn > 1 ? "s" : "") + ".") : all.length || draws.length ? "Tout est sauvegardé depuis le " + dayOf(savedAt) + "." : "")),
      ...(placed.length ? groups().filter(([, l]) => l.length).map(([title, l, folded], i) => { const ol = el("ol", {}, ...l.map(row)), head = title + " (" + l.length + ")";
        if (!folded) return el("section", {}, el("h3", {}, head), title === "Sans objet" ? el("p", { class: "note" }, "Ce qu'elles visaient n'est pas dans cette version, telle qu'elle est lue ici : retiré, réécrit et renommé à la fois, ou hors de ce que les réglages atteignent.") : null, ol);
        return el("details", { "data-title": title }, el("summary", {}, head), ol); }) : [el("p", {}, "Aucune annotation. C, puis un chiffre, annote la carte au front.")]),
      batchesPart(),
      el("p", { class: "buttons" },
        all.length || draws.length ? el("button", { type: "button", onclick: saveAll }, "Sauvegarder") : null,
        el("button", { type: "button", onclick: () => file.click() }, "Lire des réponses ou une sauvegarde"), el("button", { type: "button", onclick: () => openDraws() }, "Tirage au sort (T)"), file),
      el("p", { class: "note" }, "Le fichier peut aussi être déposé sur la page, ou son texte collé ici."));
    [...$("panel").querySelectorAll("details")].forEach((d, i) => { if (open[i]) d.open = true; });
    $("panel").scrollTop = message ? 0 : at;            // what is said is at the head
    tour = { uids: tourOf().map((x) => x.v.uid), at: tour.at };
    selectNote(0);
  }
  // In the list, the arrows and Enter.
  const noteRows = () => [...$("panel").querySelectorAll("li, tr")].filter((li) => li.go && li.offsetParent !== null);
  function selectNote(d) {
    const rows = noteRows(), i = rows.findIndex((li) => li.classList.contains("selected")), to = rows[Math.max(0, Math.min(rows.length - 1, i + d))];
    if (i >= 0) rows[i].classList.remove("selected");
    if (!to) return;
    to.classList.add("selected");
    if (d) to.scrollIntoView({ block: "nearest" });
  }
  const goNote = () => { const li = noteRows().find((x) => x.classList.contains("selected")); if (!li) nudge(); else if (li.classList.contains("gone")) nudge(); else li.go(); };
  // For tests: what is known of every annotation, and what the reader is doing.
  const notesNow = () => placed.map((x) => ({ uid: x.v.uid, says: x.v.says, state: x.v.state, review: x.review, moved: x.moved, on: x.u === null ? null : U(x.u).q, id: x.v.on.id, at: x.at, lines: x.v.lines, texts: x.v.texts, exported: x.v.exported, sent: x.v.sent, round: x.v.round, fix: x.v.fix, answer: x.v.answer, h: x.v.on.h, c: x.v.on.c }));

  // ---- the draws ------------------------------------------------------------------------------------------
  // Functions drawn from all those that the entries reach, to be read one after the other: how they are drawn and what
  // is said of them is in draw.js. Here: T opens the panel, which draws, shows what was found, and closes; as long
  // as a draw is followed, the header says where it is, N goes from one of its functions to the next, and the time
  // spent on each is measured.
  const version = M.source.version || M.source.describe || "", FOLLOWS = "ariane.draw:" + project;
  let everyone = null;
  // What is drawn from: every function reached, out of the infrastructure, { id, u, lines: how many hold code }; and a module
  // that runs something when it is loaded: one that only declares has nothing to read, nor has a page.
  function population() {
    everyone ||= F.flatMap((rec, u) => (rec && !rec.o && (!rec.m || (rec.m === 1 && steps(u).length)) && unitById.get(ids[u]) === u ? [{ id: ids[u], u, lines: Notes.codeLines(shownOf(rec), TS ? marksOn(rec) : null) }] : []));
    return everyone;
  }
  // The draws of the project, from the first: { v (see draw.js view), rank: on its commit, here: its functions are in this
  // version, list: what was found, computed when it is asked for }; and the one that is followed, or null.
  let draws = [], followed = null, follows = null;
  try { follows = localStorage.getItem(FOLLOWS); } catch (e) { /* the last one open */ }
  function surveyDraws() {
    const views = [...drawsHeld.values()].map(Draw.view).filter(Boolean).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.uid < b.uid ? -1 : 1));
    draws = views.map((v) => {
      let list = null;
      return { v, rank: Draw.nth(v, views), here: v.commit === version && v.drawn.every((f) => unitById.has(f.id)), get list() { return (list ||= Draw.found(v, [...held.values()])); } };
    });
    const open = draws.filter((x) => x.here && !x.v.closed);
    followed = follows === "none" ? null : open.find((x) => x.v.uid === follows) || open[open.length - 1] || null;
  }
  function followDraw(uid) {
    follows = uid || "none";
    try { localStorage.setItem(FOLLOWS, follows); } catch (e) { /* as long as the page */ }
    survey();
    dressAll();
    tendDraw();
  }
  const actDraw = (uid, does, more) => keep([Notes.after(drawsHeld.get(uid), Notes.event(does, more))], "draws");
  const unitOfDrawn = (r) => unitById.get(r.f.id);
  // Of a unit: what was drawn, { r, i: its place }, or null.
  function drawnAs(u) {
    const i = followed ? followed.list.findIndex((r) => unitOfDrawn(r) === u) : -1;
    return i < 0 ? null : { r: followed.list[i], i };
  }
  const firstLeft = () => followed.list.findIndex((r) => r.state === "à lire");

  // The time: it runs from the moment a function drawn is at the front, whatever is opened after it, until it has its
  // verdict or is passed, or another one is read. timed: { uid: the draw, id: the function, again: it had been passed }.
  const watchHand = Draw.stopwatch(), clock = () => performance.now();
  let timed = null;
  function timeTo(next) {
    const was = timed, ms = was ? watchHand.take(clock()) : 0;
    timed = next;
    if (!next) watchHand.stop(clock()); else if (!document.hidden) watchHand.run(clock());
    if (was && ms >= 1000) actDraw(was.uid, "temps", { fn: was.id, ms });
  }
  const pauseTime = () => { if (timed) { timeTo(timed); watchHand.stop(clock()); } };
  // What the header says of the draw, and whose time runs, after anything has changed.
  function tendDraw() {
    const b = $("draw"), left = followed ? firstLeft() : -1;
    if (timed) {
      const r = followed && followed.v.uid === timed.uid ? followed.list.find((x) => x.f.id === timed.id) : null;
      if (!r || r.state === "lue" || (r.state === "passée" && !timed.again)) timeTo(null);
    }
    if (followed && left >= 0 && unitOfDrawn(followed.list[left]) === top().fn && (!timed || timed.id !== followed.list[left].f.id)) timeTo({ uid: followed.v.uid, id: followed.list[left].f.id, again: false });
    if (!b) return;
    b.hidden = !followed;
    if (followed) { const at = timed ? followed.list.findIndex((r) => r.f.id === timed.id) : left; b.textContent = "Tirage : " + (at < 0 ? "fini, à clore" : at + 1 + " sur " + followed.list.length); }
  }
  for (const type of ["keydown", "pointermove", "pointerdown", "wheel"]) document.addEventListener(type, () => watchHand.gesture(clock()), { capture: true, passive: true, signal: over.signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseTime(); else if (timed) watchHand.run(clock()); }, listening);
  window.addEventListener("pagehide", pauseTime, listening);
  if ($("draw")) $("draw").addEventListener("click", (e) => { e.currentTarget.blur(); openDraws(); }, listening);

  // To the i-th function, by the shortest way.
  function visitDrawn(i) {
    const r = followed.list[i], u = unitOfDrawn(r);
    if (top().fn !== u) openWay({ cards: wayTo({ u, key: null, l: U(u).l }).cards, read: null });
    if (r.state === "passée") timeTo({ uid: followed.v.uid, id: r.f.id, again: true });
    tendDraw();
    return true;
  }
  // N: the first one that is still to be read, and when there is none, the balance; Shift and N: the one before.
  function nextDrawn(d) {
    const { list } = followed, at = list.findIndex((r) => unitOfDrawn(r) === top().fn), left = firstLeft();
    if (d < 0) { const from = at >= 0 ? at : left >= 0 ? left : list.length; if (from) return visitDrawn(from - 1); nudge(); return false; }
    if (left < 0) { openDraws(); return false; }
    if (at !== left) return visitDrawn(left);
    const chip = cards.get(top().id).el.querySelector(".chip.drawn");
    nudge();
    hideTip();
    if (chip) sayTip([el("p", {}, "Cette fonction attend un verdict : C, puis 4 (compris) ou 5 (pas compris). C, puis 6, la passe.")], chip.getBoundingClientRect());
    led = setTimeout(hideTip, 6000);
    return false;
  }

  // One more draw, kept from now on. asked: { of, n }, and seed, digest, size when it is done again.
  async function drawNow(asked) {
    if (!whole()) { openDraws("On ne peut tirer que quand tout le projet est lu."); return null; }
    const all = population().filter((f) => asked.of === "fonctions" || f.lines), lines = all.reduce((s, f) => s + f.lines, 0), most = Math.min(Draw.MOST, asked.of === "lignes" ? lines : all.length);
    if (!Number.isInteger(asked.n) || asked.n < 1 || asked.n > most) { openDraws(most ? "Il faut un nombre entre 1 et " + most + "." : "Il n'y a rien à tirer ici."); return null; }
    const seed = asked.seed || Draw.seed(), byId = new Map(all.map((f) => [f.id, f]));
    const [digest, got] = await Promise.all([Draw.condensate(asked.of, all), Draw.pick(asked.of, asked.n, seed, version, all)]);
    if (over.signal.aborted) return null;
    const drawn = got.map(({ id, times }) => { const f = byId.get(id), { commit, ...anchor } = anchorOf(f.u); return { ...anchor, lines: f.lines, times }; });
    const other = !!asked.seed && (asked.digest !== digest || asked.size !== all.length);
    const e = Notes.event("tirer", { of: asked.of, n: asked.n, seed, commit: version, from: entries.map((u) => F[u].q), page: (hooks.at && hooks.at(version, null)) || "", size: all.length, lines, digest, replayed: !!asked.seed, other, drawn });
    looked = null;
    keep([{ uid: e.id, project, events: [e] }], "draws");
    followDraw(e.id);
    openDraws(["Tiré : " + many(drawn.length, "fonction") + " à lire, " + many(drawn.reduce((s, f) => s + f.lines, 0), "ligne") + " de code. N ouvre la première."].concat(
      other ? "Attention : la population n'est pas celle du tirage d'origine (" + many(all.length, "fonction") + " ici, " + asked.size.toLocaleString("fr-FR") + " là-bas). Les fonctions tirées peuvent être différentes." : []));
    return e.id;
  }
  // The line that another reader has given.
  function replay(line) {
    const open = line.page ? [" ", el("a", { href: line.page }, "Ouvrir cette version"), ", puis y coller la ligne."] : [];
    if (line.project !== project) { openDraws([["Ce tirage est celui d'un autre projet, " + line.project.replace(/^[^:]*:/, "") + ".", ...open]]); return null; }
    if (line.commit !== version) { openDraws([["Ce tirage est celui d'une autre version, " + line.commit + ".", ...open]]); return null; }
    return drawNow(line);
  }

  // -- the panel
  let looked = null;                 // the draw whose balance is shown, when it is not the one followed
  const REMARKS = { commentaire: ["commentaire", "k1"], code: ["code", "k2"], conforme: ["désaccord", "k3"], "défaut": ["défaut confirmé", "k3"] };
  function balancePart(x) {
    const { v, list, rank } = x, { head, rows, notes } = Draw.balance(v, list, rank), mine = x === followed, left = list.findIndex((r) => r.state === "à lire");
    const button = (text, go, look = "") => { const b = el("button", { type: "button", class: look }, text); b.addEventListener("click", () => go(b)); return b; };
    const shut = (b) => {
      const n = list.filter((r) => r.state === "à lire").length;
      if (n && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = n > 1 ? "Clore : les " + n + " qui restent seront passées" : "Clore : celle qui reste sera passée"; return; }
      looked = v.uid;
      if (mine) timeTo(null);
      actDraw(v.uid, "clore");
      openDraws("Tirage clos.");
    };
    const time = (r) => button(Draw.spent(r.ms) + (r.said ? " (corrigé)" : ""), (b) => {
      const field = el("input", { type: "number", min: "0", max: "6000", step: "1", "aria-label": "le temps passé, en minutes" });
      field.value = String(Math.round(r.ms / 60000));
      field.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); openDraws(); }
        if (e.key !== "Enter") return;
        e.preventDefault();
        if (!field.checkValidity() || field.value === "") { nudge(); return; }
        actDraw(v.uid, "compter", { fn: r.f.id, ms: Math.round(Number(field.value) * 60000) });
        openDraws();
      });
      b.replaceWith(field, " min");
      field.select();
    }, "time");
    // Those still to come are not named: they are read in their order.
    const shown = v.closed || left < 0 ? list : list.slice(0, left + 1), after = list.length - shown.length;
    const row = (r, i) => {
      const u = x.here ? unitOfDrawn(r) : null, li = el("li", { class: u === null ? "gone" : "" }, el("span", { class: "rank" }, String(i + 1)), " ", el("span", { class: "name" }, u === null ? r.f.q : U(u).q),
        el("span", { class: "why" }, many(r.f.lines, "ligne") + (r.f.times > 1 ? " · tirée " + r.f.times + " fois" : "") + " · " + (r.says || r.state) + (r.older && !r.says ? " (un verdict plus ancien ne compte pas)" : "")),
        ...Object.entries(REMARKS).filter(([k]) => r.marks[k] === 1).map(([, [text, look]]) => el("b", { class: look }, text)), v.closed || r.state !== "à lire" || r.ms ? time(r) : null);
      if (u !== null) {
        li.go = () => { closePanel(); if (mine) visitDrawn(i); else if (top().fn !== u) openWay({ cards: wayTo({ u, key: null, l: U(u).l }).cards, read: null }); };
        li.addEventListener("click", (e) => { if (!e.target.closest("button, input")) li.go(); });
      }
      return li;
    };
    return el("section", { class: "balance", "data-draw": v.uid }, ...head.map((t, i) => (i ? el("p", {}, t) : el("h3", {}, t))),
      v.other ? el("p", { class: "again" }, "La population n'est pas celle du tirage d'origine.") : null,
      el("table", {}, ...rows.map((r) => el("tr", {}, ...r.map((t) => el("td", {}, t))))),
      ...notes.map((t) => el("p", { class: "note" }, t)),
      el("p", { class: "buttons" }, mine && left >= 0 ? button("Lire la suivante (N)", () => { closePanel(); nextDrawn(1); }, "main") : null, mine ? button("Suspendre", () => { looked = v.uid; followDraw(null); openDraws("Tirage suspendu : N mène de nouveau d'une annotation à l'autre."); }) : null,
        !mine && x.here && !v.closed ? button("Reprendre", () => { looked = null; followDraw(v.uid); openDraws(); }, "main") : null, !v.closed && x.here ? button("Clore", shut) : null,
        !x.here && v.page ? el("a", { href: v.page }, "ouvrir cette version") : null,
        button("Exporter le bilan", () => give("tirage-" + fileOf() + "-" + today() + ".md", Draw.balanceText(v, list, rank), "text/markdown")),
        button("Copier la ligne qui le rejoue", (b) => navigator.clipboard.writeText(Draw.lineOf(v)).then(() => { b.textContent = "Copiée"; }, () => nudge()))),
      el("ol", {}, ...shown.map(row)), after ? el("p", { class: "note" }, many(after, "autre") + " à venir, dans l'ordre du tirage.") : null);
  }
  // The balances, one a line, from the first draw; those of functions and those of lines are not compared.
  function allBalances() {
    return Draw.OF.map((of) => [of, draws.filter((x) => x.v.of === of)]).filter(([, l]) => l.length).map(([of, l]) => el("section", { class: "balances" }, el("h3", {}, of === "fonctions" ? "Tirages de fonctions" : "Tirages de lignes"),
      el("table", {}, el("tr", {}, ...["", "version", "lues", ...Draw.CRITERIA.map(([, title]) => title)].map((t) => el("th", {}, t))), ...l.map((x) => {
        const tr = el("tr", { "data-draw": x.v.uid }, el("td", {}, dayOf(x.v.at) + (x.v.replayed ? ", rejoué" : "") + (x.v.closed ? "" : ", en cours")), el("td", {}, x.v.commit), el("td", {}, x.list.filter((r) => r.state === "lue").length + " sur " + x.list.length),
          ...Draw.tally(x.v, x.list).map((t) => el("td", {}, t.x + " sur " + t.n, el("div", { class: "why" }, Draw.percents(t.least, t.most)))));
        tr.go = () => { looked = x.v.uid; openDraws(); };
        tr.addEventListener("click", tr.go);
        return tr;
      }))));
  }
  function openDraws(message) {
    const at = panel === "draws" ? $("panel").scrollTop : 0, all = whole() ? population() : null, x = draws.find((y) => y.v.uid === looked) || followed;
    const n = el("input", { type: "number", min: "1", max: String(Draw.MOST), step: "1", value: "30", "aria-label": "combien" }), of = el("select", { "aria-label": "quoi" }, ...Draw.OF.map((t) => el("option", { value: t }, t)));
    const form = el("form", {}, "Tirer ", n, " ", of, " ", el("button", { type: "submit" }, "Tirer"));
    form.addEventListener("submit", (e) => { e.preventDefault(); drawNow({ of: of.value, n: Number(n.value) }); });
    const line = el("input", { type: "text", placeholder: "ariane-tirage/1 …", "aria-label": "la ligne d'un tirage" }), again = el("form", {}, line, " ", el("button", { type: "submit" }, "Rejouer"));
    again.addEventListener("submit", (e) => { e.preventDefault(); const r = Draw.readLine(line.value); if (r) replay(r); else openDraws("Ce n'est pas la ligne d'un tirage : elle commence par « ariane-tirage/1 », et se trouve à la fin d'un bilan exporté."); });
    openPanel("draws", el("h2", {}, "Tirage au sort"),
      message ? el("div", { class: "message", role: "status" }, ...[].concat(message).map((t) => el("p", {}, ...[].concat(t)))) : null,
      x ? balancePart(x) : null,
      el("section", { class: "new" }, el("h3", {}, x ? "Un autre tirage" : "Nouveau tirage"),
        all ? form : null,
        el("p", { class: "note" }, all ? "Parmi les " + many(all.length, "fonction atteinte", "fonctions atteintes") + " depuis " + entries.map((u) => F[u].q).join(", ") + ", " + many(all.reduce((s, f) => s + f.lines, 0), "ligne") + " de code. Tirer des lignes, c'est lire la fonction de chacune : les longues sortent plus souvent."
          : "On ne peut tirer que quand tout le projet est lu."),
        el("p", { class: "note" }, "Tous les tirages sont gardés, même abandonnés."),
        el("details", {}, el("summary", {}, "Rejouer un tirage"), el("p", { class: "note" }, "La ligne qui est à la fin d'un bilan exporté fait lire les mêmes fonctions."), again)),
      ...(draws.length > 1 || (draws.length && !x) ? allBalances() : []));
    $("panel").scrollTop = message ? 0 : at;
  }
  // ---- since the version seen --------------------------------------------------------------------------------
  // What has changed since the version that the reader has marked as seen: which entities are the same, and the state of
  // each, are in since.js. Here: the first version read whole is the one seen, until the reader marks another; the band
  // of a card says its state, the header how many functions have changed; N goes from one to the next, unless a draw
  // is followed; D opens the panel, which lists them all and marks the version open as seen.
  const Since = window.ArianeSince, complete = whole(), PLACE = "ariane.since:" + project;
  const about = hooks.seen ? { uid: Since.uidOf(project, hooks.seen.settings), project, commit: version, date: hooks.seen.date || "", reader: hooks.seen.reader } : null;
  let seen = null;                   // what is kept of the version seen
  // What the comparison gives: { same: it is the version open, older: the version open is older, of: Map of a unit to
  // { u, state, was, review }, read: the functions to be read, moved: those that only have another name or place,
  // data: the declarations, in the order of the walk; gone, goneData: what was taken away }; null before it is known.
  let since = null;
  let place = {};                    // { of: the two versions, at: the identifier of the last one that N has shown, off: suspended }
  try { place = JSON.parse(localStorage.getItem(PLACE)) || {}; } catch (e) { /* from the first one */ }
  function keepPlace(more) {
    place = { ...place, ...more };
    try { localStorage.setItem(PLACE, JSON.stringify(place)); } catch (e) { /* as long as the page */ }
  }

  // Every entity that has a card and is reached, with its fingerprints; computed by short pieces, the page stays alive.
  // null when the table was closed meanwhile.
  let entities = null;
  async function readEntities() {
    if (entities) return entities;
    const out = [];
    let from = clock();
    for (let u = 0; u < ids.length; u++) {
      const rec = U(u);
      if (!rec || !rec.x || rec.o || unitById.get(ids[u]) !== u) continue;
      out.push({ id: ids[u], q: rec.q, sort: sortOf(u), file: (M.files && M.files[rec.f]) || "", line: rec.l, ...printOf(u) });
      if (clock() - from > 10) { await new Promise((ok) => setTimeout(ok, 0)); if (over.signal.aborted) return null; from = clock(); }
    }
    return (entities = out);
  }

  // The texts of these entities, as they are kept with the version seen: [identifier, name, text, comments above, marks].
  const textsOf = (all) => all.map(({ id }) => { const { name, lines, said, marks } = textOf(unitById.get(id)); return [id, name, lines.join("\n"), said, marks]; });

  // The version seen, as the browser keeps it, and what has changed since; called again when another tab has marked one.
  // When the project was forgotten from there, nothing is kept again before it is opened again.
  let asked = 0, forgotten = false;
  async function readSeen() {
    if (!about || !complete || forgotten) return;
    const mine = ++asked, late = () => mine !== asked || over.signal.aborted;
    let r = await Notes.store.seen(about.uid);
    if (late()) return;
    if (r && seen && r.at === seen.at) { if (r.text && !seen.text) { seen = r; dressAll(); } return; }
    if (!r && seen) {
      forgotten = true;
      seen = since = null;
      dressAll();
      tendSince();
      if (panel === "since") closePanel();
      return;
    }
    if (!r) {
      const all = await readEntities();
      if (!all || late()) return;
      r = await Notes.store.see(Since.record(about, all), { first: true, texts: textsOf(all) });
      if (late()) return;
    }
    await compareTo(r, late);
  }
  async function compareTo(r, late = () => over.signal.aborted) {
    const same = r.commit === version, older = !same && !!r.date && !!about.date && Date.parse(about.date) < Date.parse(r.date);
    let states = new Map(), gone = [];
    if (!same && !older) {
      const all = await readEntities();
      if (!all || late()) return;
      ({ states, gone } = Since.compare(Since.unitsOf(r), all));
    }
    await writing;                     // the annotations that the browser keeps are held
    if (late()) return;
    seen = r;
    placesIn.clear();
    if (same && !r.text) complete_(r);
    const file = (x) => (M.files && M.files[U(x.u).f]) || "", list = [...states].map(([id, s]) => ({ u: unitById.get(id), ...s }));
    list.sort((a, b) => { const x = rankOf(a.u), y = rankOf(b.u); return x !== y ? (x < y ? -1 : 1) : file(a) !== file(b) ? (file(a) < file(b) ? -1 : 1) : U(a.u).l - U(b.u).l; });
    const isFunction = (f) => f.sort === "fonction", mine = list.filter((x) => !isData(x.u));
    since = { same, older, of: new Map(list.map((x) => [x.u, x])), read: mine.filter((x) => Since.isRead(x.state)), moved: mine.filter((x) => !Since.isRead(x.state)), data: list.filter((x) => isData(x.u)),
      gone: gone.filter(isFunction), goneData: gone.filter((f) => !isFunction(f)) };
    // N begins with the changes, unless answers wait to be read again.
    const of = r.commit + " " + r.at + " " + version;
    if (place.of !== of) keepPlace({ of, at: null, off: tour.at !== null || placed.some((x) => x.u !== null && x.v.state === "répondue") });
    dressAll();
    tendSince();
    if (panel === "since") openSince();
  }
  // The version seen, open again, though its texts were not kept: they are now, those that are what they were.
  async function complete_(r) {
    const all = await readEntities(), was = new Map(Since.unitsOf(r).map((f) => [f.id, f]));
    if (!all || seen !== r) return;
    const kept = await Notes.store.see(r, { still: true, texts: textsOf(all.filter((g) => { const f = was.get(g.id); return f && f.h === g.h && f.c === g.c; })) }).catch(() => null);
    if (kept && seen === r && kept.at === r.at) seen = kept;
  }
  // N follows the list where the reader has last chosen something: the changes when there are some to read, unless they
  // are suspended, which choosing an annotation in its list does too.
  const following = () => !followed && !!since && since.read.length > 0 && !place.off;
  const placeNow = () => (since && place.at ? since.read.findIndex((x) => ids[x.u] === place.at) : -1);

  // In words. A module and a type are masculine in French.
  const isMale = (u) => /^(module|type|typedef)$/.test(said(u));
  const stateSays = (x) => (!isMale(x.u) ? x.state : x.state === "nouvelle" ? "nouveau" : x.state.replace(/ée$/, "é"));
  const sinceDay = () => { const d = new Date(seen.at); return d.toLocaleDateString("fr-FR", d.getFullYear() === new Date().getFullYear() ? { day: "numeric", month: "long" } : DAY); };
  function changeSays({ u, state, was, review }) {
    const it = isMale(u) ? "Il" : "Elle";
    return state === "nouvelle" ? it + " n'était pas dans la version vue le " + sinceDay() + " : " + (isMale(u) ? "nouveau, ou atteint" : "nouvelle, ou atteinte") + " depuis."
      : state === "changée" ? "Son texte a changé depuis le " + sinceDay() + "." + (review ? " Son commentaire est resté le même : il décrit peut-être l'ancien code." : "")
      : state === "recommentée" ? "Son commentaire a changé depuis le " + sinceDay() + ", pas son code."
      : state === "renommée" ? it + " s'appelait " + was.q + " ; son texte n'a pas changé."
      : it + " était dans " + was.file + " ; son texte n'a pas changé.";
  }

  // The header: how many functions have changed, or where N is among them; when there are none, what else there is.
  // Since when is left out in a narrow window (ariane.css): the panel says it.
  function tendSince() {
    const b = $("since");
    if (!b) return;
    const { read = [], data = [], gone = [], goneData = [] } = since || {}, lost = gone.length + goneData.length, at = placeNow();
    b.hidden = !(read.length || data.length || lost);
    if (b.hidden) return;
    if (read.length && at >= 0 && !place.off) b.textContent = "Changement " + (at + 1) + " sur " + read.length.toLocaleString("fr-FR");
    else b.replaceChildren(read.length ? many(read.length, "changement") : data.length ? many(data.length, "déclaration changée", "déclarations changées") : many(lost, "entité retirée", "entités retirées"),
      el("span", { class: "when" }, " depuis le " + sinceDay()));
  }
  if ($("since")) $("since").addEventListener("click", (e) => { e.currentTarget.blur(); openSince(); }, listening);

  // To a function or a declaration that has changed, by the shortest way; what has changed is said beside its state.
  function visitChange(x) {
    if (top().fn !== x.u) openWay({ cards: wayTo({ u: x.u, key: null, l: U(x.u).l }).cards, read: null });
    if (since.read.includes(x)) keepPlace({ at: ids[x.u] });
    tendSince();
    firstPlace(x.u);
    sayThere((card) => card.querySelector(".chip.since"), (box) => sayTip([el("p", {}, changeSays(x))], box));
    return true;
  }
  // N: after the last one that N has shown, or after the card at the front; at the end, round to the other.
  function nextChange(d) {
    const { read } = since, last = placeNow(), from = last >= 0 ? last : read.findIndex((x) => x.u === top().fn), i = from < 0 ? (d > 0 ? 0 : read.length - 1) : from + d;
    if (!read[i]) nudge();
    return visitChange(read[i] || read[d > 0 ? 0 : read.length - 1]);
  }

  // The version open becomes the one seen; the one before comes back, if it was by mistake.
  async function markSeen(before, texts) {
    const all = before ? null : await readEntities(), was = seen;
    if (!before && !all) return;
    const had = !before && was && was.text ? await Notes.store.texts(was, true).catch(() => null) : null;
    const r = await Notes.store.see(before || Since.record(about, all), { texts: before ? texts : textsOf(all) }).catch(() => null);
    if (!r) { openSince("Le navigateur refuse de garder la version vue."); return; }
    asked++;
    await compareTo(r);
    const undo = el("button", { type: "button" }, "Annuler");
    undo.addEventListener("click", () => markSeen(was, had));
    openSince(before ? "La version vue est de nouveau " + r.commit + "." : was ? [["Cette version est marquée comme vue. ", undo]] : "Cette version est marquée comme vue.");
  }

  // -- the lines changed
  // Where the text of a card has changed since the version seen, and what was there, is computed by since.js. Here: a stroke
  // before the lines that are new or changed, a notch where some are gone, a pale ground under what is new in them; A shows
  // the older lines, above each place; E goes from one place to the next; N opens a card at its first one.
  let older = null;                  // { at: the version seen that they are of, texts: Map of an identifier to a text, once they are read, read: until then }
  let olderShown = false;            // A: the older lines are shown
  function readOlder() {
    if (!seen || !seen.text) return Promise.resolve();
    if (!older || older.at !== seen.at) {
      const mine = older = { at: seen.at, texts: null };
      mine.read = Notes.store.texts(seen).catch(() => null).then((list) => {
        mine.texts = new Map((list || []).map(([id, name, text, said, marks]) => [id, { name, lines: text.split("\n"), said, marks }]));
        if (older === mine && !over.signal.aborted) dressAll();
      });
    }
    return older.read;
  }
  // Of a unit that has changed: { was: the older text, code, words, head: its places }; null when there is nothing to show, or not
  // yet. An older text is only used if it is the one that was compared.
  const placesIn = new Map();
  function placesOf(u) {
    const x = since && since.of.get(u);
    if (!x || !x.was || !Since.isRead(x.state)) return null;
    if (!older || older.at !== seen.at || !older.texts) { readOlder(); return null; }
    if (!placesIn.has(u)) {
      const was = older.texts.get(x.was.id), p = was && printsOf(was);
      placesIn.set(u, p && p.h === x.was.h && p.c === x.was.c ? { was, ...Since.changes(was, textOf(u)) } : null);
    }
    return placesIn.get(u);
  }

  // Parts of what an element says, on a pale ground: ranges, [from, to] in its text, in their order.
  function tint(root, ranges) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    for (let n = walk.nextNode(), at = 0; n; n = walk.nextNode()) { nodes.push([n, at]); at += n.data.length; }
    let k = ranges.length - 1;
    for (const [node, at] of nodes.reverse()) {                // from the end: what comes before stays where it is
      const end = at + node.data.length;
      while (k >= 0 && ranges[k][0] >= end) k--;
      for (let j = k; j >= 0 && ranges[j][1] > at; j--) {
        const a = Math.max(ranges[j][0], at) - at, b = Math.min(ranges[j][1], end) - at;
        if (a >= b) continue;
        const part = a ? node.splitText(a) : node, box = el("span", { class: "fresh" });
        if (part.data.length > b - a) part.splitText(b - a);
        part.replaceWith(box);
        box.append(part);
      }
    }
  }
  // The ranges of a line, from [line, column, length]: those that only spaces part make one.
  function rangesOn(text, l, where) {
    const out = [];
    for (const [at, col, n] of where) {
      if (at !== l || !n) continue;
      const last = out[out.length - 1];
      if (last && !text.slice(last[1], col).trim()) last[1] = col + n; else out.push([col, col + n]);
    }
    return out;
  }
  // The words of a comment laid out: the same words, in the same order, wherever its lines are cut. those: [word, whether it is new].
  function tintWords(root, those) {
    if (!those.some(([, fresh]) => fresh)) return;
    const there = [], out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let at = 0, block = null, part = "";
    const cut = () => { for (const m of part.matchAll(/\S+/g)) there.push([m[0], at - part.length + m.index]); part = ""; };
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {                 // a word does not go on from one paragraph to the next
      const b = n.parentElement.closest("div, p");
      if (b !== block) cut();
      block = b; part += n.data; at += n.data.length;
    }
    cut();
    for (const [i, j] of Since.common(those.map(([t]) => t), there.map(([t]) => t))) {
      if (!those[i][1]) continue;
      const [word, a] = there[j], last = out[out.length - 1];
      if (last && last[2] === j - 1 && root.textContent.slice(last[1], a).trim() === "" && root.textContent.slice(last[1], a)) { last[1] = a + word.length; last[2] = j; } else out.push([a, a + word.length, j]);
    }
    tint(root, out);
  }
  // The words of some rows (see notes.js), those that are among the places or not.
  const flagged = (rows, places, side) => { const s = new Set(places.flatMap((p) => p[side].map(([l, c]) => l + ":" + c))); return rows.flatMap(([l, held, where]) => held.map((t, i) => [t, s.has(l + ":" + where[i][0])])); };
  const rowsIn = (t) => Notes.rows(t.lines, t.name, t.said, t.marks), nowIn = (x, u) => (x.rows ||= rowsIn(textOf(u)));
  // A comment in a bubble: those are its lines.
  function tintSaid(box, u, those) {
    const x = placesOf(u);
    if (!x || !x.words.length) return;
    const held = new Set(those);
    tintWords(box, flagged(nowIn(x, u).words.filter(([l]) => held.has(l)), x.words, "fresh"));
  }

  // The places as a card shows them: [{ from, to: its lines, above: the older lines, end: whether they come after the last line,
  // cuts: [line, older lines] of what is gone just after it, before a line that has not changed }]. What is on lines that follow
  // each other is one place, code and comments; in bubbles, a comment is at the line that carries it.
  function stopsOn(pre, u, x) {
    const sp = split(u), shown = [...pre.querySelectorAll(".ln")].map((ln) => Number(ln.dataset.i)), N = sp.lines.length;
    const carrier = new Map();
    if (bubbles) for (const [j, list] of sp.notes) for (const i of list) carrier.set(i, j);
    const at = (i) => { if (i === null) return N; const j = carrier.has(i) ? carrier.get(i) : i; return shown.find((k) => k >= j) ?? N; };
    const marks = new Map(), mark = (i) => { if (!marks.has(i)) marks.set(i, { code: false, said: false, above: [] }); return marks.get(i); };
    for (const [list, kind] of [[x.code, "code"], [x.words, "said"]]) for (const p of list) {
      for (const i of p.now) mark(at(i))[kind] = true;
      mark(at(p.now.length ? p.now[0] : p.before)).above.push(...p.old);
    }
    const stops = [];
    let open = null;
    for (const i of [...shown, N]) {
      const m = marks.get(i), hot = m && (m.code || m.said);
      if (m && open && !hot) open.cuts.push([i, m.above]);
      else if (m) {
        if (!open) stops.push(open = { from: i, to: i, above: [], end: false, cuts: [] });
        open.above.push(...m.above);
        open.to = i;
      }
      if (!hot && (i === N || sp.lines[i].code || sp.lines[i].comment)) open = null;
    }
    for (const s of stops) {
      const once = (l) => [...new Set(l)].sort((a, b) => a - b);        // a line may have lost its code and its comment
      s.above = once(s.above);
      s.cuts = s.cuts.map(([i, l]) => [i, once(l)]);
      if (s.from === N) { s.end = true; s.from = s.to = shown.length ? shown[shown.length - 1] : 0; }
    }
    return { stops, marks, N };
  }
  const placesAt = new WeakMap();                      // of the lines of a card: its places
  const placesOn = (card) => placesAt.get(card.querySelector("pre")) || [];

  // The lines changed of a card, marked, and the older ones when they are asked for; the line read stays at its height. Nothing is done twice.
  function paint(card, f) {
    const pre = card.querySelector("pre"), x = placesOf(f.fn), look = !x ? "" : olderShown ? "older" : "new";
    paintHead(card, x);
    if (pre.painted && pre.painted.x === x && pre.painted.look === look) { tellPlace(card); return; }
    const cur = pre.querySelector(".ln.cur"), height = cur && cur.offsetTop - pre.scrollTop;
    if (pre.painted && pre.painted.x) {
      for (const w of pre.querySelectorAll(".was")) w.remove();
      for (const ln of pre.querySelectorAll(".ln.new, .ln.cut, .ln.cut-after, .ln.new-said")) { ln.classList.remove("new", "cut", "cut-after", "new-said"); ln.querySelector(".no").removeAttribute("title"); }
      for (const s of pre.querySelectorAll(".ln .fresh")) { const p = s.parentNode; s.replaceWith(...s.childNodes); p.normalize(); }
    }
    pre.painted = { x, look };
    placesAt.delete(pre);
    if (x) {
      const { stops, marks, N } = stopsOn(pre, f.fn, x), lines = new Map([...pre.querySelectorAll(".ln")].map((ln) => [Number(ln.dataset.i), ln])), text = shownOf(U(f.fn)), day = sinceDay();
      const fresh = [...x.code, ...(bubbles ? [] : x.words)].flatMap((p) => p.fresh);
      const byLine = new Map();
      for (const w of fresh) { if (!byLine.has(w[0])) byLine.set(w[0], []); byLine.get(w[0]).push(w); }
      for (const [i, m] of marks) {
        const ln = lines.get(i);
        if (!ln || !(m.code || m.said)) continue;
        const only = !m.code && bubbles;             // its comment, which is in a bubble
        ln.classList.add(only ? "new-said" : "new");
        if (m.said && bubbles) ln.classList.add("new-said");
        ln.querySelector(".no").title = (only ? "son commentaire a changé depuis le " : "nouvelle ou changée depuis le ") + day;
        if (byLine.has(i)) tint(ln.querySelector(".tx"), rangesOn(text[i], i, byLine.get(i).sort((a, b) => a[1] - b[1])));
      }
      const gone = [...x.code, ...x.words].flatMap((p) => p.gone);
      const last = Math.max(...lines.keys());
      for (const [i, above] of stops.flatMap((s) => [[s.end ? N : s.from, s.above], ...s.cuts])) {
        const end = i === N, ln = lines.get(end ? last : i), m = marks.get(i);
        if (!ln) continue;
        if (!m.code && !m.said) { ln.classList.add(end ? "cut-after" : "cut"); if (!ln.querySelector(".no").title) ln.querySelector(".no").title = "des lignes ont été ôtées " + (end ? "après" : "avant") + " celle-ci depuis le " + day; }
        if (!olderShown) continue;
        const was = above.map((l) => {
          const t = x.was.lines[l].replace(/\r$/, ""), tx = el("span", { class: "tx" }, t);
          tint(tx, rangesOn(t, l, gone.filter((w) => w[0] === l).sort((a, b) => a[1] - b[1])));
          return el("span", { class: "was", title: "avant : version vue le " + day }, el("span", { class: "no" }, "−"), tx);
        });
        if (end) ln.after(...was); else ln.before(...was);
      }
      placesAt.set(pre, stops);
    }
    if (cur) pre.scrollTop = Math.max(0, cur.offsetTop - height);
    if (pre.isConnected) showNote(pre, f.fn, cur);
    tellPlace(card);
  }
  // The comment above a card: what is new in it, and what it was. One that is gone is said to be.
  function paintHead(card, x) {
    let note = card.querySelector(".postit");
    const changed = x && x.head.length, u = Number(card.querySelector("pre").dataset.fn);
    if (note ? (note.painted ? note.painted.x === x && note.painted.older === olderShown : !changed) : !changed) return;      // it is so already
    if (note && note.classList.contains("gone")) { note.remove(); note = null; }
    if (note) {
      for (const b of note.querySelectorAll(".before")) b.remove();
      for (const s of note.querySelectorAll(".fresh")) { const p = s.parentNode; s.replaceWith(...s.childNodes); p.normalize(); }
      note.classList.toggle("new", !!changed);
    }
    if (!changed) { if (note) { note.painted = null; if (note.isConnected) foldNote(card); } return; }
    const was = () => {
      const box = el("div", { class: "before" }, el("div", { class: "from" }, x.was.said.length ? "avant" : "avant : aucun commentaire"), ...x.was.said.flatMap((t) => laidOut(t.split("\n"))));
      tintWords(box, flagged(rowsIn(x.was).head, x.head, "gone"));
      return box;
    };
    if (!note) {
      note = el("div", { class: "postit new gone" }, el("div", { class: "text" }, el("div", { class: "from" }, "Le commentaire de tête a été ôté."), olderShown ? was() : null), el("button", { class: "more", type: "button" }));
      note.painted = { x, older: olderShown };
      card.querySelector("pre").before(note);
      return;
    }
    note.painted = { x, older: olderShown };
    const text = note.querySelector(".text");
    tintWords(text, flagged(nowIn(x, u).head, x.head, "fresh"));
    if (olderShown) text.append(was());
    if (note.isConnected) foldNote(card);
  }
  // The band says how many places there are, or at which one the line read is.
  function tellPlace(card, i) {
    const box = card.querySelector(".chip.since .places"), stops = placesOn(card);
    if (!box) return;
    if (i === undefined) { const cur = card.classList.contains("top") && card.querySelector("pre .ln.cur"); i = cur ? Number(cur.dataset.i) : -1; }
    const k = stops.findIndex((s) => i >= s.from && i <= s.to);
    box.textContent = !stops.length ? "" : k >= 0 && stops.length > 1 ? " · endroit " + (k + 1) + " sur " + stops.length : " · " + many(stops.length, "endroit");
  }
  // The card at the front at one of its places, in sight with its older lines.
  function goPlace(s) {
    const c = cards.get(top().id), pre = c.el.querySelector("pre");
    reading = { p: cur(), i: s.from };
    markCursor();
    const lines = [...pre.querySelectorAll(".ln")], one = lines.find((ln) => Number(ln.dataset.i) === s.from), last = lines.find((ln) => Number(ln.dataset.i) === s.to), h = one.offsetHeight;
    let first = one;
    while (!s.end && first.previousElementSibling && first.previousElementSibling.classList.contains("was")) first = first.previousElementSibling;
    if (first.offsetTop - 2 * h < pre.scrollTop || last.offsetTop + 3 * h > pre.scrollTop + pre.clientHeight) pre.scrollTop = Math.max(0, Math.min(first.offsetTop - pre.clientHeight / 4, one.offsetTop - 2 * h), one.offsetTop + 4 * h - pre.clientHeight);
  }
  // At its first place, as soon as the older text is read, unless the reader has moved meanwhile.
  function firstPlace(u) {
    const p = cur(), was = reading, go = () => {
      const c = cards.get(top().id), s = c && top().fn === u && placesOn(c.el)[0];
      if (s) { goPlace(s); requestAnimationFrame(() => { if (reading && reading.p === cur() && reading.i === s.from) goPlace(s); }); }      // once the card is laid where it was opened
    };
    if (older && older.at === seen.at && older.texts) go();
    else readOlder().then(() => { if (cur() === p && reading === was && !over.signal.aborted) go(); });
  }
  // E: the next place of the card at the front, after the line read, or the one before.
  function nextPlace(d) {
    const c = cards.get(top().id), stops = placesOn(c.el), i = readingIndex(top()), s = d > 0 ? stops.find((x) => x.from > i) : stops.filter((x) => x.from < i).pop();
    if (s) { goPlace(s); return true; }
    const x = placesOf(top().fn), more = following() ? " N mène au changement suivant." : "";
    if (!x) { sayNone(); return false; }
    nudge();
    const says = !stops.length ? (x.head.length ? "Seul son commentaire de tête a changé." : "Aucune ligne n'est marquée : seul le découpage des commentaires a changé.") : d > 0 ? "C'était le dernier endroit de cette carte." : "C'est le premier endroit de cette carte.";
    sayThere((card) => card.querySelector(".chip.since"), (box) => sayTip([el("p", {}, says + (d > 0 ? more : ""))], box));
    return false;
  }
  // A: the older lines, shown or hidden, on every card that has changed.
  function toggleOlder() {
    if (!placesOf(top().fn)) { sayNone(); return; }
    olderShown = !olderShown;
    dressAll();
  }
  // The card at the front has no line to compare: why.
  function sayNone() {
    const x = since && since.of.get(top().fn);
    nudge();
    if (x) sayThere((card) => card.querySelector(".chip.since"), (box) => sayTip([el("p", {}, x.was && Since.isRead(x.state) && !seen.text ? "L'ancien texte n'est pas gardé : les lignes changées ne sont pas marquées. Rouvrir la version vue le complète." : changeSays(x))], box));
  }

  function openSince(message) {
    const at = panel === "since" ? $("panel").scrollTop : 0, open = panel === "since" ? [...$("panel").querySelectorAll("details")].map((d) => d.open) : [];
    const button = (text, go, look = "") => { const b = el("button", { type: "button", class: look }, text); b.addEventListener("click", go); return b; };
    const link = (href, text, title) => { const a = el("a", { href, title, target: "_blank", rel: "noopener" }, text); a.addEventListener("click", (e) => e.stopPropagation()); return a; };
    const before = (id) => { const href = hooks.at && hooks.at(seen.commit, id); return href ? link(href, "l'ancienne", "la même, dans la version vue, dans un autre onglet") : null; };
    const row = (x) => {
      const { u, was, review } = x, li = el("li", { class: ids[u] === place.at ? "selected" : "" }, el("b", { class: "state" + (review ? " again" : "") }, stateSays(x)), " ", el("span", { class: "name" }, U(u).q),
        el("span", { class: "why" }, (isData(u) ? said(u) + " · " : "") + (M.files ? M.files[U(u).f] : "") + ", l. " + U(u).l + (review ? " · commentaire à revoir" : "")
          + (was && was.q !== U(u).q ? " · s'appelait " + was.q : was && was.file !== M.files[U(u).f] ? " · était dans " + was.file : ""), was && before(was.id)));
      li.go = () => { closePanel(); if (since.read.includes(x)) suspend(false); visitChange(x); };
      li.addEventListener("click", li.go);
      return li;
    };
    const goneRow = (f) => el("li", { class: "gone" }, el("span", { class: "name" }, f.q), el("span", { class: "why" }, (f.sort === "fonction" ? "" : f.sort + " · ") + f.file + ", l. " + f.line, before(f.id)));
    const folded = (title, list, one) => (list.length ? el("details", {}, el("summary", {}, title + " (" + list.length.toLocaleString("fr-FR") + ")"), el("ol", {}, ...list.map(one))) : null);
    const mark = (look) => button("Tout marquer comme vu", () => markSeen(), look), told = [];
    if (!about) told.push(el("p", {}, "Il n'y a de version vue que pour un projet ouvert depuis GitHub ou depuis le disque."));
    else if (!complete || !since) told.push(el("p", {}, complete ? "Comparaison en cours…" : "On ne peut comparer que quand tout le projet est lu."));
    else {
      const { read, moved, data, gone, goneData } = since, dated = (commit, date) => commit + (hooks.at && hooks.at(commit, null) && date ? " (" + dayOf(date) + ")" : ""), compared = hooks.compare && hooks.compare(seen.commit);
      told.push(el("p", {}, "Version vue : " + dated(seen.commit, seen.date) + ", marquée le " + dayOf(seen.at) + "."));
      if (since.same) told.push(el("p", {}, "C'est la version ouverte : il n'y a rien à comparer."),
        el("p", { class: "note" }, "Ce qui changera sera montré ici. Pour comparer avec une version plus ancienne : l'ouvrir, la marquer comme vue, puis rouvrir celle-ci."));
      else {
        told.push(el("p", {}, "Version ouverte : " + dated(version, about.date) + ". ", compared ? link(compared, "Les comparer sur GitHub", "la page de GitHub, dans un autre onglet") : null));
        if (since.older) told.push(el("p", {}, "La version ouverte est plus ancienne que la version vue : elle n'est pas comparée. La marquer comme vue la prendra comme point de comparaison."), el("p", { class: "buttons" }, button("Marquer celle-ci comme vue", () => markSeen())));
        else {
          const count = (state) => read.filter((x) => x.state === state).length, review = read.filter((x) => x.review).length;
          const parts = [[count("changée"), "changée", "changées"], [count("nouvelle"), "nouvelle", "nouvelles"], [count("recommentée"), "recommentée", "recommentées"]].filter(([n]) => n).map(([n, one, more]) => many(n, one, more)
            + (one === "changée" && review ? " (" + many(review, "commentaire à revoir", "commentaires à revoir") + ")" : ""));
          told.push(el("p", {}, read.length ? "Fonctions : " + parts.join(", ") + "." : "Aucune fonction n'a changé."),
            about.reader !== seen.reader ? el("p", { class: "note" }, "Ariane a changé depuis cette lecture : une différence peut venir d'elle.") : null,
            !seen.text && read.some((x) => x.was) ? el("p", { class: "note" }, "L'ancien texte n'est pas gardé : les lignes changées ne sont pas marquées. Rouvrir la version vue le complète.") : null,
            el("p", { class: "buttons" }, read.length ? button("Lire la suivante (N)", () => { closePanel(); if (place.off) suspend(false); nextChange(1); }, "main") : null,
              read.length ? button(place.off ? "Reprendre" : "Suspendre", () => { suspend(!place.off); openSince(); }) : null, mark(read.length ? "" : "main")),
            read.length ? el("p", { class: "note" }, place.off ? "N suit les annotations." : followed ? "Un tirage est en cours, et N le suit." : "N et Maj N les suivent dans l'ordre du déroulé. Suspendre rend N aux annotations ; en choisir une dans leur liste (L) aussi.") : null,
            read.length ? el("ol", { class: "read" }, ...read.map(row)) : null,
            folded("Fonctions retirées, ou plus atteintes", gone, goneRow), folded("Fonctions renommées ou déplacées, au même texte", moved, row),
            folded("Déclarations", data, row), folded("Déclarations retirées, ou plus atteintes", goneData, goneRow));
        }
      }
    }
    openPanel("since", el("h2", {}, "Depuis ma dernière visite"), message ? el("div", { class: "message", role: "status" }, ...[].concat(message).map((t) => el("p", {}, ...[].concat(t)))) : null, ...told);
    [...$("panel").querySelectorAll("details")].forEach((d, i) => { if (open[i]) d.open = true; });
    const now = $("panel").querySelector("li.selected");
    $("panel").scrollTop = message ? 0 : at;
    if (now && !at && !message) now.scrollIntoView({ block: "center" });
  }
  function suspend(off) { keepPlace({ off }); tendSince(); }
  readSeen().catch(() => { /* the browser does not give it: nothing is compared */ });
  // For tests: what was compared, and what is said of it.
  const sinceNow = () => (since ? { same: since.same, older: since.older, seen: { commit: seen.commit, at: seen.at, units: seen.units.length }, following: following(),
    ...Object.fromEntries(["read", "moved", "data"].map((k) => [k, since[k].map((x) => ({ id: ids[x.u], q: U(x.u).q, state: x.state, review: x.review, was: x.was && x.was.q }))])),
    ...Object.fromEntries(["gone", "goneData"].map((k) => [k, since[k].map((f) => ({ id: f.id, q: f.q }))])) } : null);

  // For tests: the draws, as they are computed, and what is drawn from.
  const drawsNow = () => ({ list: draws.map((x) => ({ uid: x.v.uid, of: x.v.of, n: x.v.n, seed: x.v.seed, commit: x.v.commit, digest: x.v.digest, size: x.v.size, rank: x.rank, here: x.here, closed: !!x.v.closed, replayed: x.v.replayed, other: x.v.other, page: x.v.page,
    drawn: x.list.map((r) => ({ id: r.f.id, q: r.f.q, lines: r.f.lines, times: r.f.times, state: r.state, says: r.says, older: r.older, ms: r.ms, said: r.said, marks: r.marks })) })), followed: followed && followed.v.uid, timed: timed && timed.id });
  survey();

  // For tests and for the console.
  const edgeOf = (e) => {
    const cs = getComputedStyle(e);
    if (cs.outlineStyle === "none" || !parseFloat(cs.outlineWidth)) return null;
    const m = /rgba?\(([^)]+)\)/.exec(cs.outlineColor), c = m ? m[1].split(",").map(Number) : [];
    return c[0] === 30 && c[1] === 150 && c[2] === 80 ? [parseFloat(cs.outlineWidth), c.length > 3 ? c[3] : 1] : null;
  };
  window.table = {
    snapshot, stack, openStack, zoom: (z) => { if (z !== undefined) setZoom(z); return zoom; },
    // The card at the front: its places, whether the older lines are shown; once the older text is read.
    places: async () => { await readOlder(); const c = cards.get(top().id); return { places: placesOn(c.el).map((s) => ({ ...s })), older: olderShown, kept: !!(seen && seen.text) }; },
    // The annotations as they are here, once those written are kept; the bar, the lines chosen.
    notes: notesNow, draws: drawsNow, since: sinceNow, population: () => population().map(({ id, lines }) => ({ id, lines })), prints: () => ids.map((id, u) => (U(u).x ? { id, ...printOf(u) } : null)), draw: drawNow, noted: () => writing, bar: () => bar && { mode: bar.mode, text: bar.text }, picked, print: (u) => printOf(u === undefined ? top().fn : u),
    // Of every unit: its identifier, the name an address gives it, and the units that this name means.
    ids: () => ids.slice(), nameOf: nameOfUnit, named: unitsNamed,
    next, out, back, forward, enter, play, stop,
    tick,
    line: moveLine, item, step, open: openSelected, turn,
    // The line the reader is on, and the link marked on it: a step (its rank), or a
    // name (link: its rank among the names of the text, the name, its kind).
    reading: () => {
      const f = top(), i = readingIndex(f), r = selectedRef(f), k = r ? null : selectedStep(f);
      return { line: U(f.fn).l + i, index: i, step: k, name: r ? r.name : k === null ? null : steps(f.fn)[k].n,
               link: r ? { i: r.i, name: r.name, kind: KINDS[r.kind] } : null,
               hereName: (() => { const c = cards.get(f.id), a = c && c.el.querySelector("a.name.here"); return a ? Number(a.dataset.r) : null; })(),
               marked: (() => { const c = cards.get(f.id), x = c && c.el.querySelector(".ln.cur"); return x ? Number(x.dataset.i) : null; })(),
               here: (() => { const c = cards.get(f.id), a = c && c.el.querySelector("a.call.here"); return a ? Number(a.dataset.k) : null; })() };
    },
    // The path of the front, from the entry: each card, with the rank of the call
    // that opened it among the steps of its parent (via).
    state: () => pile().map((f) => ({ fn: U(f.fn).q, unit: f.fn, how: f.how, data: isData(f.fn), cursor: f.cursor, done: f.done, line: f.line,
                                      dyn: f.dyn === null ? null : C[f.dyn].q, sure: f.sure,
                                      via: f.parent === null ? null : viaRank(get(f.parent).fn, f.via) })),
    // Every card open, in the order of opening: its function, the rank of its parent; and the rank of the front.
    tree: () => {
      const S = cur(), rank = new Map(S.frames.map((f, i) => [f.id, i]));
      return { front: rank.get(S.front), frames: S.frames.map((f) => ({ fn: U(f.fn).q, unit: f.fn, data: isData(f.fn),
                                                                        parent: f.parent === null ? null : rank.get(f.parent),
                                                                        via: f.parent === null ? null : viaRank(get(f.parent).fn, f.via),
                                                                        cursor: f.cursor, done: f.done })) };
    },
    signature: () => signature(cur()),
    cursorStep: () => { const f = top(), s = steps(f.fn)[f.cursor]; return s ? s.n : null; },
    stepTo: (name) => { const f = top(), i = steps(f.fn).findIndex((s) => s.n === name); if (i >= 0) commit(change(cur(), at(f, i))); return i; },
    choosing: () => (choosing ? choosing.slice() : null),
    // The search: what is shown (null when it is closed); what a text finds, each
    // with its way from the entry; the i-th thing that can be found, its way ([card,
    // sort, how it is opened: a step, a name, or null, its rank in the card before,
    // the unit, whether the class known runs another method]), and that way opened.
    search: () => (searching ? { found: searching.found.map((x) => x.name), at: searching.at,
                                 path: $("search").querySelector(".path").textContent, note: $("search").querySelector(".note").textContent } : null),
    findable: () => searchIndex().map((x) => ({ name: x.name, sort: x.sort, card: U(x.u).q, l: x.l, key: x.key, off: !x.key && !isData(x.u) && !!F[x.u].o })),
    way: (i) => { const w = wayTo(searchIndex()[i]).cards; return w && w.map(({ u, by, other }, j) => [U(u).q, sortOf(u), by && (isRef(by) ? "name" : "step"), by && viaRank(w[j - 1].u, by), u, !!other]); },
    goTo: (i) => openWay(wayTo(searchIndex()[i])),
    choose: (i) => (choosing && i < choosing.length ? take(i) : false),
    time: () => ({ now, length: times.length }),
    tidy,
    // The trail, a window of the table: moved or in its place, where it lies, its z-index and
    // whether it is drawn over every card, or under every card of the pile on top.
    trail: () => {
      const t = $("trail"), r = t.getBoundingClientRect(), z = Number(t.style.zIndex);
      const zs = [...document.querySelectorAll("#pile .card:not(.leaving)")].map((c) => Number(c.style.zIndex));
      return { placed: trailBox.left !== null, left: trailBox.left, top: trailBox.top, w: trailBox.w, z,
               over: zs.every((x) => z > x), under: zs.some((x) => x > z), rect: [r.left, r.top, r.width, r.height].map(Math.round) };
    },
    // A card, by its rank on the table: brought to the front, or closed.
    focus: (i) => { const f = cur().frames[i]; return f ? focus(f.id) : false; },
    close: (i) => { const f = cur().frames[i]; return f ? close(f.id) : false; },
    // The piles drawn: their cards (ranks on the table, from the bottom), the pile each can be put back in,
    // where it lies, its mark of hidden cards.
    piles: () => drawn.map((q) => {
      const S = cur(), rank = new Map(S.frames.map((f, i) => [f.id, i])), h = heaps.get(q.id), d = cards.get(q.ids[q.first]);
      return { id: q.id, cards: q.ids.map((x) => rank.get(x)), fns: q.ids.map((x) => U(get(x).fn).q),
               home: (homeOf(q.id) || { id: null }).id, left: h.left, top: h.top, mark: d ? d.el.querySelector(".hidden-below").textContent : null };
    }),
    // Where every card open lies, as drawn, in the order of opening; its distance to the front on the thread,
    // and its green edge as drawn: [width in px, opacity], or null.
    geometry: () => cur().frames.map((f) => {
      const c = cards.get(f.id);
      return c ? { pile: Number(c.el.dataset.pile), left: parseFloat(c.el.style.left), top: parseFloat(c.el.style.top),
                   z: Number(c.el.style.zIndex), shown: !c.el.classList.contains("buried"),
                   thread: c.el.dataset.thread === "" ? null : Number(c.el.dataset.thread), edge: edgeOf(c.el),
                   front: c.el.classList.contains("top") } : null;
    }),
    // One card for each card open, and no other card.
    live: () => {
      const S = cur(), els = [...document.querySelectorAll("#pile .card:not(.leaving)")];
      return { frames: S.frames.length, cards: els.length, each: S.frames.every((f) => cards.has(f.id) && els.includes(cards.get(f.id).el)) };
    },
    bubbles: (on) => { if (on !== undefined && !!on !== bubbles) toggleBubbles(); return bubbles; },
    // The comments in the post-it of the card at the front, if it shows some.
    note: () => {
      const b = document.querySelector("#pile .card.top .bubble");
      const c = b && !b.hidden && b.querySelector(".comment");
      return c ? c.textContent : null;
    },
    // The comments of the card at the front: how many lines carry some, how many
    // lines it has, whether the line read has a bubble to show.
    // A comment laid out: its blocks (kind, text, gap); every comment that a card shows.
    layout: (text) => layout(text.split("\n")),
    said: () => [...F, ...D.map((d) => d.rec)].flatMap((r) => [r.c, r.c2 && r.c2[0]]).filter(Boolean),
    noteInfo: () => {
      const f = top(), sp = split(f.fn), i = readingIndex(f);
      return { notes: sp.notes.size, lines: sp.lines.filter((ln) => !ln.folded).length, folds: sp.lines.filter((ln, j) => ln.folded && j + 1 < sp.lines.length && !sp.lines[j + 1].folded).length, cursorNote: noteFor(sp, i) !== null };
    },
    // The links of the line read of the card at the front, as Shift+Enter offers them.
    links: () => lineLinks(top()).concat(fieldUses(top())).map((it) => (it.call !== undefined
      ? { what: "call", name: steps(top().fn)[it.call].n, k: it.call }
      : it.r ? { what: "name", name: it.r.name, kind: KINDS[it.r.kind], write: it.r.write, line: it.r.l, i: it.r.i,
                 opens: (() => { const d = defOf(it.r, top().fn); return d ? { card: U(d.u).q, sort: sortOf(d.u), line: d.line } : null; })() }
        : { what: it.write ? "writer" : "reader", name: F[it.use].q })),
    // A link of the line read taken, by its rank among them.
    link: (j) => { const its = lineLinks(top()).concat(fieldUses(top())); return its[j] ? takeLink(its[j]) : false; },
    // Every name of the card at the front, as the facts say: [line, col, len, name, kind, write], and where it leads.
    names: (i) => namesOf((i === undefined ? top() : cur().frames[i]).fn).map((r) => {
      const d = defOf(r, (i === undefined ? top() : cur().frames[i]).fn);
      return [r.off, r.col, r.len, r.name, KINDS[r.kind], r.write, d ? [U(d.u).q, sortOf(d.u), d.line, d.u] : null];
    }),
    // The links the arrows stop at in the card at the front, in order: a step
    // ("k" and its rank) or a name ("r" and its rank).
    stops: () => stopsOf(top().fn).map((x) => (x.r ? "r" + x.r.i : "k" + x.k)),
    // The i-th name of the card at the front followed, as by a click.
    follow: (i) => { const r = namesOf(top().fn)[i]; return r ? follow(r) : false; },
    // The names drawn in the card at the front: [line, col, text, kind, write, a link].
    nameLinks: () => {
      const c = cards.get(top().id);
      return c ? [...c.el.querySelectorAll("pre .ln .name")].map((a) => {
        const ln = a.closest(".ln"), tx = ln.querySelector(".tx");
        let col = 0;
        for (const n of tx.childNodes) { if (n === a) break; col += n.textContent.length; }
        return [Number(ln.dataset.i), col, a.textContent, KINDS.find((k) => a.classList.contains("k-" + k)),
                a.classList.contains("write"), a.tagName === "A"];
      }) : [];
    },
    // The field of the class card at the front, as the facts say it.
    field: () => {
      const f = top();
      if (!isClass(f.fn)) return null;
      const k = selectedStep(f), fd = k === null ? null : FD[steps(f.fn)[k].d];
      return { cls: U(f.fn).q, k, fact: fd && { name: fd.n, type: fd.t, w: (fd.w || []).map((u) => F[u].q), r: (fd.r || []).map((u) => F[u].q),
                                                 line: steps(f.fn)[k].l, y: fd.y === undefined ? null : C[fd.y].q } };
    },
    // From the class card at the front, the j-th function that assigns (write) or reads its field at the line read.
    use: (write, j) => {
      const f = top(), k = selectedStep(f);
      if (!isClass(f.fn) || k === null) return false;
      const fd = FD[steps(f.fn)[k].d], ids = (write ? fd.w : fd.r) || [];
      return ids[j] === undefined ? false : openUse(ids[j], k, write);
    },
    // The card at the front: its title band as drawn (and the file it should name),
    // the post-it at its top (and the comment it should show), what the bubble
    // shown holds; its width, the width of COLUMNS columns (--card-w) and of the
    // table; its longest line, and whether its lines overflow the card.
    band: () => {
      const u = top().fn, rec = U(u), c = cards.get(top().id), b = c && c.el.querySelector(".title"), p = c && c.el.querySelector(".postit");
      const pre = c && c.el.querySelector("pre");
      return b ? { kind: [...b.querySelectorAll(".kind")].map((x) => x.textContent), name: b.querySelector(".name").textContent,
                   file: b.querySelector(".file") ? b.querySelector(".file").textContent : null,
                   path: M.files && rec.f !== undefined ? M.files[rec.f] : null,
                   note: p ? (() => { const t = p.querySelector(".text"), m = p.querySelector(".more");
                     return { hidden: t.scrollHeight - t.clientHeight, lines: t.scrollHeight / parseFloat(getComputedStyle(t).lineHeight), open: p.classList.contains("open"),
                              more: getComputedStyle(m).display === "none" ? null : m.textContent, share: p.offsetHeight / c.el.offsetHeight,
                              wide: p.offsetWidth <= c.el.clientWidth && t.scrollWidth <= t.clientWidth + 1 }; })() : null,
                   postit: p ? [...p.querySelector(".text").children].map((x) => x.textContent).join("\n") : null, comment: rec.c || null,
                   other: rec.c2 ? { text: rec.c2[0], path: M.files[rec.c2[1]], line: rec.c2[2] } : null,
                   bubble: [...c.el.querySelectorAll(".bubble:not([hidden]) > *")].map((x) => x.className),
                   width: c.el.offsetWidth, columns: parseFloat($("pile").style.getPropertyValue("--card-w")) || null,
                   table: $("pile").clientWidth, longest: Math.max(0, ...rec.x.map((x) => x.length)),
                   overflow: !!pre && pre.scrollWidth > pre.clientWidth + 1 } : null;
    },
    // Every name of every text of the model, as the page reads them: how many, and
    // those that lead nowhere (rule Lien: none).
    closed: () => {
      let names = 0, texts = 0, lost = 0;
      const nowhere = [];
      for (let u = 0; u < NF + D.length; u++) {
        if (!U(u).x) continue;
        texts++;
        for (const r of namesOf(u)) {
          names++;
          if (defOf(r, u)) continue;
          lost++;
          if (nowhere.length < 20) nowhere.push([sortOf(u), U(u).q, r.l, r.name, KINDS[r.kind]]);
        }
      }
      return { texts, names, lost, nowhere };
    },
    // The model: what it holds.
    model: () => ({ format: M.format, language: M.source.language || "c++", functions: NF, slice: M.source.functions, classes: C.length, fields: FD.length,
                    variables: V.length, typedefs: T.length, enums: E.length, macros: X.length, declarations: D.length }),
    // Every line of comment of every body goes with one line of code.
    comments: () => {
      let functions = 0, lines = 0, attached = 0, noted = 0;
      F.forEach((rec, fn) => {
        if (!rec || !rec.x) return;
        const sp = split(fn);
        functions++;
        lines += sp.lines.filter((l) => l.comment).length;
        for (const at of sp.notes.values()) { attached += at.length; noted++; }
      });
      return { functions, lines, attached, noted };
    },
  };

  // The piles back, with the cards they were saved with.
  if (restored && saved.table && Array.isArray(saved.table.heaps)) {
    const t = saved.table;
    heaps.clear();
    for (const [id, h] of t.heaps) heaps.set(id, Object.assign({}, h, { order: h.order.slice() }));
    for (const [id, h] of t.of) if (heaps.has(h)) heapOf.set(id, h);
    nextHeap = Math.max(1, t.nextHeap | 0, ...heaps.keys()) + 1;
    Object.assign(trailBox, t.trail);
    if (typeof t.zoom === "number" && t.zoom > 0 && t.zoom !== zoom) {
      rescale(zoom / t.zoom, EDGES * Math.max(2, Math.round(4 * t.zoom)));
      for (const h of heaps.values()) if (h.first) { h.left = MARGIN; h.top = MARGIN; }
    }
    raisedFor = cur().front;
    if (saved.reading) reading = { p: cur(), i: saved.reading.i, r: saved.reading.r === null ? undefined : nameAt(top().fn, saved.reading.r) || undefined };
  }
  if (restored && saved.depth > 0) depthLimit = saved.depth | 0;
  $("pile").replaceChildren();
  render();

  return {
    snapshot, stack, openStack,
    // What the reader is in the middle of: the table should not be drawn again now.
    busy: () => !!(drag || trailDrag || searching || choosing || playing || panel || bar || picked()),
    find: (text) => openSearch(text),
    // Where the text of the card at the front is.
    front: () => { const rec = U(top().fn); return M.files ? { file: M.files[rec.f], line: rec.l, end: rec.l + rec.x.length } : null; },
    // The table closed: nothing of it is left on the page.
    close() {
      stop();
      pauseTime();
      over.abort();
      watching.forEach((o) => o.disconnect());
      if (searching) closeSearch();
      closeChooser();
      closePanel();
      closeBar();
      hideTip();
      hint.remove();
      tip.remove();
      for (const c of cards.values()) c.el.remove();
      $("pile").replaceChildren();
      $("trail").replaceChildren();
      document.querySelector("main").hidden = $("tools").hidden = true;
      window.table = null;
    },
  };
  }

  // The scales of the table, and the one kept by the browser.
  const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  function savedZoom() {
    let z = 1;
    try { z = Number(localStorage.getItem("ariane.zoom")) || 1; } catch (e) { /* private mode */ }
    return Math.min(ZOOMS[ZOOMS.length - 1], Math.max(ZOOMS[0], z));
  }

  window.ArianeTable = { open, format: "ariane-model/4" };
  // A standalone page: its model is in it. Inside a page that is itself reloaded (an artifact), the table is kept across.
  const embedded = JSON.parse(($("embedded") || { textContent: "null" }).textContent);
  if (embedded) {
    const hot = window.claude && window.claude.hot;
    const boot = (kept) => {
      const t = open(embedded, kept && kept.table2, { key: (embedded.source && embedded.source.describe) || "page" });
      if (hot && hot.snapshot) hot.snapshot(() => ({ table2: t.snapshot(false) }));
    };
    if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
  } else if (location.protocol === "file:") {
    $("waiting").textContent = "Cette page doit venir d'un serveur : un navigateur ne lance pas ses programmes depuis un fichier.";
    $("waiting").hidden = false;
  }
})();

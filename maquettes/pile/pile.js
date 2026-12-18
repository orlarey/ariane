// Ariane, maquette: the pile of cards.
//
// A simulated walk through the text of the compiler, as in a debugger that keeps
// the whole picture. Each function at work is a card. When the current function
// calls another, the callee's card is laid over the caller's, like a printed
// page on another, shifted a little; it is brought in from the right, lifted,
// and put down on the pile, and a card closed is taken away to the right. The
// caller's card stays whole underneath, and the top bands of the cards below say
// where one comes from. Five cards are shown; the deeper ones are kept under
// them, counted. The cross of the top card closes it, back to the caller.
// Below, the trail draws the whole walk so far over time, as a flame chart: it
// says what has been done; the progress of each card says what remains.
//
// The walk follows the text, not an execution. A step is a call to a function
// of the model, in the order of the text; the conditions around it are shown,
// not evaluated. A virtual call on the object itself is resolved as C++ does,
// from the class of the object, when the walk knows it (the class of a method
// chosen for a virtual call, or of a constructor); otherwise the reader chooses.
// Nothing is guessed.
//
// Each function at work has one card, and only one, and the card of a call is
// laid on the card of its caller. Dragging a card by its band takes it out of
// its pile, with the cards laid on it, into a pile apart: there the calls of its
// caller open from then on, and a thread ties the pile to the line of the call.
// Several piles may lie on the table; R makes one again.
//
// The comments are shown apart from the code by default: the code alone, each
// comment in a bubble beside the line it goes with (B shows them in place again).
//
// Keys. Up and down move the reader from line to line in the card at work (the
// lines shown: in bubbles, the comment lines are skipped); that is a view, not a
// move of the walk, and it is forgotten at the next move in time. Right and left
// go to the next and the previous call, from the line the reader is on, and on a
// line with several calls from one to the next; at either end nothing moves.
// Enter goes into the call on the line, Escape out of the function, back to the
// caller on the line of the call, as it was left, the call marked as walked
// (right then goes past it). Cmd+Z (Ctrl+Z) goes back in time one move, and
// Cmd+Shift+Z (Ctrl+Shift+Z) replays it. Space plays the walk by itself, entering
// calls down to a depth limit. Every state is kept, so any move is undone
// exactly, and the trail is a time line one can click.
//
// The model is inlined by extract/codemodel.py --page, or read from model.json
// beside the page.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);

  // Read model.json beside the page, saying how much has come.
  async function load(url) {
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(url + " : " + r.status);
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      $("pile").textContent = "Chargement du modèle du code : " + (got / 1e6).toFixed(1) + " Mo";
    }
    return JSON.parse(await new Blob(chunks).text());
  }

  /* global ARIANE_EMBEDDED_MODEL */
  const embedded = typeof ARIANE_EMBEDDED_MODEL !== "undefined" ? ARIANE_EMBEDDED_MODEL : null;
  const boot = (saved) => {
    if (embedded) start(embedded, saved);
    else load("model.json").then((m) => start(m, saved))
      .catch((e) => { $("pile").textContent = "Le modèle n'a pas pu être lu (" + e.message + ")."; });
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot);
  else boot((hot && hot.data) || {});

  function start(M, saved) {
  if (!M || M.format !== "ariane-model/1") {
    $("pile").textContent = "Cette maquette lit un modèle du code (ariane-model/1), inclus par extract/codemodel.py --page ou posé à côté d'elle (model.json).";
    return;
  }
  const F = M.functions;
  const C = M.classes || [];

  // ---- the facts --------------------------------------------------------------------
  const stepCache = new Map();
  function steps(fn) {           // the steps of a body: its calls to functions of the model
    if (!stepCache.has(fn)) stepCache.set(fn, F[fn].s.filter((s) => s.t !== undefined));
    return stepCache.get(fn);
  }
  function phases(fn) {          // the -time phases of a body, as line ranges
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
  const isConstructor = (fn) => F[fn].k !== undefined && C[F[fn].k].q.split("::").pop() === F[fn].n;
  const firstSentence = (text) => {
    const t = text.replace(/@brief\s+/g, "").replace(/\s+/g, " ").trim();
    const m = /^(.+?[.!?])(\s|$)/.exec(t);
    const s = m ? m[1] : t;
    return s.length > 170 ? s.slice(0, 167) + "…" : s;
  };

  // ---- the state: a pile of frames, and the time line of all the states ----------------
  // A frame: the function, the cursor (0..n-1 on its steps; 0 when it has none),
  // whether the call at the cursor has been walked (done: one came back from it),
  // the class of its object when known (dyn, with sure), and how it was reached.
  let nextId = 1;
  const frame = (fn, extra) => Object.freeze(Object.assign(
    { id: nextId++, fn, cursor: 0, done: false, dyn: null, sure: false, via: null, how: "" }, extra));
  const at = (f, cursor) => Object.freeze(Object.assign({}, f, { cursor, done: false }));
  const walked = (f) => Object.freeze(Object.assign({}, f, { done: true }));
  const lastStep = (fn) => Math.max(0, steps(fn).length - 1);

  let times = [Object.freeze([frame(M.source.entry, {})])];
  // The comments: in the code as written, or apart, in bubbles (the default).
  let bubbles = saved && saved.bubbles !== undefined ? !!saved.bubbles : true;
  // A pile kept across a reload of the page: functions, cursors, classes, how.
  if (saved && Array.isArray(saved.pile) && saved.pile.length) {
    try {
      const p = [];
      for (const [fn, saved_cursor, dyn, sure, how, done] of saved.pile) {
        if (!F[fn]) throw new Error("absent");
        const caller = p[p.length - 1];
        const cursor = Math.min(saved_cursor, lastStep(fn));
        p.push(frame(fn, { cursor, done: !!done && cursor === saved_cursor, dyn, sure, how,
                           via: caller ? steps(caller.fn)[caller.cursor] || null : null }));
      }
      times = [Object.freeze(p)];
    } catch (e) { /* a pile of another model: start afresh */ }
  }
  if (hot && hot.snapshot) {
    hot.snapshot(() => ({ pile: pile().map((f) => [f.fn, f.cursor, f.dyn, f.sure, f.how, f.done]), bubbles,
      // The layout: the places of the calls, by the rank of their card in the pile of calls.
      table: { start, places: pile().filter((f) => layout.has(f.id)).map((f) => {
        const e = layout.get(f.id);
        return [pile().indexOf(f), e.left, e.top, e.w, e.h];
      }) } }));
  }
  let now = 0;
  // The line the reader is on in the card at work: a view, kept apart from the
  // walk; it starts on the line of the cursor and is forgotten at every move in time.
  let reading = null;              // { p: the state it belongs to, i: the index of the line in the body }
  const pile = () => times[now];
  const top = () => pile()[pile().length - 1];
  const signature = (p) => p.map((f) => f.fn + ":" + f.cursor + (f.done ? "+" : "")).join("/");

  function commit(p) {
    if (now + 1 < times.length && signature(times[now + 1]) === signature(p)) now++;   // replay
    else { times = times.slice(0, now + 1).concat([Object.freeze(p)]); now++; }
    render();
    return true;
  }

  // ---- the moves -------------------------------------------------------------------------
  function next() {
    const p = pile(), f = top();
    if (f.cursor < lastStep(f.fn)) return commit([...p.slice(0, -1), at(f, f.cursor + 1)]);
    return out();
  }
  // Out of a function: back to the caller as it was left, on the line of the
  // call, the call marked as walked.
  function out() {
    const p = pile();
    if (p.length === 1) { nudge(); return false; }
    return commit([...p.slice(0, -2), walked(p[p.length - 2])]);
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
    if (reading && reading.p === pile()) return reading.i;
    const s = steps(f.fn)[f.cursor];
    if (s) return s.l - F[f.fn].l;
    return Math.max(0, split(f.fn).lines.findIndex((ln) => ln.code));
  }
  function selectedStep(f) {
    const ss = steps(f.fn), no = F[f.fn].l + readingIndex(f);
    if (ss[f.cursor] && ss[f.cursor].l === no) return f.cursor;
    const k = ss.findIndex((s) => s.l === no);
    return k < 0 ? null : k;
  }
  // To the next call (d = 1) or the previous one (d = -1), from the line the
  // reader is on: a move of the walk, the cursor on that call. Past the first or
  // the last call, nothing moves. Back to the call at the cursor, the walk stays.
  function item(d) {
    const p = pile(), f = top(), ss = steps(f.fn);
    const no = F[f.fn].l + readingIndex(f), sel = selectedStep(f);
    let k;
    if (sel !== null) k = sel + d;
    else if (d > 0) k = ss.findIndex((s) => s.l > no);
    else { k = -1; ss.forEach((s, j) => { if (s.l < no) k = j; }); }
    if (k < 0 || k >= ss.length) { nudge(); return false; }
    if (k === f.cursor) { reading = null; markCursor(); return true; }
    return commit([...p.slice(0, -1), at(f, k)]);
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
          return { fn: a, dyn: f.dyn, sure: true, how: "appel virtuel résolu : l'objet est un " + C[f.dyn].q };
        }
      }
    }
    return { choices: s.t, hint: s.s && f.dyn !== null ? C[f.dyn].q : null };
  }

  // Into the call k (the call at the cursor by default): the cursor of the caller
  // moves to it, in the same move.
  function enter(choice, k) {
    const p = pile(), f = top(), ss = steps(f.fn);
    if (k === undefined) k = f.cursor;
    const s = ss[k];
    if (!s) { nudge(); return false; }
    let r = resolve(s, f);
    if (r.choices) {
      if (choice === undefined) { openChooser(s, r, k); return false; }
      const a = r.choices[choice];
      if (a === undefined) return false;
      r = { fn: a, dyn: F[a].k === undefined ? null : F[a].k, sure: true,
            how: "méthode choisie par le lecteur, parmi " + r.choices.length };
    }
    const caller = k !== f.cursor || f.done ? at(f, k) : f;      // into it again: no longer walked
    return commit([...p.slice(0, -1), caller, frame(r.fn, { dyn: r.dyn, sure: r.sure, via: s, how: r.how })]);
  }
  function openSelected() {        // Enter: into the call on the line the reader is on
    const k = selectedStep(top());
    if (k === null) { nudge(); return false; }
    return enter(undefined, k);
  }

  function goToStep(i) {           // a name clicked in the lines: into that call
    enter(undefined, i);
  }
  function popTo(depth) {          // a card behind clicked: out, down to it
    while (pile().length - 1 > depth) out();
  }

  // ---- playing the walk by itself ----------------------------------------------------------
  let playing = null;
  let depthLimit = 3;
  const SPEED = 450;
  function onPile(fn) { return pile().some((f) => f.fn === fn); }
  function tick() {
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
  const why = (fn, full) => (F[fn].p
    ? el("div", { class: "why" }, full ? F[fn].c : firstSentence(F[fn].c))
    : el("div", { class: "why missing" }, "pourquoi manquant"));
  // The pourquoi of a card, as a post-it stuck at its top, always in sight: the
  // comment that goes with the function, or the note that it lacks one.
  const whyNote = (fn) => (F[fn].p
    ? el("div", { class: "postit" }, el("div", { class: "head" }, "pourquoi"), el("div", { class: "text" }, F[fn].c))
    : el("div", { class: "postit missing" }, el("div", { class: "head" }, "pourquoi manquant"),
        F[fn].c ? el("div", { class: "text" }, "trop court : « " + F[fn].c + " »") : null));
  const progress = (f) => {
    const n = steps(f.fn).length;
    return n ? (f.cursor + (f.done ? 1 : 0)) / n : 1;
  };
  const progressText = (f) => {
    const n = steps(f.fn).length;
    return n === 0 ? "aucun pas" : "pas " + (f.cursor + 1) + " sur " + n;
  };

  function render() {
    $("source").textContent = [M.source.describe, "entrée : " + F[M.source.entry].q,
      M.source.functions + " fonctions dans la tranche, " + M.source.with_pourquoi + " avec un pourquoi"].join(" · ");
    $("bubbles").textContent = bubbles ? "Commentaires : en bulles" : "Commentaires : dans le code";
    $("bubbles").setAttribute("aria-pressed", bubbles ? "true" : "false");
    renderPile();
    renderSheet();
    renderTrail();
  }

  // ---- the table: the cards, in piles -------------------------------------------------------
  // Each function at work has one card, and only one. The cards lie in piles on
  // the table, which follow from two things kept apart: the pile of calls (the
  // walk, f0 ... fn, in time) and the layout, what the reader has arranged: for
  // some cards a, a place where the calls of a open. Going up the pile of calls,
  // a new pile starts after every card that has such a place, at that place; if
  // the card at work has one, it is an empty place, waiting for its next call. So
  // the card of a call is laid on the card of its caller, or at the place of its
  // caller's calls; a pile is a run of calls, and a thread (the thread of Ariane)
  // ties every pile to the line of the call in the card it comes from. Moving
  // cards changes the layout, never the walk; the layout is kept by the identity
  // of the cards, so going back in time finds the piles as they were.
  //
  // In a pile, a card is laid over its caller's, shifted a little right and down,
  // so that the top band of every card below stays in sight. Only the last
  // VISIBLE cards of a pile are shown: the deeper ones are kept, hidden, under the
  // deepest card shown, whose paper edges and band say how many there are. A card
  // covered by another comes up whole while the pointer rests on its top band,
  // and a click on it returns there; on a card at the top of its pile, a click on
  // its band does. The cross of the card at work closes it, as Escape does. The
  // cards are kept from one move to the next, so a card is found again as it was
  // left. A new card is brought in from the right (BRING ms), a card closed taken
  // away there.
  const DX = 16, DY = 34;          // the shift of a card on the one below
  const VISIBLE = 5;               // the cards of a pile shown, the top one included
  const EDGE = 4, EDGES = 3;       // the paper edges of the hidden cards: step and most drawn
  const MARGIN = EDGE * EDGES;     // room kept up and left for those edges
  const BRING = 650, TAKE = 380;   // ms to bring a card in from the right, to take one away
  const cards = new Map();         // frame id -> { id, frame, el }: one card for each function at work
  const layout = new Map();        // frame id -> { left, top, w, h, z }: where the calls of that card open
  let start = null;                // { left, top }: the first pile, when it has been moved
  let zTop = 0;                    // the pile touched last lies over the others
  let piles = [];                  // the piles drawn: { at (the card they come from, or null), from, to }
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The piles of a pile of calls: indices from..to, and the card they come from.
  function pilesOf(p) {
    const out = [{ at: null, from: 0, to: 0 }];
    p.forEach((f, i) => {
      out[out.length - 1].to = i;
      if (i < p.length - 1 && layout.has(f.id)) out.push({ at: f.id, from: i + 1, to: i + 1 });
    });
    return out;
  }
  const origin = (q) => (q.at === null ? start || { left: MARGIN, top: MARGIN } : layout.get(q.at));
  const deepestShown = (q) => Math.max(q.from, q.to - VISIBLE + 1);
  const pileOf = (fid) => { const i = pile().findIndex((f) => f.id === fid); return piles.findIndex((q) => q.from <= i && i <= q.to); };

  function makeCard(f) {
    const c = { id: f.id, frame: null, el: el("div", { class: "card" }) };
    let timer = null;
    const stopIt = (e) => { e.preventDefault(); e.stopPropagation(); };
    c.el.addEventListener("click", (e) => {
      if (dragged) { stopIt(e); return; }
      const cls = c.el.classList;
      if (e.target.closest(".close") || !cls.contains("under")) return;    // the card at work: as it is
      if (!cls.contains("covered")) {                // at the top of its pile: its band returns there
        if (e.target.closest("a.call")) { stopIt(e); return; }
        if (!e.target.closest(".title")) return;
      }
      stopIt(e);
      clearTimeout(timer);
      const at = pile().findIndex((x) => x.id === c.id);
      if (at >= 0) { stop(); popTo(at); }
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

  // The things drawn on the table besides the cards: the empty place, the threads.
  let placeEl = null, threadsEl = null;
  function tableParts(box) {
    if (threadsEl && threadsEl.parentNode === box) return;
    box.replaceChildren();                         // the word of the loading, if any
    threadsEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    threadsEl.id = "threads";
    placeEl = el("div", { class: "place", hidden: "" },
      el("div", { class: "head" }, el("span", { class: "what" }),
        el("button", { class: "close", type: "button", "aria-label": "retirer cette place",
                       title: "retirer cette place : les appels s'ouvriront de nouveau sur la carte",
                       onclick: (e) => { e.stopPropagation(); layout.delete(top().id); render(); } }, "×")));
    box.append(threadsEl, placeEl);
  }

  function renderPile() {
    const p = pile(), n = p.length;
    const box = $("pile");
    tableParts(box);
    const ids = new Set(p.map((f) => f.id));
    for (const [id, c] of cards) {
      if (ids.has(id)) continue;
      cards.delete(id);
      takeAway(c.el);
    }
    piles = pilesOf(p);
    const shown0 = piles[0].to - deepestShown(piles[0]) + 1;
    box.style.height = "calc(var(--card-h) + " + (MARGIN + (shown0 - 1) * DY) + "px)";
    box.style.setProperty("--shift", MARGIN + (shown0 - 1) * DX + "px");
    let arrived = null;
    piles.forEach((q, k) => {
      const first = deepestShown(q);
      for (let i = q.from; i <= q.to; i++) {
        const f = p[i];
        let c = cards.get(f.id), isNew = false;
        if (!c) { c = makeCard(f); cards.set(f.id, c); box.append(c.el); isNew = true; }
        if (c.frame !== f) { fill(c.el, f); c.frame = f; }
        markLines(c.el, f, i === n - 1);
        const cls = c.el.classList;
        c.el.dataset.pile = String(k);
        c.el.dataset.at = String(i);                  // its rank in the pile of calls
        cls.toggle("side", k > 0);
        cls.toggle("buried", i < first);
        cls.toggle("under", i < n - 1);
        cls.toggle("covered", i < q.to);
        cls.toggle("top", i === n - 1);
        cls.toggle("root", i === 0);
        if (i === q.to) cls.remove("peek");
        c.el.title = i < q.to ? "revenir ici : sortir jusqu'à " + F[f.fn].q : "";
        // The deepest card shown in a pile carries the hidden ones: their edges, their number, their names.
        const hidden = i === first ? first - q.from : 0;
        cls.toggle("on-hidden", hidden > 0);
        c.el.style.setProperty("--edges", edges(Math.min(hidden, EDGES)));
        const mark = c.el.querySelector(".hidden-below");
        mark.textContent = hidden ? "+ " + hidden + (hidden > 1 ? " cartes dessous" : " carte dessous") : "";
        mark.title = hidden ? "Dessous, de la plus profonde : " + p.slice(q.from, first).map((g) => F[g.fn].q).join(" › ") : "";
        const band = c.el.querySelector(".title");
        band.title = i === 0 ? "glisser : déplacer la première pile"
          : layout.has(p[i - 1].id) && i === q.from ? "glisser : déplacer cette pile ; la lâcher sur la bande de " + F[p[i - 1].fn].q + " la remet dessus"
          : "glisser : sortir cette carte" + (i < q.to ? ", et celles posées sur elle," : "") + " de la pile, en une pile à part";
        const close = c.el.querySelector(".close");
        close.title = i > 0 ? "Fermer : revenir à " + F[p[i - 1].fn].q + ", sur la ligne de l'appel (Échap)" : "";
        if (isNew && i === n - 1 && n > 1) arrived = c.el;
      }
    });
    // The empty place of the card at work: where its next call will open.
    const e = layout.get(p[n - 1].id);
    placeEl.hidden = !e;
    if (e) placeEl.querySelector(".what").textContent = "ici s'ouvriront les appels de " + F[p[n - 1].fn].q;
    placeCards();
    if (arrived) arrive(arrived);
    drawThreads();
  }

  // Where every card lies: its pile's place, shifted by its rank among those shown.
  function placeCards() {
    const p = pile();
    for (const q of piles) {
      const o = origin(q), first = deepestShown(q), e = q.at === null ? null : layout.get(q.at);
      for (let i = q.from; i <= q.to; i++) {
        const c = cards.get(p[i].id);
        if (!c) continue;
        const j = Math.max(0, i - first);
        c.el.style.left = o.left + j * DX + "px";
        c.el.style.top = o.top + j * DY + "px";
        c.el.style.zIndex = String((e ? 100 + 10 * e.z : 10) + j);
        c.el.style.width = e ? e.w + "px" : "";
        c.el.style.height = e ? e.h + "px" : "";
      }
    }
    const e = layout.get(p[p.length - 1].id);
    if (e) {
      placeEl.style.left = e.left + "px";
      placeEl.style.top = e.top + "px";
      placeEl.style.width = e.w + "px";
      placeEl.style.height = e.h + "px";
      placeEl.style.zIndex = String(100 + 10 * e.z);
    }
  }

  // The thread of Ariane: from the line of the call, in the card a pile comes
  // from, to the band of the first card of that pile shown (or to the empty place).
  let threadFrame = 0;
  function drawThreads() {
    cancelAnimationFrame(threadFrame);
    threadFrame = requestAnimationFrame(() => {
      if (!threadsEl) return;
      const p = pile(), b = $("pile").getBoundingClientRect(), out = [];
      for (const q of piles.slice(1)) {
        const from = cards.get(p[q.from - 1].id), to = cards.get(p[deepestShown(q)].id);
        if (from && to) out.push(...thread(from.el, to.el.getBoundingClientRect(), b));
      }
      if (!placeEl.hidden) out.push(...thread(cards.get(top().id).el, placeEl.getBoundingClientRect(), b));
      threadsEl.replaceChildren(...out);
    });
  }
  // A thread leaves the name called, in the line of the call (kept within the
  // lines in sight), and reaches the band of the pile: sideways when the pile
  // lies beside the name, else up or down to it.
  function thread(callerEl, r, b) {
    const ns = "http://www.w3.org/2000/svg";
    const pre = callerEl.querySelector("pre");
    const from = callerEl.querySelector("a.call.here") || callerEl.querySelector(".ln.cur") || callerEl.querySelector(".title");
    const c = from.getBoundingClientRect(), a = (pre || callerEl).getBoundingClientRect();
    const y = Math.min(Math.max(c.top + c.height / 2, a.top + 8), a.bottom - 8);
    const band = r.top + 16;
    let sx, sy, ex, ey, t1, t2;                       // ends, and their tangents
    if (r.left >= c.right) { sx = c.right; sy = y; ex = r.left; ey = band; t1 = [1, 0]; t2 = [1, 0]; }
    else if (r.right <= c.left) { sx = c.left; sy = y; ex = r.right; ey = band; t1 = [-1, 0]; t2 = [-1, 0]; }
    else {
      const down = r.top >= y;
      sx = Math.min(Math.max((c.left + c.right) / 2, a.left + 8), a.right - 8);
      sy = down ? Math.min(c.bottom, a.bottom - 8) : Math.max(c.top, a.top + 8);
      ex = Math.min(Math.max(sx, r.left + 24), r.right - 24); ey = down ? r.top : r.top + 32;   // the band, from above or below
      t1 = [0, down ? 1 : -1]; t2 = t1;
    }
    sx -= b.left; sy -= b.top; ex -= b.left; ey -= b.top;
    const k = Math.max(40, Math.hypot(ex - sx, ey - sy) / 2);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M ${sx} ${sy} C ${sx + k * t1[0]} ${sy + k * t1[1]}, ${ex - k * t2[0]} ${ey - k * t2[1]}, ${ex} ${ey}`);
    const dot = (x, yy) => {
      const d = document.createElementNS(ns, "circle");
      d.setAttribute("cx", x); d.setAttribute("cy", yy); d.setAttribute("r", 3.5);
      return d;
    };
    return [path, dot(sx, sy), dot(ex, ey)];
  }

  // A card of a pile apart resized by its corner: the whole pile takes that size.
  const sized = new ResizeObserver((entries) => {
    let changed = false;
    for (const { target } of entries) {
      if (!target.classList.contains("side") || target.classList.contains("covered") || !target.isConnected) continue;
      const q = piles[Number(target.dataset.pile)], e = q && q.at !== null ? layout.get(q.at) : null;
      if (!e) continue;
      const w = target.offsetWidth, h = target.offsetHeight;
      if (Math.abs(w - e.w) > 1 || Math.abs(h - e.h) > 1) { e.w = w; e.h = h; changed = true; }
    }
    if (changed) { placeCards(); drawThreads(); }
  });

  // R: one pile again, where it was at the start.
  function tidy() {
    layout.clear();
    start = null;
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
    ], { duration: BRING }).finished.then(drawThreads, () => null);
  }

  // A card closed is taken away to the right, lifted first, then gone.
  function takeAway(card) {
    card.querySelectorAll("pre").forEach((pre) => resized.unobserve(pre));
    sized.unobserve(card);
    card.classList.add("leaving");
    card.classList.remove("top");                   // the card on top is the one that stays
    if (reduced()) { card.remove(); return; }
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
    const fn = f.fn, rec = F[fn], ss = steps(fn);
    const s = ss[f.cursor];
    const pre = card.querySelector("pre");
    const scroll = pre ? pre.scrollTop : null;
    if (pre) resized.unobserve(pre);
    card.replaceChildren();
    const where = s ? "l. " + s.l + " · " + s.n : "aucun appel";
    card.append(el("div", { class: "title" }, el("span", { class: "name" }, rec.q),
      el("span", { class: "where" }, where),
      f.done ? el("span", { class: "walked", title: "appel déjà parcouru : Entrée y entre de nouveau" }, "✓ parcouru") : null,
      el("span", { class: "hidden-below" }),
      el("span", { class: "progress" }, progressText(f)),
      el("button", { class: "close", type: "button", "aria-label": "fermer la fonction",
                     onclick: (e) => { e.stopPropagation(); stop(); out(); } }, "×")));
    card.append(el("div", { class: "bar" }, barFill(progress(f))));
    const badges = el("div", { class: "badges" });
    if (f.how) badges.append(el("span", { class: "badge" + (f.how.startsWith("méthode choisie") ? " guess" : "") }, f.how));
    if (f.dyn !== null && !f.how.includes(C[f.dyn].q)) {
      badges.append(el("span", { class: "badge" }, (f.sure ? "objet : " : "objet, au moins : ") + C[f.dyn].q));
    }
    if (f.via && f.via.r) badges.append(el("span", { class: "badge" }, "passée par pointeur : appelée plus tard"));
    if (f.via && f.via.g) {
      const g = M.guards[f.via.g[f.via.g.length - 1]];
      badges.append(el("span", { class: "badge guard", title: "condition du texte, non évaluée" }, g));
    }
    if (badges.childNodes.length) card.append(badges);
    card.append(whyNote(fn));
    const lines = linesOf(f);
    card.append(lines);
    lines.dataset.fn = fn;
    resized.observe(lines);
    requestAnimationFrame(() => {        // marked by then (markLines)
      const cur = lines.querySelector(".ln.cur");
      if (scroll !== null) lines.scrollTop = scroll;
      if (cur) {                           // the pre holds its lines (position: relative)
        const target = Math.max(0, cur.offsetTop + cur.offsetHeight / 2 - lines.clientHeight / 2);
        lines.scrollTo({ top: target, behavior: scroll === null ? "auto" : "smooth" });
      }
      if (bubbles) showNote(lines, f.fn, cur);
    });
  }

  // The marks of the lines of a card: its line (.cur) and its call (.here). On
  // the card at work, the line the reader is on and the call on it; on a card
  // below, the line of the call that opened the card above it. A line that is not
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
    const i = atWork ? readingIndex(f) : ss[f.cursor] ? ss[f.cursor].l - F[f.fn].l : -1;
    const was = pre.querySelector(".ln.cur");
    const line = i >= 0 ? lineAt(pre, i) : null;
    if (atWork && line && reading && reading.p === pile()) reading.i = Number(line.dataset.i);
    const k = atWork ? selectedStep(f) : ss.length ? f.cursor : null;
    if (was && was !== line) was.classList.remove("cur");
    if (line) line.classList.add("cur");
    pre.querySelectorAll("a.call.here").forEach((x) => x.classList.remove("here"));
    const a = k === null ? null : pre.querySelector(`a.call[data-k="${k}"]`);
    if (a) a.classList.add("here");
    if (bubbles && was && was !== line && pre.isConnected) showNote(pre, f.fn, line);
    return line;
  }

  // Up and down: the line before or after, among those shown, in the card at work.
  function moveLine(d) {
    const f = top(), c = cards.get(f.id), pre = c && c.el.querySelector("pre");
    if (!pre) return false;
    const lines = [...pre.querySelectorAll(".ln")];
    const j = lines.indexOf(lineAt(pre, readingIndex(f))) + d;
    if (j < 0 || j >= lines.length) { nudge(); return false; }
    reading = { p: pile(), i: Number(lines[j].dataset.i) };
    markCursor();
    return true;
  }
  // The card at work marked again, its line kept in sight, its bubble shown; the
  // sheet and the threads follow.
  function markCursor() {
    const f = top(), c = cards.get(f.id);
    if (!c) return;
    const line = markLines(c.el, f, true), pre = c.el.querySelector("pre");
    if (line && pre) {
      const h = line.offsetHeight, m = 2 * h, y = line.offsetTop;
      if (y - m < pre.scrollTop) pre.scrollTop = Math.max(0, y - m);
      else if (y + h + m > pre.scrollTop + pre.clientHeight) pre.scrollTop = y + h + m - pre.clientHeight;
      if (bubbles) showNote(pre, f.fn, line);
    }
    renderSheet();
    drawThreads();
  }

  // ---- the lines of a body, and its comments -------------------------------------------
  // Two ways to show them: as written, the comments in place; or the code alone,
  // each comment in a bubble beside the line it goes with: at the cursor, and on
  // the line the pointer rests on. A block of comment lines goes with the next
  // line of code (what it speaks of), a comment at the end of a line with that
  // line. A line marked ❝ has comments; the line numbers stay those of the file,
  // so a gap in them says where comments were taken out. B switches.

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
    const state = { block: false };
    const lines = F[fn].x.map((text) => {
      const kind = lex(text, state);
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
  const bare = (t) => t.replace(/^\/\*+!?\s?/, "").replace(/\s*\*+\/$/, "").replace(/^\/\/+[!<]?\s?/, "")
    .replace(/^\*(?!\/)\s?/, "").trimEnd();
  // The comments of a line as paragraphs: lines in a row are joined; a gap, an
  // empty comment line or the comment at the end of the line itself starts a new
  // one; a line that reads as code (it ends with ; { or }, or is a directive) is
  // kept as it is, on its own.
  function paragraphs(sp, at) {
    const out = [];
    let cur = null, prev = null;
    for (const i of at) {
      const t = bare(sp.lines[i].comment);
      if (prev === null || i !== prev + 1 || !t || sp.lines[i].code) cur = null;
      prev = i;
      if (!t) continue;
      if (/[;{}]$/.test(t) || /^#\s*[a-z]/.test(t)) { out.push({ code: true, text: t }); cur = null; continue; }
      if (cur) cur.text += " " + t;
      else { cur = { code: false, text: t }; out.push(cur); }
    }
    return out;
  }

  function linesOf(f) {
    const rec = F[f.fn], ss = steps(f.fn);
    const index = new Map(ss.map((s, i) => [s, i]));
    const links = new Map();
    for (const s of ss) {
      if (!s.a) continue;
      if (!links.has(s.a[0])) links.set(s.a[0], []);
      links.get(s.a[0]).push([s.a[1], s.a[2], index.get(s)]);
    }
    const ph = phases(f.fn);
    const sp = split(f.fn);
    const pre = el("pre", { class: bubbles ? "bubbles" : "" });
    let blank = false;
    sp.lines.forEach((ln, i) => {
      if (bubbles && !ln.code) {
        if (ln.comment || blank) return;        // a comment line goes to a bubble; one blank line for many
        blank = true;
      } else blank = false;
      const no = rec.l + i;
      const inPhase = ph.find((q) => no >= q.from && no <= (q.to || q.from));
      const noted = bubbles && sp.notes.has(i);
      const line = el("span", { class: "ln" + (inPhase ? " phase" : "") + (noted ? " noted" : ""),
        title: inPhase ? "phase -time « " + inPhase.label + " »" : "" }, el("span", { class: "no" }, String(no)));
      if (bubbles) line.append(el("span", { class: "mk" }, noted ? "❝" : ""));
      line.dataset.i = String(i);
      const tx = el("span", { class: "tx" });
      code(tx, bubbles ? ln.text.slice(0, ln.end) : ln.text, ln.kind, links.get(i) || [], f);
      line.append(tx);
      pre.append(line);
    });
    if (bubbles) {
      pre.append(el("div", { class: "leader", hidden: "" }), el("div", { class: "bubble", hidden: "" }));
      let timer = null;
      const showSoon = (line) => {
        clearTimeout(timer);
        timer = setTimeout(() => showNote(pre, f.fn, line || pre.querySelector(".ln.cur")), 90);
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

  // The bubble of a line, at the right of the card, level with the line and tied
  // to its end by a dotted leader; under the line when the line reaches it. None
  // when the line has no comment.
  // A card narrowed (laid out of the pile) or resized by its corner: its bubble
  // placed again, beside or under its line.
  const resized = new ResizeObserver((entries) => {
    for (const { target: pre } of entries) {
      const line = pre.querySelector(".ln.shown");
      if (bubbles && line && pre.isConnected) showNote(pre, Number(pre.dataset.fn), line);
    }
  });
  function showNote(pre, fn, line) {
    const bubble = pre.querySelector(".bubble"), leader = pre.querySelector(".leader");
    if (!bubble) return;
    const sp = split(fn), rec = F[fn];
    const i = line ? Number(line.dataset.i) : -1;
    const j = i >= 0 ? noteFor(sp, i) : null;
    pre.querySelectorAll(".ln.shown").forEach((x) => x.classList.remove("shown"));
    if (j === null) { bubble.hidden = true; leader.hidden = true; return; }
    const at = sp.notes.get(j);
    const from = rec.l + at[0], to = rec.l + at[at.length - 1];
    const head = "commentaire" + (to > from ? "s des l. " + from + "–" + to : " de la l. " + from)
      + (j !== i ? ", pour l'instruction de la l. " + (rec.l + j) : "");
    bubble.replaceChildren(el("div", { class: "head" }, head),
      ...paragraphs(sp, at).map((p) => el(p.code ? "code" : "p", {}, p.text)));
    bubble.hidden = false;
    line.classList.add("shown");
    const W = pre.clientWidth;
    const width = Math.round(Math.min(460, Math.max(240, W * 0.42)));
    bubble.style.width = width + "px";
    const left = pre.scrollLeft + W - width - 14;
    const tx = line.querySelector(".tx");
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
  // Dragging the band of a card c, called by a, gives the calls of a a place:
  // where c is let go. If c starts a pile already, the pile moves; otherwise c
  // leaves its pile with the cards laid on it (as in a game of patience), a
  // little narrower, so that two piles are read side by side. Let go on the band
  // of a, the pile is laid on a again. The first card moves the first pile; the
  // empty place moves by its band. Below 6 px it is a click, as before.
  let drag = null, dragged = false;
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".close")) return;
    const band = e.target.closest("#pile .card .title, #pile .place .head");
    if (!band) return;
    const card = band.closest(".card");
    if (card && (card.classList.contains("leaving") || card.classList.contains("buried"))) return;
    const entry = card ? [...cards.values()].find((c) => c.el === card) : null;
    if (card && !entry) return;
    e.preventDefault();                              // no text selected on the way
    drag = { id: entry ? entry.id : null, el: card || placeEl, x: e.clientX, y: e.clientY, started: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (e.buttons === 0) { endDrag(); return; }      // let go where the page did not see it
    const box = $("pile"), pr = box.getBoundingClientRect(), m = document.querySelector("main").getBoundingClientRect();
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      if (!drag.el.isConnected) { drag = null; return; }
      drag.started = true;
      stop();
      const p = pile(), r = drag.el.getBoundingClientRect();
      drag.grab = { x: drag.x - r.left, y: drag.y - r.top };
      if (drag.id === null) {                        // the empty place
        drag.key = top().id;
        layout.get(drag.key).z = ++zTop;
      } else {
        const i = p.findIndex((f) => f.id === drag.id);
        if (i < 0) { drag = null; return; }
        if (i === 0) drag.key = null;                // the first pile
        else {
          drag.key = p[i - 1].id;
          const q = piles[pileOf(drag.id)];
          if (q.at === drag.key) layout.get(drag.key).z = ++zTop;     // a pile apart: it moves
          else {                                     // out of its pile, with the cards laid on it
            const from = q.at === null ? null : layout.get(q.at);
            const w = from ? from.w : Math.round(Math.min(r.width, Math.max(480, m.width * 0.5)));
            const h = from ? from.h : Math.round(r.height);
            const gx = Math.min(drag.grab.x, w - 40);
            layout.set(drag.key, { left: Math.round(drag.x - gx - pr.left), top: Math.round(r.top - pr.top), w, h, z: ++zTop });
            drag.grab.x = gx;
          }
        }
        drag.el.classList.remove("peek");
      }
      box.classList.add("dragging");
      render();
    }
    const at = drag.key === null ? (start = start || { left: MARGIN, top: MARGIN }) : layout.get(drag.key);
    if (!at) { drag = null; box.classList.remove("dragging"); return; }
    const w = drag.el.offsetWidth;
    at.left = Math.round(Math.min(Math.max(m.left, e.clientX - drag.grab.x), Math.max(m.left, m.right - w)) - pr.left);
    at.top = Math.round(Math.max(m.top, e.clientY - drag.grab.y) - pr.top);
    placeCards();
    drawThreads();
    // Over the band of the card it comes from, a pile is laid on it again.
    const home = drag.key === null ? null : cards.get(drag.key);
    drag.home = null;
    if (home) {
      const r = home.el.getBoundingClientRect();
      const over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 10 && e.clientY <= r.top + DY + 30;
      if (over) drag.home = home;
      home.el.classList.toggle("target", over);
    }
  });
  function endDrag() {
    if (!drag) return;
    if (drag.started) {
      $("pile").classList.remove("dragging");
      if (drag.home) { drag.home.el.classList.remove("target"); layout.delete(drag.key); }
      render();
      dragged = true;                                // the click that follows is not one
      setTimeout(() => { dragged = false; }, 0);
    }
    drag = null;
  }
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  // The thread follows the lines of the cards as they scroll, and the cards as they move.
  document.addEventListener("scroll", (e) => { if (e.target.closest && e.target.closest("#pile")) drawThreads(); }, true);
  window.addEventListener("resize", drawThreads);
  document.addEventListener("transitionend", (e) => { if (e.target.classList && e.target.classList.contains("card")) drawThreads(); });

  function toggleBubbles() {
    bubbles = !bubbles;
    for (const c of cards.values()) c.frame = null;     // every card drawn again, the other way
    render();
  }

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
    for (const [col, len, k] of links.sort((a, b) => a[0] - b[0])) {
      if (col < pos) continue;
      plain(pos, col);
      const cls = "call" + (k < f.cursor || (k === f.cursor && f.done) ? " done" : "");
      line.append(el("a", { class: cls, href: "#", "data-k": String(k), title: "entrer dans cet appel",
        onclick: (e) => { e.preventDefault(); goToStep(k); } }, text.slice(col, col + len)));
      pos = col + len;
    }
    plain(pos, text.length);
  }

  // ---- the sheet: the step at the cursor ------------------------------------------------------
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

  function renderSheet() {
    const p = pile(), f = top(), ss = steps(f.fn);
    const sheet = $("sheet");
    const parts = [];
    const caller = p.length > 1 ? p[p.length - 2] : null;
    const back = caller ? el("p", {}, "Échap ramène dans ", el("b", {}, F[caller.fn].q),
      ", sur la ligne de l'appel (l. " + steps(caller.fn)[caller.cursor].l + ").") : null;
    const sel = selectedStep(f);
    if (!ss.length) {
      parts.push(el("h2", {}, "Aucun appel dans " + F[f.fn].q));
      parts.push(el("p", {}, "Son corps n'appelle aucune fonction de la tranche ; ↑ ↓ en parcourent les lignes."));
      if (back) parts.push(back);
    } else if (sel === null) {
      parts.push(el("h2", {}, "Ligne " + (F[f.fn].l + readingIndex(f)) + " : aucun appel"));
      parts.push(el("p", {}, "→ va à l'appel suivant, ← au précédent ; Entrée n'ouvre rien sur cette ligne."));
      if (back) parts.push(back);
    } else {
      const s = ss[sel];
      const r = resolve(s, f);
      parts.push(el("h2", {}, "Au curseur, l. " + s.l + " : " + s.n + (s.r ? " (passée comme valeur)" : "")));
      const dl = el("dl", {});
      const add = (t, ...d) => dl.append(el("dt", {}, t), el("dd", {}, ...d));
      if (r.choices) {
        add("Appel virtuel", r.choices.length + " méthodes possibles ; "
          + (r.hint ? "l'objet est au moins un " + r.hint + ", sans plus de certitude" : "la classe de l'objet n'est pas connue")
          + ". Entrée ouvre le choix.");
        const ul = el("ul", {});
        r.choices.slice(0, 12).forEach((a, i) => ul.append(el("li", { class: "alt", onclick: () => enter(i, sel) },
          (i < 9 ? (i + 1) + ". " : "") + F[a].q)));
        if (r.choices.length > 12) ul.append(el("li", {}, "… et " + (r.choices.length - 12) + " autres"));
        add("Méthodes", ul);
      } else {
        add("Fonction", el("b", {}, F[r.fn].q), r.how ? el("div", { class: "absent" }, r.how) : null);
        add("Pourquoi", why(r.fn, false));
        add("Ses pas", String(steps(r.fn).length) + (onPile(r.fn) ? " — déjà sur la pile : récursion" : ""));
      }
      if (s.g) add("Si", guardList(s.g), el("div", { class: "absent" }, "conditions du texte, non évaluées"));
      parts.push(dl);
      if (sel === f.cursor && f.done) parts.push(el("p", { class: "absent" }, "Appel déjà parcouru : "
        + (sel < ss.length - 1 ? "→ passe à l'appel suivant, " : "") + "Entrée y entre de nouveau."));
      if (sel === ss.length - 1) {
        if (back) parts.push(el("p", {}, "C'est le dernier appel de la fonction. ", ...back.childNodes));
        else parts.push(el("p", {}, "C'est le dernier appel de la fonction d'entrée : la simulation finit ici."));
      }
    }
    parts.push(el("h3", {}, "La pile"));
    parts.push(el("p", {}, p.length + " fonction(s) ; parcours : " + (now + 1) + " état(s)"
      + (times.length > now + 1 ? ", " + (times.length - now - 1) + " défait(s)" : "") + "."));
    parts.push(el("h3", {}, "La table"));
    const k = piles.length, place = layout.has(top().id), arranged = k > 1 || place || start !== null;
    parts.push(arranged
      ? el("p", {}, k + (k > 1 ? " piles" : " pile") + (place ? " et une place vide, où s'ouvrira le prochain appel de " + F[top().fn].q : "")
          + ". Une carte se pose sur celle qui l'appelle, ou à la place des appels de celle-ci ; le fil relie chaque pile à la ligne de l'appel. "
          + "R, ou « ranger » dans l'en-tête, refait une seule pile.")
      : el("p", { class: "absent" }, "Une seule pile : chaque carte sur celle qui l'appelle. Glisser la bande d'une carte la sort de la pile, "
          + "avec les cartes posées sur elle, en une pile à part : les appels de la carte d'où elle vient s'ouvriront là."));
    // In the header, which the cards never cover: how many piles, and making one again.
    $("tablebar").hidden = !arranged;
    $("tablecount").textContent = k + (k > 1 ? " piles" : " pile") + (place ? ", une place vide" : "");
    parts.push(el("h3", {}, "La lecture automatique"));
    parts.push(el("p", { class: playing ? "play" : "" }, (playing ? "en cours" : "arrêtée") + " ; elle entre dans les appels jusqu'à la profondeur "
      + depthLimit + " (+ et − la changent), saute les fonctions sans pas et les récursions, et s'arrête devant un appel virtuel à choisir."));
    sheet.replaceChildren(...parts);
  }

  // ---- the trail: every state of the walk, over time -----------------------------------------
  function renderTrail() {
    const ns = "http://www.w3.org/2000/svg";
    const T = times.length, W = 1000, H = 13;
    const spans = new Map();
    let depth = 1;
    times.forEach((p, t) => {
      depth = Math.max(depth, p.length);
      p.forEach((f, d) => {
        const sp = spans.get(f.id);
        if (sp) sp.t1 = t;
        else spans.set(f.id, { d, t0: t, t1: t, fn: f.fn, id: f.id });
      });
    });
    const live = new Set(pile().map((f) => f.id));
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${depth * H + 4}`);
    const w = W / T;
    for (const sp of spans.values()) {
      const r = document.createElementNS(ns, "rect");
      const x = sp.t0 * w, width = (sp.t1 - sp.t0 + 1) * w;
      r.setAttribute("x", x); r.setAttribute("y", sp.d * H);
      r.setAttribute("width", width); r.setAttribute("height", H - 1);
      r.setAttribute("fill", sp.t0 > now ? "#ececf0" : live.has(sp.id) ? "#f2c94c" : F[sp.fn].p ? "#c9ccd6" : "#e8b4ae");
      const title = document.createElementNS(ns, "title");
      title.textContent = F[sp.fn].q;
      r.append(title);
      svg.append(r);
      if (width > 46) {
        const tx = document.createElementNS(ns, "text");
        tx.setAttribute("x", x + 3); tx.setAttribute("y", sp.d * H + 9.5);
        tx.textContent = F[sp.fn].n.slice(0, Math.floor(width / 5.5));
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
    $("trail").replaceChildren(el("div", { class: "title" },
      "Le parcours : le temps de gauche à droite, la pile de haut en bas ; en jaune la pile actuelle, en rose les pourquoi manquants, en gris clair ce qui a été défait. Un clic y ramène."), svg);
  }

  // ---- the chooser of a virtual call ------------------------------------------------------------
  let choosing = null, chosen = 0, choosingAt;     // the methods, the one selected, the call (its step)
  function openChooser(s, r, k) {
    choosing = r.choices;
    chosen = 0;
    choosingAt = k;
    const box = $("chooser");
    const ol = el("ol", {}, ...r.choices.map((a, i) => el("li", { class: i === 0 ? "selected" : "",
      onclick: () => { closeChooser(); enter(i, k); } },
      el("b", {}, F[a].q), why(a, false))));
    box.replaceChildren(el("h2", {}, "Appel virtuel : " + s.n),
      el("p", { class: "note" }, (r.hint ? "L'objet est au moins un " + r.hint + ". " : "")
        + "Le texte ne dit pas quelle méthode s'exécute : choisir (1–9, ↑ ↓ et Entrée ; Échap annule)."), ol);
    box.hidden = false;
  }
  function closeChooser() { choosing = null; $("chooser").hidden = true; }

  // ---- keys and gamepad ---------------------------------------------------------------------------
  $("bubbles").addEventListener("click", (e) => { e.currentTarget.blur(); toggleBubbles(); });
  $("tidy").addEventListener("click", (e) => { e.currentTarget.blur(); tidy(); });
  // One command, from the keyboard or the gamepad. While a virtual call waits for
  // its method, up and down go through the methods, open takes one, close gives
  // up, back and forward in time give up too; the rest waits.
  function command(name) {
    if (choosing) {
      const items = [...$("chooser").querySelectorAll("li")];
      if (name === "close") closeChooser();
      else if (name === "up" || name === "down") {
        chosen = (chosen + (name === "down" ? 1 : items.length - 1)) % items.length;
        items.forEach((li, i) => li.classList.toggle("selected", i === chosen));
        items[chosen].scrollIntoView({ block: "nearest" });
      } else if (name === "open") { const i = chosen, k = choosingAt; closeChooser(); enter(i, k); }
      else if (name === "undo" || name === "redo") { closeChooser(); stop(); (name === "undo" ? back : forward)(); }
      return;
    }
    if (name !== "play") stop();
    const moves = {
      up: () => moveLine(-1), down: () => moveLine(1), left: () => item(-1), right: () => item(1),
      open: openSelected, close: out, undo: back, redo: forward, play: toggle,
      deeper: () => { depthLimit++; render(); }, shallower: () => { depthLimit = Math.max(1, depthLimit - 1); render(); },
      bubbles: toggleBubbles, tidy,
    };
    moves[name]();
  }
  const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "open", Escape: "close",
                 " ": "play", "+": "deeper", "=": "deeper", "-": "shallower", b: "bubbles", B: "bubbles", r: "tidy", R: "tidy" };
  document.addEventListener("keydown", (e) => {
    // Cmd+Z, Ctrl+Z: back in time; with Shift, forward. By the letter, whatever the keyboard.
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      command(e.shiftKey ? "redo" : "undo");
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (choosing && /^[1-9]$/.test(e.key)) {
      e.preventDefault();
      if (Number(e.key) <= choosing.length) { const i = Number(e.key) - 1, k = choosingAt; closeChooser(); enter(i, k); }
      return;
    }
    const name = KEYS[e.key];
    if (name) { e.preventDefault(); command(name); }
    else if (choosing) e.preventDefault();
  });

  // The gamepad (standard mapping): the cross as the arrows, A opens, B closes,
  // X and Y back and forward in time, Start plays, the bumpers set the depth.
  const PAD = { 12: "up", 13: "down", 14: "left", 15: "right", 0: "open", 1: "close", 2: "undo", 3: "redo",
                9: "play", 4: "shallower", 5: "deeper" };
  const pad = { running: false, prev: {} };
  function poll() {
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
    if (gp) {
      for (const [i, name] of Object.entries(PAD)) {
        const pressed = !!(gp.buttons[i] && gp.buttons[i].pressed);
        if (pressed && !pad.prev[i]) command(name);
        pad.prev[i] = pressed;
      }
    }
    requestAnimationFrame(poll);
  }
  window.addEventListener("gamepadconnected", () => { if (!pad.running) { pad.running = true; requestAnimationFrame(poll); } });

  // For tests and for the console.
  window.maquette = {
    next, out, back, forward, enter, play, stop,
    tick,
    line: moveLine, item, open: openSelected,
    // The line the reader is on, and the call on it.
    reading: () => {
      const f = top(), i = readingIndex(f), k = selectedStep(f);
      return { line: F[f.fn].l + i, index: i, step: k, name: k === null ? null : steps(f.fn)[k].n,
               marked: (() => { const c = cards.get(f.id), x = c && c.el.querySelector(".ln.cur"); return x ? Number(x.dataset.i) : null; })(),
               here: (() => { const c = cards.get(f.id), a = c && c.el.querySelector("a.call.here"); return a ? Number(a.dataset.k) : null; })() };
    },
    state: () => pile().map((f) => ({ fn: F[f.fn].q, cursor: f.cursor, done: f.done, dyn: f.dyn === null ? null : C[f.dyn].q, sure: f.sure })),
    signature: () => signature(pile()),
    cursorStep: () => { const f = top(), s = steps(f.fn)[f.cursor]; return s ? s.n : null; },
    stepTo: (name) => { const f = top(), i = steps(f.fn).findIndex((s) => s.n === name); if (i >= 0) commit([...pile().slice(0, -1), at(f, i)]); return i; },
    choosing: () => (choosing ? choosing.map((a) => F[a].q) : null),
    choose: (i) => { const k = choosingAt; closeChooser(); return enter(i, k); },
    time: () => ({ now, length: times.length }),
    tidy,
    // The piles: the functions of each, where it lies, its mark of hidden cards.
    piles: () => piles.map((q) => {
      const p = pile(), d = cards.get(p[deepestShown(q)].id), o = origin(q);
      return { at: q.at === null ? null : F[p[q.from - 1].fn].q, from: q.from, fns: p.slice(q.from, q.to + 1).map((f) => F[f.fn].q),
               left: o.left, top: o.top, mark: d ? d.el.querySelector(".hidden-below").textContent : null };
    }),
    // The empty place of the card at work, if any.
    place: () => (placeEl && !placeEl.hidden ? { of: F[top().fn].q, left: parseFloat(placeEl.style.left), top: parseFloat(placeEl.style.top) } : null),
    // Where every card of the pile of calls lies, as drawn.
    geometry: () => pile().map((f) => {
      const c = cards.get(f.id);
      return c ? { pile: Number(c.el.dataset.pile), left: parseFloat(c.el.style.left), top: parseFloat(c.el.style.top),
                   z: Number(c.el.style.zIndex), shown: !c.el.classList.contains("buried") } : null;
    }),
    threads: () => (threadsEl ? threadsEl.querySelectorAll("path").length : 0),
    // One card for each function at work, and no other card.
    live: () => {
      const p = pile(), els = [...document.querySelectorAll("#pile .card:not(.leaving)")];
      return { frames: p.length, cards: els.length, each: p.every((f) => cards.has(f.id) && els.includes(cards.get(f.id).el)) };
    },
    bubbles: (on) => { if (on !== undefined && !!on !== bubbles) toggleBubbles(); return bubbles; },
    note: () => {
      const b = document.querySelector("#pile .card.top .bubble");
      return b && !b.hidden ? b.textContent : null;
    },
    // The comments of the function on top: how many lines carry some, how many
    // lines it has, whether the line at the cursor has a bubble to show.
    noteInfo: () => {
      const f = top(), sp = split(f.fn), s = steps(f.fn)[f.cursor];
      const i = s ? s.l - F[f.fn].l : -1;
      return { notes: sp.notes.size, lines: F[f.fn].x.length, cursorNote: i >= 0 && noteFor(sp, i) !== null };
    },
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

  // The layout kept across a reload of the page: the places of the calls, by the
  // rank of their card in the pile of calls.
  if (saved && saved.table && Array.isArray(saved.table.places)) {
    const p = pile(), same = Array.isArray(saved.pile) && saved.pile.length === p.length
      && p.every((f, i) => f.fn === saved.pile[i][0]);
    if (same) {
      for (const [i, left, topAt, w, h] of saved.table.places) {
        if (p[i]) layout.set(p[i].id, { left, top: topAt, w, h, z: ++zTop });
      }
      start = saved.table.start || null;
    }
  }
  render();
  }
})();

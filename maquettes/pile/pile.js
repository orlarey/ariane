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
// The pile is the walk; a card can also be copied onto the table beside it, by
// dragging its top band away from the pile (P for the card on top): the copy
// stays where it is put, as a reference, and closing it changes nothing.
//
// The comments are shown apart from the code by default: the code alone, each
// comment in a bubble beside the line it goes with (B shows them in place again).
//
// Moves: right = next step (after the last one, out of the function); down =
// into the call at the cursor; up = out of the function, back to the caller on
// the line of the call, as it was left, the call marked as walked (right then
// goes past it); left = back in time, one move (shift+right replays it). Space plays the walk
// by itself, entering calls down to a depth limit. Every state is kept, so any
// move is undone exactly, and the trail is a time line one can click.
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
      copies: pinned.map((c) => { const b = tableBox(c.el), f = c.frame;
        return [f.fn, f.cursor, f.dyn, f.sure, f.how, f.done, b.left, b.top, b.width, b.height]; }) }));
  }
  let now = 0;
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
    render();
    return true;
  }
  function forward() {
    if (now + 1 >= times.length) { nudge(); return false; }
    now++;
    render();
    return true;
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

  function enter(choice) {
    const p = pile(), f = top(), ss = steps(f.fn);
    const s = ss[f.cursor];
    if (!s) { nudge(); return false; }
    let r = resolve(s, f);
    if (r.choices) {
      if (choice === undefined) { openChooser(s, r); return false; }
      const a = r.choices[choice];
      if (a === undefined) return false;
      r = { fn: a, dyn: F[a].k === undefined ? null : F[a].k, sure: true,
            how: "méthode choisie par le lecteur, parmi " + r.choices.length };
    }
    const caller = f.done ? at(f, f.cursor) : f;      // into it again: no longer walked
    return commit([...p.slice(0, -1), caller, frame(r.fn, { dyn: r.dyn, sure: r.sure, via: s, how: r.how })]);
  }

  function goToStep(i) {           // a name clicked in the lines: to that call, and into it
    const p = pile(), f = top();
    if (f.cursor !== i) commit([...p.slice(0, -1), at(f, i)]);
    enter();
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
      if (r.choices) { stop(); openChooser(s, r); return; }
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

  // The pile, as printed pages laid on one another: every card keeps all of its
  // lines and its scrolling; the card of a callee is laid over its caller's,
  // shifted a little right and down, so that the top band of every card below
  // stays in sight. Only the last VISIBLE cards are shown: the deeper ones are
  // kept, hidden, under the deepest card shown, whose paper edges and band say
  // how many there are. A card below comes up whole while the pointer rests on
  // its top band, and a click on it returns there; the cross of the top card
  // closes it, as up does. The cards are kept from one move to the next: a card
  // below is not redrawn, so it is found again as it was left. A new card on top
  // is brought in from the right (BRING ms) and a card closed taken away there.
  const DX = 16, DY = 34;          // the shift of a card on the one below
  const VISIBLE = 5;               // the cards shown, the top one included
  const EDGE = 4, EDGES = 3;       // the paper edges of the hidden cards: step and most drawn
  const MARGIN = EDGE * EDGES;     // room kept up and left for those edges
  const BRING = 650, TAKE = 380;   // ms to bring a card in from the right, to take one away
  const cards = new Map();         // frame id -> { frame, el }
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function renderPile() {
    const p = pile(), n = p.length;
    const box = $("pile");
    const ids = new Set(p.map((f) => f.id));
    for (const [id, c] of cards) {
      if (ids.has(id)) continue;
      cards.delete(id);
      takeAway(c.el);
    }
    const first = Math.max(0, n - VISIBLE);          // the deepest card shown
    const shown = n - first;
    box.style.height = "calc(var(--card-h) + " + (MARGIN + (shown - 1) * DY) + "px)";
    box.style.setProperty("--shift", MARGIN + (shown - 1) * DX + "px");
    let arrived = null;
    p.forEach((f, i) => {
      let c = cards.get(f.id);
      const isNew = !c;
      if (isNew) {
        c = { frame: null, el: el("div", { class: "card" }) };
        let timer = null;
        c.el.addEventListener("click", (e) => {
          if (dragged) { e.preventDefault(); e.stopPropagation(); return; }
          if (!c.el.classList.contains("under")) return;
          e.preventDefault();
          e.stopPropagation();
          clearTimeout(timer);
          const at = pile().findIndex((x) => x.id === f.id);
          if (at >= 0) { stop(); popTo(at); }
        }, true);
        // Peek: the pointer resting on the top band of a card below brings it up whole.
        c.el.addEventListener("mouseover", (e) => {
          if (!c.el.classList.contains("under") || !e.target.closest(".title") || timer) return;
          timer = setTimeout(() => {
            if (c.el.classList.contains("under")) c.el.classList.add("peek");
          }, 250);
        });
        c.el.addEventListener("mouseout", (e) => {
          const to = e.relatedTarget;
          if (to && to.closest && to.closest(".title") && c.el.contains(to)) return;
          clearTimeout(timer);
          timer = null;
          c.el.classList.remove("peek");
        });
        cards.set(f.id, c);
        box.append(c.el);
      }
      if (c.frame !== f) { fill(c.el, f); c.frame = f; }
      const j = Math.max(0, i - first);
      c.el.style.left = MARGIN + j * DX + "px";
      c.el.style.top = MARGIN + j * DY + "px";
      c.el.style.zIndex = String(10 + i);
      c.el.classList.toggle("buried", i < first);
      c.el.classList.toggle("under", i < n - 1);
      if (i === n - 1) c.el.classList.remove("peek");
      c.el.classList.toggle("top", i === n - 1);
      c.el.classList.toggle("root", i === 0);
      c.el.title = i < n - 1 ? "revenir ici : sortir jusqu'à " + F[f.fn].q : "";
      // The deepest card shown carries the hidden ones: their edges, their number, their names.
      const hidden = i === first ? first : 0;
      c.el.classList.toggle("on-hidden", hidden > 0);
      c.el.style.setProperty("--edges", edges(Math.min(hidden, EDGES)));
      const mark = c.el.querySelector(".hidden-below");
      mark.textContent = hidden ? "+ " + hidden + (hidden > 1 ? " cartes dessous" : " carte dessous") : "";
      mark.title = hidden ? "Dessous, de la plus profonde : " + p.slice(0, first).map((g) => F[g.fn].q).join(" › ") : "";
      const close = c.el.querySelector(".close");
      close.title = i > 0 ? "Fermer : revenir à " + F[p[i - 1].fn].q + ", sur la ligne de l'appel (↑)" : "";
      if (isNew && i === n - 1 && n > 1) arrived = c.el;
    });
    if (arrived) arrive(arrived);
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

  // A card closed is taken away to the right, lifted first, then gone.
  function takeAway(card) {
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
  function fill(card, f, copy) {
    const fn = f.fn, rec = F[fn], ss = steps(fn);
    const s = ss[f.cursor];
    const pre = card.querySelector("pre");
    const scroll = pre ? pre.scrollTop : null;
    card.replaceChildren();
    const where = s ? "l. " + s.l + " · " + s.n : "aucun appel";
    card.append(el("div", { class: "title" }, el("span", { class: "name" }, rec.q),
      copy ? el("span", { class: "pin", title: "copie épinglée : elle reste telle qu'à sa copie et ne suit pas le parcours" }, "copie") : null,
      el("span", { class: "where" }, where),
      f.done ? el("span", { class: "walked", title: "appel déjà parcouru : ↓ y entre de nouveau" }, "✓ parcouru") : null,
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
    card.append(lines.pre);
    requestAnimationFrame(() => {
      if (scroll !== null) lines.pre.scrollTop = scroll;
      if (lines.cur) {                     // the pre holds its lines (position: relative)
        const target = Math.max(0, lines.cur.offsetTop + lines.cur.offsetHeight / 2 - lines.pre.clientHeight / 2);
        lines.pre.scrollTo({ top: target, behavior: scroll === null ? "auto" : "smooth" });
      }
      if (bubbles) showNote(lines.pre, f.fn, lines.cur);
    });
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
    const cur = ss[f.cursor];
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
    let curLine = null, blank = false;
    sp.lines.forEach((ln, i) => {
      if (bubbles && !ln.code) {
        if (ln.comment || blank) return;        // a comment line goes to a bubble; one blank line for many
        blank = true;
      } else blank = false;
      const no = rec.l + i;
      const isCur = !!cur && no === cur.l;
      const inPhase = ph.find((q) => no >= q.from && no <= (q.to || q.from));
      const noted = bubbles && sp.notes.has(i);
      const line = el("span", { class: "ln" + (isCur ? " cur" : "") + (inPhase ? " phase" : "") + (noted ? " noted" : ""),
        title: inPhase ? "phase -time « " + inPhase.label + " »" : "" }, el("span", { class: "no" }, String(no)));
      if (bubbles) line.append(el("span", { class: "mk" }, noted ? "❝" : ""));
      line.dataset.i = String(i);
      const tx = el("span", { class: "tx" });
      code(tx, bubbles ? ln.text.slice(0, ln.end) : ln.text, ln.kind, links.get(i) || [], f);
      line.append(tx);
      pre.append(line);
      if (isCur) curLine = line;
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
    return { pre, cur: curLine };
  }

  // The bubble of a line, at the right of the card, level with the line and tied
  // to its end by a dotted leader; under the line when the line reaches it. None
  // when the line has no comment.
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

  // ---- the table: copies of cards, pinned where one puts them ----------------------------
  // The pile is the walk. A card can also be copied onto the table: drag its top
  // band away from the pile (the card on top or one below), or press P for the
  // card on top. The copy stays where it is put, as the card was when copied: a
  // reference, to read beside the pile. It is moved by its band, resized by its
  // corner, brought to the front by a touch, and closed by its cross; none of
  // this changes the walk, and the calls in it are not links.
  const pinned = [];               // { frame, el }
  let zTop = 1;
  function pinCopy(f, box) {
    const c = el("div", { class: "card pinned" });
    c.style.left = Math.round(box.left) + "px";
    c.style.top = Math.round(box.top) + "px";
    c.style.width = Math.round(box.width) + "px";
    c.style.height = Math.round(box.height) + "px";
    c.style.zIndex = String(++zTop);
    c.addEventListener("pointerdown", () => { c.style.zIndex = String(++zTop); });
    c.addEventListener("click", (e) => {
      if (e.target.closest(".close")) { e.preventDefault(); e.stopPropagation(); unpin(c); return; }
      if (e.target.closest("a.call")) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    $("table").append(c);
    const p = { frame: f, el: c };
    pinned.push(p);
    fill(c, f, true);
    renderSheet();
    return p;
  }
  function unpin(c) {
    const k = pinned.findIndex((p) => p.el === c);
    if (k >= 0) pinned.splice(k, 1);
    c.remove();
    renderSheet();
  }
  function unpinAll() { for (const p of pinned.slice()) unpin(p.el); }
  // P: a copy of the card on top, laid at the right of the table, the next ones a
  // little lower each time.
  function pinTop() {
    const t = $("table").getBoundingClientRect(), box = $("pile").getBoundingClientRect();
    const w = Math.max(480, t.width * 0.5), k = pinned.length % 6;
    const h = cards.get(top().id).el.offsetHeight;
    pinCopy(top(), { left: Math.max(0, t.width - w - 16 - 24 * k), top: box.top - t.top + 24 * k, width: w, height: h });
  }
  const tableBox = (c) => ({ left: parseFloat(c.style.left), top: parseFloat(c.style.top),
                             width: c.offsetWidth, height: c.offsetHeight });

  // Dragging a band: out of the pile, it makes a copy that follows the pointer;
  // on a copy, it moves the copy. Below 6 px it is a click, as before.
  let drag = null, dragged = false;
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const band = e.target.closest(".card .title");
    if (!band || e.target.closest(".close")) return;
    const card = band.closest(".card");
    if (card.classList.contains("leaving") || card.classList.contains("buried")) return;
    drag = { card, x: e.clientX, y: e.clientY, copy: card.classList.contains("pinned") ? card : null, started: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.started = true;
      stop();
      const t = $("table").getBoundingClientRect(), r = drag.card.getBoundingClientRect();
      if (!drag.copy) {
        const entry = [...cards.values()].find((c) => c.el === drag.card);
        if (!entry) { drag = null; return; }
        const w = Math.min(r.width, Math.max(480, t.width * 0.5));
        const gx = Math.min(drag.x - r.left, w - 40);
        drag.copy = pinCopy(entry.frame, { left: drag.x - gx - t.left, top: r.top - t.top, width: w, height: r.height }).el;
        drag.grab = { x: gx, y: drag.y - r.top };
        drag.card.classList.remove("peek");
      } else drag.grab = { x: drag.x - r.left, y: drag.y - r.top };
      drag.copy.classList.add("dragging");
    }
    const t = $("table").getBoundingClientRect();     // the copy stays whole on the table
    const x = Math.min(Math.max(0, e.clientX - t.left - drag.grab.x), Math.max(0, t.width - drag.copy.offsetWidth));
    drag.copy.style.left = Math.round(x) + "px";
    drag.copy.style.top = Math.round(Math.max(0, e.clientY - t.top - drag.grab.y)) + "px";
  });
  document.addEventListener("pointerup", () => {
    if (!drag) return;
    if (drag.started) {
      drag.copy.classList.remove("dragging");
      dragged = true;                                // the click that follows is not one
      setTimeout(() => { dragged = false; }, 0);
    }
    drag = null;
  });

  function toggleBubbles() {
    bubbles = !bubbles;
    for (const c of cards.values()) c.frame = null;     // every card drawn again, the other way
    for (const p of pinned) fill(p.el, p.frame, true);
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
      const cls = "call" + (k === f.cursor ? " here" : "") + (k < f.cursor || (k === f.cursor && f.done) ? " done" : "");
      line.append(el("a", { class: cls, href: "#", title: "aller à ce pas et y entrer",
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
    const back = caller ? el("p", {}, "→ ou ↑ ramène dans ", el("b", {}, F[caller.fn].q),
      ", sur la ligne de l'appel (l. " + steps(caller.fn)[caller.cursor].l + ").") : null;
    if (!ss.length) {
      parts.push(el("h2", {}, "Aucun appel dans " + F[f.fn].q));
      parts.push(el("p", {}, "Son corps n'appelle aucune fonction de la tranche."));
      if (back) parts.push(back);
    } else {
      const s = ss[f.cursor];
      const r = resolve(s, f);
      parts.push(el("h2", {}, "Au curseur : " + s.n + (s.r ? " (passée comme valeur)" : "")));
      const dl = el("dl", {});
      const add = (t, ...d) => dl.append(el("dt", {}, t), el("dd", {}, ...d));
      if (r.choices) {
        add("Appel virtuel", r.choices.length + " méthodes possibles ; "
          + (r.hint ? "l'objet est au moins un " + r.hint + ", sans plus de certitude" : "la classe de l'objet n'est pas connue")
          + ". ↓ ouvre le choix.");
        const ul = el("ul", {});
        r.choices.slice(0, 12).forEach((a, i) => ul.append(el("li", { class: "alt", onclick: () => enter(i) },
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
      if (f.done) parts.push(el("p", { class: "absent" }, "Appel déjà parcouru : "
        + (f.cursor < ss.length - 1 ? "→ passe au pas suivant, " : "") + "↓ y entre de nouveau."));
      if (f.cursor === ss.length - 1) {
        if (back) parts.push(el("p", {}, "C'est le dernier pas. ", ...back.childNodes));
        else parts.push(el("p", {}, "C'est le dernier pas de la fonction d'entrée : la simulation finit ici."));
      }
    }
    parts.push(el("h3", {}, "La pile"));
    parts.push(el("p", {}, p.length + " fonction(s) ; parcours : " + (now + 1) + " état(s)"
      + (times.length > now + 1 ? ", " + (times.length - now - 1) + " défait(s)" : "") + "."));
    parts.push(el("h3", {}, "La table"));
    parts.push(pinned.length
      ? el("p", {}, pinned.length + " copie(s) épinglée(s) ; l'en-tête les retire toutes.")
      : el("p", { class: "absent" }, "Aucune copie : glisser la bande d'une carte hors de la pile en pose une, P aussi pour la carte du dessus."));
    // In the header, which the table never covers: the copies, and taking them all away.
    $("tablebar").hidden = !pinned.length;
    $("tablecount").textContent = pinned.length + (pinned.length > 1 ? " copies sur la table" : " copie sur la table");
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
        render();
    });
    $("trail").replaceChildren(el("div", { class: "title" },
      "Le parcours : le temps de gauche à droite, la pile de haut en bas ; en jaune la pile actuelle, en rose les pourquoi manquants, en gris clair ce qui a été défait. Un clic y ramène."), svg);
  }

  // ---- the chooser of a virtual call ------------------------------------------------------------
  let choosing = null, chosen = 0;
  function openChooser(s, r) {
    choosing = r.choices;
    chosen = 0;
    const box = $("chooser");
    const ol = el("ol", {}, ...r.choices.map((a, i) => el("li", { class: i === 0 ? "selected" : "",
      onclick: () => { closeChooser(); enter(i); } },
      el("b", {}, F[a].q), why(a, false))));
    box.replaceChildren(el("h2", {}, "Appel virtuel : " + s.n),
      el("p", { class: "note" }, (r.hint ? "L'objet est au moins un " + r.hint + ". " : "")
        + "Le texte ne dit pas quelle méthode s'exécute : choisir (1–9, ↑ ↓ et Entrée ; Échap annule)."), ol);
    box.hidden = false;
  }
  function closeChooser() { choosing = null; $("chooser").hidden = true; }

  // ---- keys and gamepad ---------------------------------------------------------------------------
  $("bubbles").addEventListener("click", (e) => { e.currentTarget.blur(); toggleBubbles(); });
  $("unpin").addEventListener("click", (e) => { e.currentTarget.blur(); unpinAll(); });
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (choosing) {
      e.preventDefault();
      const items = [...$("chooser").querySelectorAll("li")];
      if (e.key === "Escape") closeChooser();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        chosen = (chosen + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
        items.forEach((li, i) => li.classList.toggle("selected", i === chosen));
        items[chosen].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") { const i = chosen; closeChooser(); enter(i); }
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= choosing.length) { const i = Number(e.key) - 1; closeChooser(); enter(i); }
      return;
    }
    const keys = {
      ArrowRight: () => (e.shiftKey ? forward() : next()),
      ArrowLeft: back,
      ArrowDown: () => enter(),
      ArrowUp: out,
      " ": toggle,
      "+": () => { depthLimit++; render(); },
      "=": () => { depthLimit++; render(); },
      "-": () => { depthLimit = Math.max(1, depthLimit - 1); render(); },
      b: toggleBubbles,
      B: toggleBubbles,
      p: pinTop,
      P: pinTop,
    };
    if (keys[e.key]) {
      e.preventDefault();
      if (e.key !== " ") stop();
      keys[e.key]();
    }
  });

  const pad = { running: false, prev: {} };
  function poll() {
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
    if (gp) {
      const edge = (i, fn) => {
        const pressed = !!(gp.buttons[i] && gp.buttons[i].pressed);
        if (pressed && !pad.prev[i]) fn();
        pad.prev[i] = pressed;
      };
      edge(15, next); edge(14, back); edge(13, () => enter()); edge(12, out);
      edge(0, toggle); edge(3, forward);
      edge(5, () => { depthLimit++; render(); }); edge(4, () => { depthLimit = Math.max(1, depthLimit - 1); render(); });
    }
    requestAnimationFrame(poll);
  }
  window.addEventListener("gamepadconnected", () => { if (!pad.running) { pad.running = true; requestAnimationFrame(poll); } });

  // For tests and for the console.
  window.maquette = {
    next, out, back, forward, enter, play, stop,
    tick,
    state: () => pile().map((f) => ({ fn: F[f.fn].q, cursor: f.cursor, done: f.done, dyn: f.dyn === null ? null : C[f.dyn].q, sure: f.sure })),
    signature: () => signature(pile()),
    cursorStep: () => { const f = top(), s = steps(f.fn)[f.cursor]; return s ? s.n : null; },
    stepTo: (name) => { const f = top(), i = steps(f.fn).findIndex((s) => s.n === name); if (i >= 0) commit([...pile().slice(0, -1), at(f, i)]); return i; },
    choosing: () => (choosing ? choosing.map((a) => F[a].q) : null),
    choose: (i) => { closeChooser(); return enter(i); },
    time: () => ({ now, length: times.length }),
    pinTop,
    unpinAll,
    copies: () => pinned.map((c) => Object.assign({ fn: F[c.frame.fn].q, cursor: c.frame.cursor }, tableBox(c.el))),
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

  render();
  // The copies kept across a reload of the page.
  if (saved && Array.isArray(saved.copies)) {
    for (const [fn, cursor, dyn, sure, how, done, left, topAt, width, height] of saved.copies) {
      if (F[fn] && cursor <= lastStep(fn)) {
        pinCopy(frame(fn, { cursor, dyn, sure, how, done }), { left, top: topAt, width, height });
      }
    }
  }
  }
})();

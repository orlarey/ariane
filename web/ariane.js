// Ariane: move through the unfolding of a compiler as in a game.
//
// The unfolding is an ordered tree: each step has the steps it performs, in the
// order it performs them. The landscape draws it in layers: one layer per depth,
// steps left to right in execution order, sub-steps in the layer below.
//
// Four reversible moves, on the arrow keys or a gamepad:
//   right, left : next / previous step of the same rank (the steps of the same
//                 depth, in pre-order), crossing from one parent to the next;
//   down        : into the current step, to the sub-step last visited from it,
//                 else to its first sub-step;
//   up          : to the step that contains it.
// Every other move is a jump. Moves and jumps go into the browser history, so the
// browser's back and forward buttons undo and redo any of them exactly.
//
// Step 1 reads the phase model that extract/timetree.py builds from `faust -time`.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);

  // ---- the model --------------------------------------------------------------
  let model = null;
  let root = null;
  const byId = new Map();
  let rows = [];          // rows[d]: the steps of depth d, left to right (pre-order)
  let preorder = [];      // all steps, in pre-order
  let markers = [];       // steps worth a look, in pre-order

  // ---- the state of the navigation ---------------------------------------------
  let current = null;
  const memory = new Map(); // step -> the sub-step where we last were
  let proportional = false; // box widths: equal, or proportional to time

  function index(m) {
    model = m;
    root = m.root;
    byId.clear();
    rows = [];
    preorder = [];
    (function walk(n, parent, depth) {
      n.parent = parent;
      n.depth = depth;
      byId.set(n.id, n);
      preorder.push(n);
      (rows[depth] = rows[depth] || []).push(n);
      n.rank = rows[depth].length - 1;
      n.order = preorder.length - 1;
      for (const c of n.children) walk(c, n, depth + 1);
    })(root, null, 0);
    markers = preorder.filter(isMarked);
  }

  // A marker, at step 1: a phase whose time is for a large part outside any
  // marked sub-phase. It points at code that has no name yet.
  function isMarked(n) {
    return n.children.length > 0 && n.self >= 0.10 * n.time && n.time >= 0.01 * root.time;
  }

  // ---- the four moves -------------------------------------------------------------
  const moves = {
    right: (x) => rows[x.depth][x.rank + 1] || null,
    left: (x) => (x.rank > 0 ? rows[x.depth][x.rank - 1] : null),
    up: (x) => x.parent,
    down: (x) => memory.get(x) || x.children[0] || null,
  };

  function go(dir) {
    const y = moves[dir](current);
    if (!y) {
      if (dir === "down") showBottom();
      else nudge();
      return false;
    }
    setCurrent(y, { push: true, dir });
    return true;
  }

  function setCurrent(node, { push = true, dir = null } = {}) {
    if (!node) return;
    current = node;
    if (node.parent) memory.set(node.parent, node);
    const url = "#p=" + encodeURIComponent(node.id);
    if (push) history.pushState({ id: node.id }, "", url);
    else history.replaceState({ id: node.id }, "", url);
    try { localStorage.setItem(storageKey(), node.id); } catch (e) { /* private mode */ }
    render(dir);
  }

  function storageKey() {
    const s = model.source || {};
    return "ariane:" + (s.input || "") + ":" + (s.tag || "");
  }

  function positionFromHash() {
    const m = /^#p=(.*)$/.exec(location.hash);
    return m ? decodeURIComponent(m[1]) : null;
  }

  window.addEventListener("popstate", () => {
    const n = byId.get(positionFromHash());
    if (n) setCurrent(n, { push: false });
  });

  function nextMarker(sign) {
    if (!markers.length) return nudge();
    const after = markers.filter((m) => (sign > 0 ? m.order > current.order : m.order < current.order));
    const target = after.length ? (sign > 0 ? after[0] : after[after.length - 1])
                                : (sign > 0 ? markers[0] : markers[markers.length - 1]);
    setCurrent(target, { push: true });
  }

  // ---- drawing ------------------------------------------------------------------------
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") e.className = v;
      else if (k === "onclick") e.addEventListener("click", v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  const pct = (x) => (100 * x).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " %";
  const secs = (s) => (s < 1 ? (s * 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " ms"
                             : s.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " s");
  const share = (n) => (n.parent && n.parent.time > 0 ? n.time / n.parent.time : 1);
  const jump = (n) => () => setCurrent(n, { push: true });

  function render(dir) {
    const s = model.source || {};
    $("source").textContent = [s.describe, s.compilations ? s.compilations + " compilations" : null]
      .filter(Boolean).join(" · ");

    // the thread of ancestors
    const anc = $("ancestors");
    anc.replaceChildren();
    const chain = [];
    for (let a = current.parent; a; a = a.parent) chain.unshift(a);
    for (const a of chain) {
      anc.append(el("div", { class: "band", title: a.id, onclick: jump(a) },
        a.name, el("span", { class: "share" }, pct(a.time / root.time) + " du total")));
    }

    // the rank: the siblings of the current step, and the cousins at the edges
    const siblings = current.parent ? current.parent.children : [current];
    const row = $("rank-row");
    row.replaceChildren();
    const first = siblings[0], last = siblings[siblings.length - 1];
    const prevCousin = first.rank > 0 ? rows[first.depth][first.rank - 1] : null;
    const nextCousin = rows[last.depth][last.rank + 1] || null;
    if (prevCousin) row.append(el("div", { class: "edge", title: "dans " + prevCousin.parent.name,
      onclick: jump(prevCousin) }, "◀ " + prevCousin.name));
    for (const n of siblings) row.append(box(n, n === current));
    if (nextCousin) row.append(el("div", { class: "edge", title: "dans " + nextCousin.parent.name,
      onclick: jump(nextCousin) }, nextCousin.name + " ▶"));

    // the layer below: the sub-steps of the current step
    const below = $("children-row");
    below.replaceChildren();
    if (current.children.length) for (const n of current.children) below.append(box(n, false));
    else below.append(el("div", { class: "bottom" },
      "Le fond du déroulé à cette étape. Les fonctions et leurs lignes viendront avec l'étape 2."));

    renderSheet();
    renderMap();
    animate(dir);
  }

  function box(n, isCurrent) {
    const b = el("div", { class: "box" + (isCurrent ? " current" : "") + (isMarked(n) ? " marked" : ""),
      title: n.id, onclick: jump(n) },
      el("div", { class: "name" }, n.name),
      el("div", { class: "share" }, pct(share(n)) + (n.children.length ? " · " + n.children.length + " ↓" : "")));
    b.style.flexGrow = proportional ? String(Math.max(share(n), 0.002) * 100) : "1";
    return b;
  }

  function animate(dir) {
    const land = $("landscape");
    land.classList.remove("move-right", "move-left", "move-up", "move-down");
    if (!dir) return;
    void land.offsetWidth; // restart the animation
    land.classList.add("move-" + dir);
  }

  function nudge() {
    const land = $("landscape");
    land.animate([{ transform: "translateX(0)" }, { transform: "translateX(4px)" },
                  { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 160 });
  }

  // ---- the sheet ------------------------------------------------------------------------
  let showingLines = false;

  function renderSheet(extra) {
    const n = current;
    const sheet = $("sheet");
    const path = [];
    for (let a = n.parent; a; a = a.parent) path.unshift(a.name);
    const dl = el("dl", {});
    const add = (term, ...dd) => dl.append(el("dt", {}, term), el("dd", {}, ...dd));

    add("Pourquoi", el("span", { class: "absent" },
      "pas encore extrait : les commentaires du code viendront avec l'étape 2."));
    if (n.children.length) {
      const ol = el("ol", {});
      for (const c of n.children) ol.append(el("li", { onclick: jump(c) }, c.name + " — " + pct(share(c))));
      add("Comment", "la suite de ses pas :", ol);
    } else {
      add("Comment", el("span", { class: "absent" }, "pas de sous-phase marquée ; les lignes viendront avec l'étape 2."));
    }
    add("Temps", secs(n.time) + ", soit " + pct(n.time / root.time) + " du total"
      + (n.parent ? " et " + pct(share(n)) + " de « " + n.parent.name + " »" : ""));
    if (n.children.length) add("Sans marqueur", secs(n.self) + ", soit " + pct(n.time > 0 ? n.self / n.time : 0)
      + " de ce pas" + (isMarked(n) ? " : marqueur" : ""));
    add("Atteint par", n.programs + " compilation(s) sur " + root.programs);

    sheet.replaceChildren(...[
      el("h2", {}, n.name),
      el("div", { class: "path" }, path.length ? path.join(" › ") : "la racine"),
      dl,
      extra,
      el("p", { class: "note" }, "Les temps somment les compilations du corpus (la plus rapide de leurs mesures)."),
    ].filter(Boolean));
  }

  function showBottom() {
    renderSheet(el("p", { class: "absent" },
      "Le fond du déroulé : à l'étape 2, descendre ici ouvrira les lignes de la fonction."));
    nudge();
  }

  function showLines() {
    renderSheet(el("p", { class: "absent" },
      "Les lignes du code viendront avec l'étape 2 (l'extraction par libclang)."));
  }

  // ---- the map: the whole unfolding, small, widths proportional to time ------------------
  function renderMap() {
    const W = 1000, H = 12, depth = rows.length;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${depth * H}`);
    const onPath = new Set();
    for (let a = current; a; a = a.parent) onPath.add(a);
    (function lay(n, x0, x1) {
      if (x1 - x0 >= 0.6) {
        const r = document.createElementNS(ns, "rect");
        r.setAttribute("x", x0); r.setAttribute("y", n.depth * H);
        r.setAttribute("width", x1 - x0); r.setAttribute("height", H - 1);
        r.setAttribute("fill", n === current ? "#e0b000" : onPath.has(n) ? "#f2d98a"
          : isMarked(n) ? "#e8b4ae" : (n.depth % 2 ? "#c7c7cc" : "#d8d8dd"));
        const t = document.createElementNS(ns, "title");
        t.textContent = n.name + " — " + pct(n.time / root.time);
        r.append(t);
        r.addEventListener("click", jump(n));
        svg.append(r);
      }
      let x = x0;
      for (const c of n.children) {
        const w = n.time > 0 ? (x1 - x0) * c.time / n.time : 0;
        lay(c, x, x + w);
        x += w;
      }
    })(root, 0, W);
    $("map").replaceChildren(
      el("div", { class: "map-title" },
        "La carte : largeur proportionnelle au temps ; le vide sous un pas est son temps sans marqueur."),
      svg);
  }

  // ---- search -----------------------------------------------------------------------------
  let results = [], selected = 0;

  function openSearch() {
    $("search").hidden = false;
    const input = $("search-input");
    input.value = "";
    fillResults("");
    input.focus();
  }
  function closeSearch() { $("search").hidden = true; }
  function fillResults(q) {
    const needle = q.trim().toLowerCase();
    results = needle ? preorder.filter((n) => n.name.toLowerCase().includes(needle)).slice(0, 50) : [];
    selected = 0;
    const ol = $("search-results");
    ol.replaceChildren(...results.map((n, i) => {
      const path = [];
      for (let a = n.parent; a; a = a.parent) path.unshift(a.name);
      return el("li", { class: i === selected ? "selected" : "", onclick: () => { closeSearch(); setCurrent(n); } },
        n.name, el("span", { class: "share" }, "  — " + path.slice(1).join(" › ")));
    }));
  }
  $("search-input").addEventListener("input", (e) => fillResults(e.target.value));
  $("search-input").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
    else if (e.key === "Enter") { e.preventDefault(); const n = results[selected]; closeSearch(); if (n) setCurrent(n); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      selected = (selected + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length;
      [...$("search-results").children].forEach((li, i) => li.classList.toggle("selected", i === selected));
    }
  });

  // ---- keyboard ----------------------------------------------------------------------------
  const arrows = { ArrowRight: "right", ArrowLeft: "left", ArrowUp: "up", ArrowDown: "down" };
  document.addEventListener("keydown", (e) => {
    if (!model || !$("search").hidden) return;      // the search owns the keys while open
    if (e.altKey || e.metaKey || e.ctrlKey) return; // leave the browser's own shortcuts alone
    if (arrows[e.key]) { e.preventDefault(); go(arrows[e.key]); }
    else if (e.key === "Enter") { e.preventDefault(); showLines(); }
    else if (e.key === "n") nextMarker(1);
    else if (e.key === "N") nextMarker(-1);
    else if (e.key === "/") { e.preventDefault(); openSearch(); }
    else if (e.key === "t" || e.key === "T") { proportional = !proportional; render(); }
  });

  // ---- gamepad (W3C Gamepad API, standard mapping) -------------------------------------------
  const pad = { running: false, prev: {}, axisDir: null, axisTime: 0 };
  function pollPads(t) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find(Boolean);
    if (gp && model) {
      const edge = (i, fn) => {
        const p = !!(gp.buttons[i] && gp.buttons[i].pressed);
        if (p && !pad.prev[i]) fn();
        pad.prev[i] = p;
      };
      edge(12, () => go("up")); edge(13, () => go("down"));
      edge(14, () => go("left")); edge(15, () => go("right"));
      edge(0, showLines);                      // A
      edge(1, () => history.back());           // B
      edge(3, () => history.forward());        // Y
      edge(5, () => nextMarker(1));            // right shoulder
      edge(4, () => nextMarker(-1));           // left shoulder
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const dir = Math.abs(ax) > 0.6 ? (ax > 0 ? "right" : "left")
                : Math.abs(ay) > 0.6 ? (ay > 0 ? "down" : "up") : null;
      if (dir && (dir !== pad.axisDir || t - pad.axisTime > 300)) { go(dir); pad.axisTime = t; }
      pad.axisDir = dir;
    }
    requestAnimationFrame(pollPads);
  }
  window.addEventListener("gamepadconnected", () => {
    if (!pad.running) { pad.running = true; requestAnimationFrame(pollPads); }
  });

  // ---- loading -------------------------------------------------------------------------------
  function start(m) {
    if (!m || m.format !== "ariane-model/0") { showLoader("Ce fichier n'est pas un modèle Ariane (format ariane-model/0)."); return; }
    $("loader").hidden = true;
    index(m);
    let first = byId.get(positionFromHash());
    if (!first) { try { first = byId.get(localStorage.getItem(storageKey())); } catch (e) { /* none */ } }
    setCurrent(first || root, { push: false });
  }

  function showLoader(message) {
    const loader = $("loader");
    loader.hidden = false;
    if (message) loader.querySelector("p").textContent = message;
  }
  function readFile(file) {
    const r = new FileReader();
    r.onload = () => { try { start(JSON.parse(r.result)); } catch (e) { showLoader("Lecture impossible : " + e.message); } };
    r.readAsText(file);
  }
  $("loader-file").addEventListener("change", (e) => e.target.files[0] && readFile(e.target.files[0]));
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

  // For tests and for the console.
  window.ariane = {
    go,
    current: () => current && current.id,
    jump: (id) => setCurrent(byId.get(id)),
    rows: () => rows.map((r) => r.map((n) => n.id)),
  };

  /* global ARIANE_EMBEDDED_MODEL */
  if (typeof ARIANE_EMBEDDED_MODEL !== "undefined" && ARIANE_EMBEDDED_MODEL) start(ARIANE_EMBEDDED_MODEL);
  else {
    const url = new URLSearchParams(location.search).get("model");
    if (url) fetch(url).then((r) => r.json()).then(start).catch((e) => showLoader("Chargement impossible : " + e.message));
    else showLoader();
  }
})();

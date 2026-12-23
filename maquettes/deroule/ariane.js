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
// The page reads two models. The phase model (ariane-model/0, extract/timetree.py)
// is the tree of the -time markers, written out. The code model (ariane-model/1,
// or /2 which adds the data, or /3 which closes it under the names; this page
// reads them as /1; extract/codemodel.py) holds the functions reachable from the entry point; the
// tree of the text is too wide to be written out (every call unfolds the body of
// its callee), so the page builds it on demand. Both are offered to the rest of
// the page as the same lazy tree: a root, and children(n), computed once and kept.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);

  let model = null;
  let tree = null;          // the lazy tree over the model (timeTree or codeTree)

  // ---- the state of the navigation ---------------------------------------------
  let current = null;
  const memory = new Map(); // step -> the sub-step where we last were
  let proportional = false; // phase model: box widths equal, or proportional to time
  let showingLines = true;  // code model: the lines of the current step
  let lost = null;          // the id asked for, when it is not in the model

  const BUDGET = 20000;     // the most nodes a move may unfold before it gives up

  // ---- the phase model --------------------------------------------------------------
  function timeTree(m) {
    const root = m.root;
    const byId = new Map();
    const preorder = [];
    (function walk(n, parent, depth, index) {
      n.parent = parent;
      n.depth = depth;
      n.index = index;
      byId.set(n.id, n);
      preorder.push(n);
      n.children.forEach((c, i) => walk(c, n, depth + 1, i));
    })(root, null, 0, 0);
    return {
      kind: "time",
      root,
      children: (n) => n.children,
      resolve(id) {
        for (let p = id; p; p = p.slice(0, Math.max(p.lastIndexOf("/"), 0))) {
          if (byId.has(p)) return { node: byId.get(p), exact: p === id };
        }
        return { node: root, exact: id === "/" };
      },
      // A marker: a phase whose time is for a large part outside any marked
      // sub-phase. It points at code that has no name yet.
      isMarked: (n) => n.children.length > 0 && n.self >= 0.10 * n.time && n.time >= 0.01 * root.time,
      search(q) {
        return preorder.filter((n) => n.name.toLowerCase().includes(q)).slice(0, 50)
          .map((n) => ({ label: n.name, sub: names(n).slice(1).join(" › "), node: () => n }));
      },
    };
  }

  // ---- the code model ----------------------------------------------------------------
  // A node of the unfolding of the text is one of:
  //   fn      : a function at work: the entry, a call, a function passed as a value,
  //             or one of the methods a virtual call may run;
  //   virtual : a call to a virtual method; its sub-steps are the methods it may run;
  //   phase   : the steps between startTiming("x") and endTiming("x") of a body.
  // A call to a function already on the path from the root is a recursion: it is
  // shown, not unfolded again, so that the tree is finite.
  function codeTree(m) {
    const F = m.functions;
    const enc = (s) => s.replace(/%/g, "%25").replace(/\//g, "%2F");
    const root = { kind: "fn", fn: m.source.entry, step: null, name: F[m.source.entry].n,
                   id: "/", key: "", parent: null, depth: 0, index: 0, rec: null };

    // The sub-steps of a body: its calls to kept functions, grouped by the -time
    // phases that the body opens and closes.
    function items(fi) {
      const top = [];
      const stack = [{ label: null, list: top }];
      for (const s of F[fi].s) {
        if (s.m !== undefined) {
          const ph = { kind: "phase", label: s.m, list: [], line: s.l, end: null };
          stack[stack.length - 1].list.push(ph);
          stack.push(ph);
        }
        if (s.t !== undefined) {
          stack[stack.length - 1].list.push({ kind: Array.isArray(s.t) ? "virtual" : "fn", step: s });
        }
        if (s.me !== undefined) {
          for (let i = stack.length - 1; i > 0; i--) {
            if (stack[i].label === s.me) { stack[i].end = s.l; stack.length = i; break; }
          }
        }
      }
      return top;
    }

    function home(n) {          // the function whose body holds the node
      for (let a = n.parent; a; a = a.parent) if (a.kind === "fn") return a.fn;
      return null;
    }
    function onPath(n, fn) {    // the node of `fn` on the path from the root to n, if any
      for (let a = n; a; a = a.parent) if (a.kind === "fn" && a.fn === fn) return a;
      return null;
    }

    function make(spec, parent) {
      let n;
      if (spec.kind === "phase") {
        n = { kind: "phase", base: "@" + spec.label, name: "⏱ " + spec.label, phase: spec, step: null, rec: null };
      } else if (spec.kind === "virtual") {
        n = { kind: "virtual", base: spec.step.n + "*", name: spec.step.n, step: spec.step, alts: spec.step.t, rec: null };
      } else {
        const fn = spec.alt ? spec.fn : spec.step.t;
        n = { kind: "fn", fn, step: spec.step, alt: !!spec.alt,
              base: spec.alt ? F[fn].q : F[fn].n, name: spec.alt ? F[fn].q : F[fn].n };
        n.rec = onPath(parent, fn);
      }
      n.parent = parent;
      n.depth = parent.depth + 1;
      return n;
    }

    function children(n) {
      if (n.kids) return n.kids;
      let specs = [];
      if (n.kind === "fn") specs = n.rec ? [] : items(n.fn);
      else if (n.kind === "phase") specs = n.phase.list;
      else if (n.kind === "virtual") specs = n.alts.map((t) => ({ kind: "fn", fn: t, alt: true, step: n.step }));
      const kids = specs.map((s) => make(s, n));
      const seen = new Map();
      kids.forEach((c, i) => {
        const k = (seen.get(c.base) || 0) + 1;
        seen.set(c.base, k);
        c.key = k > 1 ? c.base + "#" + k : c.base;
        c.id = (n.id === "/" ? "/" : n.id + "/") + enc(c.key);
        c.index = i;
      });
      n.kids = kids;
      return kids;
    }

    function resolve(id) {
      let n = root;
      if (!id || id === "/") return { node: root, exact: true };
      for (const k of id.slice(1).split("/")) {
        const c = children(n).find((x) => enc(x.key) === k);
        if (!c) return { node: n, exact: false };
        n = c;
      }
      return { node: n, exact: true };
    }

    // The shortest chains of calls from the entry, for the search: a function is
    // reached where a breadth-first walk of the calls meets it first.
    let prev = null;
    function shortest() {
      prev = new Array(F.length);
      prev[m.source.entry] = null;
      const queue = [m.source.entry];
      for (let q = 0; q < queue.length; q++) {
        const u = queue[q];
        for (const s of F[u].s) {
          if (s.t === undefined) continue;
          for (const t of [].concat(s.t)) {
            if (prev[t] === undefined) { prev[t] = { u, s }; queue.push(t); }
          }
        }
      }
    }
    function nodeOf(fi) {
      if (!prev) shortest();
      const chain = [];
      for (let x = fi; prev[x]; x = prev[x].u) chain.unshift({ s: prev[x].s, t: x });
      let n = root;
      for (const { s, t } of chain) {
        const queue = [...children(n)];
        let next = null;
        while (queue.length && !next) {
          const c = queue.shift();
          if (c.kind === "fn" && c.step === s && c.fn === t) next = c;
          else if (c.kind === "phase" || (c.kind === "virtual" && c.step === s)) queue.push(...children(c));
        }
        if (!next) break;
        n = next;
      }
      return n;
    }

    return {
      kind: "code",
      root,
      F,
      children,
      resolve,
      home,
      isMarked: (n) => n.kind === "fn" && !F[n.fn].p,
      search(q) {
        const byName = [], byWord = [];
        F.forEach((f, i) => {
          if (i >= (m.source.functions || F.length)) return;      // ariane-model/3: the slice only
          if (f.q.toLowerCase().includes(q)) byName.push(i);
          else if (f.c && f.c.toLowerCase().includes(q)) byWord.push(i);
        });
        const score = (i) => (F[i].n.toLowerCase() === q ? 0 : F[i].n.toLowerCase().startsWith(q) ? 1 : 2);
        byName.sort((a, b) => score(a) - score(b) || F[a].q.length - F[b].q.length);
        return byName.concat(byWord).slice(0, 50).map((i) => ({
          label: F[i].q,
          sub: m.files[F[i].f] + ":" + F[i].l + (F[i].p ? "" : " · pourquoi manquant"),
          node: () => nodeOf(i),
        }));
      },
    };
  }

  // ---- moving in the lazy tree ---------------------------------------------------------
  // The rank of a step: the steps of its depth, in pre-order. The next one is the
  // next sibling, else the first sub-step of the next step of the depth above that
  // has sub-steps; the previous one is symmetric. Right then left comes back.
  function rankNext(x, budget) {
    if (!x.parent) return null;
    const s = tree.children(x.parent);
    if (x.index + 1 < s.length) return s[x.index + 1];
    for (let p = x.parent; ;) {
      p = rankNext(p, budget);
      if (!p || --budget.left < 0) return null;
      const k = tree.children(p);
      if (k.length) return k[0];
    }
  }
  function rankPrev(x, budget) {
    if (!x.parent) return null;
    if (x.index > 0) return tree.children(x.parent)[x.index - 1];
    for (let p = x.parent; ;) {
      p = rankPrev(p, budget);
      if (!p || --budget.left < 0) return null;
      const k = tree.children(p);
      if (k.length) return k[k.length - 1];
    }
  }
  const budget = () => ({ left: BUDGET });

  const moves = {
    right: (x) => rankNext(x, budget()),
    left: (x) => rankPrev(x, budget()),
    up: (x) => x.parent,
    down: (x) => memory.get(x) || tree.children(x)[0] || null,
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
    try { localStorage.setItem(storageKey("position"), node.id); } catch (e) { /* private mode */ }
    render(dir);
    lost = null;
  }

  function storageKey(what) {
    const s = model.source || {};
    return "ariane:" + what + ":" + tree.kind + ":" + (s.input || "") + ":" + (s.tag || "") + ":" + (s.describe || "");
  }

  function positionFromHash() {
    const m = /^#p=(.*)$/.exec(location.hash);
    return m ? decodeURIComponent(m[1]) : null;
  }

  window.addEventListener("popstate", () => {
    const id = positionFromHash();
    if (id && tree) setCurrent(tree.resolve(id).node, { push: false });
  });

  // Pre-order, to find the next marker; bounded, the tree of the text being wide.
  function preNext(n) {
    const k = tree.children(n);
    if (k.length) return k[0];
    for (let a = n; a.parent; a = a.parent) {
      const s = tree.children(a.parent);
      if (a.index + 1 < s.length) return s[a.index + 1];
    }
    return null;
  }
  function prePrev(n) {
    if (!n.parent) return null;
    if (n.index === 0) return n.parent;
    let x = tree.children(n.parent)[n.index - 1];
    for (let k = tree.children(x); k.length; k = tree.children(x)) x = k[k.length - 1];
    return x;
  }
  function nextMarker(sign) {
    let x = current;
    for (let i = 0; i < BUDGET; i++) {
      x = sign > 0 ? preNext(x) : prePrev(x);
      if (!x) break;
      if (tree.isMarked(x)) { setCurrent(x, { push: true }); return; }
    }
    nudge();
  }

  // ---- drawing ------------------------------------------------------------------------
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
  const pct = (x) => (100 * x).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " %";
  const secs = (s) => (s < 1 ? (s * 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " ms"
                             : s.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " s");
  const share = (n) => (n.parent && n.parent.time > 0 ? n.time / n.parent.time : 1);
  const jump = (n) => (e) => { if (e) e.preventDefault(); setCurrent(n, { push: true }); };
  function names(n) {
    const out = [];
    for (let a = n; a; a = a.parent) out.unshift(a.name);
    return out;
  }

  function render(dir) {
    const s = model.source || {};
    $("source").textContent = [s.describe, s.compilations ? s.compilations + " compilations" : null,
      s.functions ? s.functions + " fonctions atteintes depuis l'entrée, dont " + s.with_pourquoi + " avec un pourquoi" : null]
      .filter(Boolean).join(" · ");
    document.body.classList.toggle("code", tree.kind === "code");

    // the thread of ancestors; a long one is shortened in the middle
    const anc = $("ancestors");
    anc.replaceChildren();
    const chain = [];
    for (let a = current.parent; a; a = a.parent) chain.unshift(a);
    const shown = chain.length > 10 ? [...chain.slice(0, 2), null, ...chain.slice(-7)] : chain;
    for (const a of shown) {
      if (!a) {
        anc.append(el("div", { class: "band elided" }, "… " + (chain.length - 9) + " niveaux"));
        continue;
      }
      anc.append(el("div", { class: "band", title: a.id, onclick: jump(a) }, a.name,
        tree.kind === "time" ? el("span", { class: "share" }, pct(a.time / tree.root.time) + " du total") : null));
    }

    // the rank: the siblings of the current step, and the cousins at the edges
    const siblings = current.parent ? tree.children(current.parent) : [current];
    const row = $("rank-row");
    row.replaceChildren();
    const prevCousin = rankPrev(siblings[0], budget());
    const nextCousin = rankNext(siblings[siblings.length - 1], budget());
    if (prevCousin) row.append(el("div", { class: "edge", title: "dans " + prevCousin.parent.name,
      onclick: jump(prevCousin) }, "◀ " + prevCousin.name));
    let currentBox = null;
    for (const n of siblings) {
      const b = box(n, n === current);
      if (n === current) currentBox = b;
      row.append(b);
    }
    if (nextCousin) row.append(el("div", { class: "edge", title: "dans " + nextCousin.parent.name,
      onclick: jump(nextCousin) }, nextCousin.name + " ▶"));
    if (currentBox && currentBox.scrollIntoView) currentBox.scrollIntoView({ block: "nearest", inline: "center" });

    // the layer below: the sub-steps of the current step
    const below = $("children-row");
    below.replaceChildren();
    const kids = tree.children(current);
    if (kids.length) for (const n of kids) below.append(box(n, false));
    else below.append(el("div", { class: "bottom" }, bottomText(current)));

    renderSheet();
    renderLines();
    renderMap();
    animate(dir);
  }

  function bottomText(n) {
    if (tree.kind === "time") return "Le fond du déroulé des phases. Le modèle du code le prolonge jusqu'aux lignes.";
    if (n.rec) return "Récursion : cette fonction est déjà sur le chemin ; elle n'est pas déroulée une seconde fois.";
    if (n.kind === "phase") return "Cette phase n'appelle aucune fonction du déroulé : ses lignes sont dans la fonction qui la contient.";
    return "Le fond du déroulé : cette fonction n'appelle aucune fonction du déroulé. Le comment, ce sont ses lignes.";
  }

  function box(n, isCurrent) {
    let cls = "box" + (isCurrent ? " current" : "") + (tree.isMarked(n) ? " marked" : "");
    const parts = [el("div", { class: "name" }, n.name)];
    if (tree.kind === "time") {
      parts.push(el("div", { class: "share" }, pct(share(n)) + (n.children.length ? " · " + n.children.length + " ↓" : "")));
    } else {
      const F = tree.F;
      const k = tree.children(n).length;
      let info = "";
      if (n.kind === "phase") { cls += " phase"; info = "phase -time · " + k + " ↓"; }
      else if (n.kind === "virtual") { cls += " virtual"; info = "virtuel · " + k + " méthodes"; }
      else if (n.rec) { cls += " rec"; info = "↺ récursion"; }
      else {
        const q = F[n.fn].q;
        const cl = q.endsWith("::" + F[n.fn].n) ? q.slice(0, -F[n.fn].n.length - 2) : "";
        info = [cl && !n.alt ? cl : null, n.step && n.step.r ? "↗ par pointeur" : null, k ? k + " ↓" : null]
          .filter(Boolean).join(" · ");
      }
      parts.push(el("div", { class: "info" }, info));
      if (n.step && n.step.g && !n.alt) {
        const g = model.guards[n.step.g[n.step.g.length - 1]];
        parts.push(el("div", { class: "guard", title: g }, guardShort(g)));
      }
      if (marks()[n.id]) cls += " asked";
    }
    const b = el("div", { class: cls, title: n.id, onclick: jump(n) }, ...parts);
    if (tree.kind === "time") b.style.flexGrow = proportional ? String(Math.max(share(n), 0.002) * 100) : "1";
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
    $("landscape").animate([{ transform: "translateX(0)" }, { transform: "translateX(4px)" },
      { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 160 });
  }

  // ---- the sheet ------------------------------------------------------------------------
  function renderSheet() {
    const n = current;
    const dl = el("dl", {});
    const add = (term, ...dd) => dl.append(el("dt", {}, term), el("dd", {}, ...dd));
    const head = [el("h2", {}, tree.kind === "code" && n.kind === "fn" ? tree.F[n.fn].q : n.name),
      el("div", { class: "path" }, n.parent ? names(n.parent).join(" › ") : "la racine")];
    if (lost) head.push(el("p", { class: "notice" }, "Le pas demandé n'existe pas dans ce modèle : voici son plus proche ancêtre."));
    if (tree.kind === "time") timeSheet(n, add);
    else codeSheet(n, add);
    $("sheet").replaceChildren(...[...head, dl,
      tree.kind === "time" ? el("p", { class: "note" }, "Les temps somment les compilations du corpus (la plus rapide de leurs mesures).") : null,
    ].filter(Boolean));
  }

  function timeSheet(n, add) {
    const root = tree.root;
    add("Pourquoi", el("span", { class: "absent" },
      "le modèle des phases n'a pas les commentaires : ils sont dans le modèle du code."));
    if (n.children.length) {
      const ol = el("ol", {});
      for (const c of n.children) ol.append(el("li", { onclick: jump(c) }, c.name + " — " + pct(share(c))));
      add("Comment", "la suite de ses pas :", ol);
    } else {
      add("Comment", el("span", { class: "absent" }, "pas de sous-phase marquée."));
    }
    add("Temps", secs(n.time) + ", soit " + pct(n.time / root.time) + " du total"
      + (n.parent ? " et " + pct(share(n)) + " de « " + n.parent.name + " »" : ""));
    if (n.children.length) add("Sans marqueur", secs(n.self) + ", soit " + pct(n.time > 0 ? n.self / n.time : 0)
      + " de ce pas" + (tree.isMarked(n) ? " : marqueur" : ""));
    add("Atteint par", n.programs + " compilation(s) sur " + root.programs);
  }

  function firstSentence(text) {
    const t = text.replace(/@brief\s+/g, "").replace(/\s+/g, " ").trim();
    const m = /^(.+?[.!?])(\s|$)/.exec(t);
    const s = m ? m[1] : t;
    return s.length > 170 ? s.slice(0, 167) + "…" : s;
  }

  function where(fi, line) {
    const F = tree.F, file = model.files[F[fi].f];
    const l = line || F[fi].l;
    const text = file + ":" + l;
    return model.source.link ? el("a", { href: model.source.link + file + "#L" + l, target: "_blank" }, text)
                             : el("code", {}, text);
  }

  // The innermost guard of a step, in a few words, for its box.
  function guardShort(t) {
    if (/^if\b/.test(t)) return "si " + t.replace(/^if\s*/, "");
    if (/^else de /.test(t)) return "sinon de " + t.replace(/^else de (if\s*)?/, "");
    return /^dans /.test(t) ? t : "dans " + t;
  }

  function guardList(g) {
    // An `else if` chain repeats every earlier condition: keep its first and last.
    const texts = g.map((i) => model.guards[i]);
    const out = [];
    for (let i = 0; i < texts.length; i++) {
      let j = i;
      while (j + 1 < texts.length && texts[i].startsWith("else de ") && texts[j + 1].startsWith("else de ")) j++;
      if (j - i >= 2) {
        out.push(texts[i], "… " + (j - i - 1) + " autres « else if » …", texts[j]);
        i = j;
      } else out.push(texts[i]);
    }
    return el("ul", { class: "guards" }, ...out.map((t) => el("li", {}, t)));
  }

  function codeSheet(n, add) {
    const F = tree.F;
    const kids = tree.children(n);
    const mark = marks()[n.id];
    if (n.kind === "fn") {
      const f = F[n.fn];
      if (f.p) add("Pourquoi", el("p", { class: "pourquoi" }, f.c));
      else add("Pourquoi", el("span", { class: "absent" }, "manquant" + (f.c ? " : le commentaire « " + f.c.trim()
        + " » est trop court pour dire à quoi sert la fonction (moins de trois mots)."
        : " : aucun commentaire ne précède la fonction.")));
      if (f.c2) add("Et dans " + model.files[f.c2[1]] + ", l. " + f.c2[2], el("p", { class: "pourquoi" }, f.c2[0]));
      if (mark) add("Demandé", mark.note ? "« " + mark.note + " »" : "marqué « il manque un commentaire » (C retire la marque).");
    } else if (n.kind === "virtual") {
      add("Pourquoi", el("span", { class: "absent" }, "un appel virtuel : le texte ne dit pas laquelle de ces "
        + kids.length + " méthodes s'exécute. L'exécution le dira (étape 3)."));
    } else {
      add("Pourquoi", el("span", { class: "absent" }, "une phase de -time (startTiming(\"" + n.phase.label
        + "\")) : son pourquoi est celui de la fonction qui la contient."));
    }

    if (n.rec) {
      add("Récursion", "déjà sur le chemin, ", el("a", { href: "#", onclick: jump(n.rec) }, "plus haut"),
        " : elle n'est pas déroulée une seconde fois.");
    } else if (kids.length) {
      const ol = el("ol", {});
      for (const c of kids) {
        const why = c.kind === "fn" && F[c.fn].p ? firstSentence(F[c.fn].c) : null;
        ol.append(el("li", { onclick: jump(c) }, el("b", {}, c.name), " — ",
          why || el("span", { class: "absent" }, c.kind === "fn" ? "pourquoi manquant"
            : c.kind === "virtual" ? "appel virtuel" : "phase")));
      }
      add("Comment", "la suite de ses pas, chacun avec son pourquoi :", ol);
    } else {
      add("Comment", el("span", { class: "absent" }, "ses lignes : elle n'appelle aucune fonction du déroulé."));
    }

    if (n.step) {
      const caller = tree.home(n.alt ? n.parent : n);
      const parts = [];
      parts.push(n.alt ? "l'une des méthodes que peut exécuter l'appel virtuel de "
        : n.step.r ? "nommée comme valeur dans " : "appelée dans ");
      parts.push(el("b", {}, F[caller].q), ", ", where(caller, n.step.l));
      if (n.step.r) parts.push(" : passée à une autre fonction (un thread, un pointeur), qui l'appellera plus tard.");
      add("Appel", ...parts);
      if (n.step.g && !n.alt) add("Si", guardList(n.step.g));
    }
    if (n.kind === "fn") add("Où", where(n.fn), el("span", { class: "sub" }, ", " + F[n.fn].x.length + " lignes"));
    if (n.kind === "phase") add("Où", where(tree.home(n), n.phase.line));
  }

  function showBottom() {
    if (tree.kind === "code" && !showingLines) { showingLines = true; renderLines(); }
    nudge();
  }

  function toggleLines() {
    if (tree.kind !== "code") { nudge(); return; }
    showingLines = !showingLines;
    renderLines();
  }

  // ---- the lines --------------------------------------------------------------------------
  // The lines of the current function, its comments greyed. A call to a function of
  // the unfolding is a link: clicking it goes to that sub-step.
  function renderLines() {
    const sec = $("lines");
    if (tree.kind !== "code" || !showingLines) { sec.hidden = true; return; }
    sec.hidden = false;
    const F = tree.F;
    const n = current;
    const fi = n.kind === "fn" ? n.fn : tree.home(n);
    const f = F[fi];
    // The nodes of the steps of this body: the sub-steps, through the phases.
    const byStep = new Map();
    if (n.kind === "fn") {
      const queue = [...tree.children(n)];
      while (queue.length) {
        const c = queue.shift();
        if (c.step && !byStep.has(c.step)) byStep.set(c.step, c);
        if (c.kind === "phase") queue.push(...tree.children(c));
      }
    }
    const next = moves.down(n);
    let range = null, here = null;
    if (n.kind === "phase") range = [n.phase.line, n.phase.end || n.phase.line];
    if (n.kind === "virtual") here = n.step.l;
    const links = new Map(); // line offset -> [[col, len, node]]
    for (const s of f.s) {
      const node = s.a && byStep.get(s);
      if (!node) continue;
      if (!links.has(s.a[0])) links.set(s.a[0], []);
      links.get(s.a[0]).push([s.a[1], s.a[2], node]);
    }
    const pre = el("pre", {});
    const state = { block: false };
    f.x.forEach((text, i) => {
      const no = f.l + i;
      const cls = "ln" + (here === no ? " here" : "") + (range && no >= range[0] && no <= range[1] ? " range" : "");
      const line = el("span", { class: cls }, el("span", { class: "no" }, String(no)));
      appendCode(line, text, links.get(i) || [], state, next);
      pre.append(line);
    });
    sec.replaceChildren(el("div", { class: "lines-title" }, "Les lignes de ", el("b", {}, f.q), " — ",
      where(fi), " · Entrée les masque ; un nom souligné mène au pas"), pre);
    const target = pre.querySelector(memory.has(n) ? ".here, .range, a.next" : ".here, .range");
    if (target) pre.scrollTop = Math.max(0, target.offsetTop - pre.offsetTop - 60);
  }

  // One line: comments greyed (strings skipped), and the calls of the unfolding as links.
  function appendCode(line, text, links, state, next) {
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
    for (const [col, len, node] of links.sort((a, b) => a[0] - b[0])) {
      if (col < pos) continue;
      plain(pos, col);
      line.append(el("a", { class: "call" + (node === next ? " next" : ""), href: "#", title: node.id,
        onclick: jump(node) }, text.slice(col, col + len)));
      pos = col + len;
    }
    plain(pos, text.length);
  }

  // ---- the map ------------------------------------------------------------------------------
  // The phase model: the whole unfolding, small, widths proportional to time.
  // The code model: the path from the root, one strip per depth, the siblings in it.
  function renderMap() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const W = 1000;
    const rect = (x, y, w, h, fill, title, node) => {
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", x); r.setAttribute("y", y);
      r.setAttribute("width", w); r.setAttribute("height", h);
      r.setAttribute("fill", fill);
      const t = document.createElementNS(ns, "title");
      t.textContent = title;
      r.append(t);
      r.addEventListener("click", jump(node));
      svg.append(r);
    };
    if (tree.kind === "time") {
      const root = tree.root, H = 12;
      let depth = 0;
      (function d(n) { depth = Math.max(depth, n.depth + 1); n.children.forEach(d); })(root);
      svg.setAttribute("viewBox", `0 0 ${W} ${depth * H}`);
      const onPath = new Set();
      for (let a = current; a; a = a.parent) onPath.add(a);
      (function lay(n, x0, x1) {
        if (x1 - x0 >= 0.6) {
          rect(x0, n.depth * H, x1 - x0, H - 1, n === current ? "#e0b000" : onPath.has(n) ? "#f2d98a"
            : tree.isMarked(n) ? "#e8b4ae" : (n.depth % 2 ? "#c7c7cc" : "#d8d8dd"),
            n.name + " — " + pct(n.time / root.time), n);
        }
        let x = x0;
        for (const c of n.children) {
          const w = n.time > 0 ? (x1 - x0) * c.time / n.time : 0;
          lay(c, x, x + w);
          x += w;
        }
      })(root, 0, W);
      $("map").replaceChildren(el("div", { class: "map-title" },
        "La carte : largeur proportionnelle au temps ; le vide sous un pas est son temps sans marqueur."), svg);
      return;
    }
    const path = [];
    for (let a = current; a.parent; a = a.parent) path.unshift(a);
    const H = 9;
    svg.setAttribute("viewBox", `0 0 ${W} ${Math.max(path.length, 1) * H}`);
    path.forEach((a, d) => {
      const sibs = tree.children(a.parent);
      const w = W / sibs.length;
      sibs.forEach((s, i) => rect(i * w, d * H, w, H - 1,
        s === current ? "#e0b000" : s === a ? "#f2d98a" : tree.isMarked(s) ? "#e8b4ae" : (d % 2 ? "#c7c7cc" : "#d8d8dd"),
        s.name, s));
    });
    $("map").replaceChildren(el("div", { class: "map-title" },
      "La carte : le chemin depuis l'entrée, un rang par profondeur ; en rose, les pourquoi manquants."), svg);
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
    results = needle.length >= 2 ? tree.search(needle) : [];
    selected = 0;
    $("search-results").replaceChildren(...results.map((r, i) =>
      el("li", { class: i === selected ? "selected" : "", onclick: () => { closeSearch(); setCurrent(r.node()); } },
        r.label, el("span", { class: "share" }, "  — " + r.sub))));
  }
  $("search-input").addEventListener("input", (e) => fillResults(e.target.value));
  $("search-input").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
    else if (e.key === "Enter") { e.preventDefault(); const r = results[selected]; closeSearch(); if (r) setCurrent(r.node()); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      selected = (selected + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length;
      [...$("search-results").children].forEach((li, i) => li.classList.toggle("selected", i === selected));
    }
  });

  // ---- the comments to write ---------------------------------------------------------------
  // C marks the current step: "a comment is missing here", with a note if one wants.
  // The marks are kept by the browser, attached to the ids of the steps. L opens the
  // list, in the order of the unfolding, and exports it as Markdown for a session.
  function marks() {
    try { return JSON.parse(localStorage.getItem(storageKey("marks")) || "{}"); } catch (e) { return {}; }
  }
  function saveMarks(m) {
    try { localStorage.setItem(storageKey("marks"), JSON.stringify(m)); } catch (e) { /* private mode */ }
  }
  function indexPath(n) {
    const out = [];
    for (let a = n; a.parent; a = a.parent) out.unshift(a.index);
    return out;
  }
  function toggleMark() {
    if (tree.kind !== "code" || current.kind !== "fn") { nudge(); return; }
    const m = marks();
    if (m[current.id]) delete m[current.id];
    else {
      const note = window.prompt("Il manque un commentaire à " + current.name
        + ".\nUne note, si l'on veut : ce qui n'est pas compris, la question à laquelle il doit répondre.", "");
      if (note === null) return;
      const f = tree.F[current.fn];
      m[current.id] = { u: f.u, q: f.q, file: model.files[f.f], line: f.l, path: names(current.parent),
        order: indexPath(current), note: note.trim(), present: !!f.p, comment: f.c || "" };
    }
    saveMarks(m);
    render();
  }
  function sortedMarks() {
    const cmp = (a, b) => {
      for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
      return a.length - b.length;
    };
    return Object.entries(marks()).sort((a, b) => cmp(a[1].order, b[1].order));
  }
  function exportText() {
    const s = model.source;
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const lines = ["# À commenter — " + (s.describe || "faust") + ", liste du " + date, ""];
    const all = sortedMarks();
    const seen = new Set();
    let k = 0;
    for (const [id, x] of all) {
      if (seen.has(x.u)) continue;          // one entry per function, at its first place in the unfolding
      seen.add(x.u);
      lines.push("## " + (++k) + ". " + x.q + " — " + (x.present ? "demandé" : "manquant"));
      lines.push("- emplacement : " + x.file + ":" + x.line + ", à " + (s.describe || "la version du modèle"));
      lines.push("- identifiant : " + x.u);
      lines.push("- chemin : " + x.path.join(" › "));
      lines.push("- pas dans Ariane : " + id);
      if (x.comment) {
        lines.push("- commentaire actuel :");
        for (const c of x.comment.split("\n")) lines.push("  > " + c);
      } else lines.push("- commentaire actuel : aucun");
      for (const [, y] of all) if (y.u === x.u && y.note) lines.push("- note : " + y.note);
      lines.push("");
    }
    return lines.join("\n");
  }
  function openList() {
    if (tree.kind !== "code") { nudge(); return; }
    const items = sortedMarks();
    const ol = el("ol", {}, ...items.map(([id, x]) => el("li", {
      onclick: () => { closeList(); setCurrent(tree.resolve(id).node); } },
      el("b", {}, x.q), " — " + (x.present ? "demandé" : "manquant"),
      el("div", { class: "share" }, x.path.join(" › ") + (x.note ? " · « " + x.note + " »" : "")))));
    const download = () => {
      const a = el("a", { href: URL.createObjectURL(new Blob([exportText()], { type: "text/markdown" })),
        download: "a-commenter.md" });
      document.body.append(a);
      a.click();
      a.remove();
    };
    $("list").replaceChildren(el("h2", {}, "À commenter : " + items.length + " pas marqué(s)"),
      items.length ? ol : el("p", { class: "absent" }, "Aucune marque. C marque le pas courant."),
      el("div", { class: "buttons" },
        el("button", { onclick: download }, "Exporter (Markdown)"),
        el("button", { onclick: () => navigator.clipboard && navigator.clipboard.writeText(exportText()) }, "Copier"),
        el("button", { onclick: () => { if (window.confirm("Effacer toutes les marques ?")) { saveMarks({}); closeList(); render(); } } }, "Effacer"),
        el("button", { onclick: closeList }, "Fermer (Échap)")));
    $("list").hidden = false;
  }
  function closeList() { $("list").hidden = true; }

  // ---- keyboard ----------------------------------------------------------------------------
  const arrows = { ArrowRight: "right", ArrowLeft: "left", ArrowUp: "up", ArrowDown: "down" };
  document.addEventListener("keydown", (e) => {
    if (!model || !$("search").hidden) return;      // the search owns the keys while open
    if (e.altKey || e.metaKey || e.ctrlKey) return; // leave the browser's own shortcuts alone
    if (!$("list").hidden) { if (e.key === "Escape") closeList(); return; }
    if (arrows[e.key]) { e.preventDefault(); go(arrows[e.key]); }
    else if (e.key === "Enter") { e.preventDefault(); toggleLines(); }
    else if (e.key === "n") nextMarker(1);
    else if (e.key === "N") nextMarker(-1);
    else if (e.key === "/") { e.preventDefault(); openSearch(); }
    else if (e.key === "c" || e.key === "C") toggleMark();
    else if (e.key === "l" || e.key === "L") openList();
    else if ((e.key === "t" || e.key === "T") && tree.kind === "time") { proportional = !proportional; render(); }
  });

  function keysText() {
    return tree.kind === "time"
      ? "← → avancer, reculer · ↓ descendre · ↑ remonter · N marqueur suivant · / chercher · T largeur · précédent du navigateur : défaire"
      : "← → avancer, reculer · ↓ descendre · ↑ remonter · Entrée les lignes · N pourquoi manquant suivant · / chercher · C il manque un commentaire · L la liste · précédent du navigateur : défaire";
  }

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
      edge(0, toggleLines);                    // A
      edge(1, () => history.back());           // B
      edge(2, toggleMark);                     // X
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
    const code = m && /^ariane-model\/[123]$/.test(m.format);
    if (!m || (m.format !== "ariane-model/0" && !code)) {
      showLoader("Ce fichier n'est pas un modèle Ariane (format ariane-model/0, /1, /2 ou /3).");
      return;
    }
    if (m.src) {        // ariane-model/3: the lines of the files are written once; each body takes its own
      const runs = new Map();
      for (const [fi, first, lines] of m.src) {
        if (!runs.has(fi)) runs.set(fi, []);
        runs.get(fi).push([first, lines]);
      }
      for (const f of m.functions) {
        if (f.x) continue;
        const run = (runs.get(f.f) || []).find(([first, lines]) => f.l >= first && f.e < first + lines.length);
        f.x = run ? run[1].slice(f.l - run[0], f.e - run[0] + 1) : [];
      }
    }
    $("loader").hidden = true;
    model = m;
    tree = code ? codeTree(m) : timeTree(m);
    memory.clear();
    $("keys").textContent = keysText();
    let id = positionFromHash();
    if (!id) { try { id = localStorage.getItem(storageKey("position")); } catch (e) { /* none */ } }
    const r = tree.resolve(id || "/");
    lost = r.exact ? null : id;
    setCurrent(r.node, { push: false });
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
    jump: (id) => setCurrent(tree.resolve(id).node),
    children: (id) => tree.children(tree.resolve(id).node).map((n) => n.id),
    marker: (sign) => nextMarker(sign),
    search: (q) => tree.search(q.toLowerCase()).map((r) => r.label),
    find: (q) => { const r = tree.search(q.toLowerCase())[0]; if (r) setCurrent(r.node()); return current.id; },
    exportText: () => exportText(),
  };

  /* global ARIANE_EMBEDDED_MODEL */
  if (typeof ARIANE_EMBEDDED_MODEL !== "undefined" && ARIANE_EMBEDDED_MODEL) start(ARIANE_EMBEDDED_MODEL);
  else {
    const url = new URLSearchParams(location.search).get("model");
    if (url) fetch(url).then((r) => r.json()).then(start).catch((e) => showLoader("Chargement impossible : " + e.message));
    else showLoader();
  }
})();

// The application around the table: the empty page, where a project is opened; the reading of a project,
// shown as it goes; the address, which says at any time what the page shows; the settings.
//
// One tab shows one project at one commit. Everything that decides what is shown is in the address (see
// address.js); what the browser keeps only saves time, or belongs to the reader (annotations, zoom).
import * as address from "./address.js";
import * as github from "./github.js";
import * as store from "./store.js";
import { LANGUAGES, READ } from "./language.js";
import { FIELDS, about, checked, day, short, written as settingsWritten } from "./settings.js";

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === "onclick") e.addEventListener("click", v); else if (v !== false && v !== null) e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.filter((k) => k !== null && k !== undefined));
  return e;
};
const many = (n, one, more = one + "s") => n + " " + (n > 1 ? more : one);

// ---- what the browser keeps in localStorage -------------------------------------------------------
const local = (key, otherwise) => { try { return JSON.parse(localStorage.getItem("ariane." + key)) ?? otherwise; } catch (e) { return otherwise; } };
const setLocal = (key, value) => { try { if (value === null) localStorage.removeItem("ariane." + key); else localStorage.setItem("ariane." + key, JSON.stringify(value)); return true; } catch (e) { return false; } };
const notes = ArianeNotes.store;      // the annotations of the reader (notes.js)
const recents = () => local("recents", []).filter((r) => r && typeof r.project === "string");
// A table is kept for each project and version; the oldest go when there is no room.
const TABLES = 12;
function keepTable(name, value) {
  const names = [name, ...local("tables", []).filter((n) => n !== name)];
  for (const n of names.splice(TABLES)) setLocal("table:" + n, null);
  setLocal("tables", names);
  while (!setLocal("table:" + name, value) && names.length > 1) { setLocal("table:" + names.pop(), null); setLocal("tables", names); }
}

// ---- the settings of a project ----------------------------------------------------------------------
const asset = (name) => fetch(new URL(name, import.meta.url)).then((r) => { if (!r.ok) throw new Error("Il manque " + name + " à cette page."); return r.json(); });
let projets = null, modeles = null;                // the projects that Ariane comes with settings for, and the models that it comes with (reader/ready.mjs)
const known = () => (projets ||= asset("projets.json").catch(() => []));
const prepared = () => (modeles ||= asset("modeles/index.json").catch(() => []));

// ---- a project, wherever it is ------------------------------------------------------------------------
// source: { project, name, version, date, paths: [[path, hash or null]], file(path): bytes or null, repo, ref, sha }

// Work done on a list, a few at a time.
async function pool(list, n, work) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await work(list[i++]); }));
}

// ---- the page as it is now ------------------------------------------------------------------------------
let turn = 0;                      // one more at each opening: what an older one brings back is ignored
let worker = null, table = null;
const readers = new Map();         // the workers that read for it, by their number
let source = null, settings = null, own = {}, key = null, report = null;
let link = null;                   // the address asked for
let asking = null;                 // the pile of the link not shown yet: { at, stack: what is shown meanwhile }
let model = null, latest = null, finished = false;

// What is hidden gives the keyboard back: the engine of Safari leaves it for a while to a field that is no longer seen.
const show = (id, on) => { if (!on && $(id).contains(document.activeElement)) document.activeElement.blur(); $(id).hidden = !on; };
function say(text, failed = false) { $("reading").textContent = text; $("reading").classList.toggle("failed", failed); }

// The worker of the project, and those that read for it, stopped.
function stop() {
  if (worker) worker.terminate();
  for (const w of readers.values()) w.terminate();
  readers.clear();
  worker = null;
}

// One more worker that reads, asked for by the worker of the project: `port` is the end it will answer by.
function lend(number, port) {
  const w = new Worker(new URL("cxx/worker.js", import.meta.url), { type: "module" }), to = worker;
  readers.set(number, w);
  w.onmessage = () => w.postMessage({ port }, [port]);        // it listens
  w.onerror = (e) => { e.preventDefault(); to.postMessage({ died: number, why: e.message || "ce navigateur ne peut pas lancer le lecteur" }); };
}

// Everything of the project shown is left.
function leave() {
  turn++;
  stop();
  if (table) table.close();
  table = source = settings = key = report = model = latest = asking = null;
  own = {};
  finished = false;
  say("");
  for (const id of ["empty", "waiting", "open", "settings", "share"]) show(id, false);
}

function wait(text, value = null, of = 1) {
  if (table) { say(text); return; }
  show("waiting", true);
  const bar = el("progress", value === null ? {} : { value, max: of });
  $("waiting").replaceChildren(el("p", {}, text), bar);
}

function failed(message) {
  if (table) { say(message, true); return; }
  leave();
  empty(message);
}

// ---- the model on the table --------------------------------------------------------------------------------
const hooks = () => ({ option: (name) => ((report && report.macros) || []).some((m) => m.name === name), settle: (name) => openSettings(name),
  key: source.project, changed, whole: () => finished, say,
  seen: source.modelOnly ? null : { settings: JSON.stringify(settingsWritten(settings)), date: source.date, reader: JSON.stringify(JSON.parse(key).slice(0, 3)) },
  compare: (commit) => (source.repo ? "https://github.com/" + source.repo + "/compare/" + encodeURIComponent(commit) + "..." + short(source.sha) : null),
  at: (commit, name) => (source.repo ? address.write({ repo: source.repo, ref: commit, settings: address.differing(settings, own), at: name ? [name] : [] }) : null) });
const tableName = () => source.project + "@" + source.version;

// A model to show, now or as soon as the reader is not in the middle of something.
function present(m) {
  if (table && table.busy()) {
    if (!latest) { const mine = turn; const again = () => { if (mine !== turn || !latest) return; if (table.busy()) setTimeout(again, 250); else { const l = latest; latest = null; put(l); } }; setTimeout(again, 250); }
    latest = m;
    return;
  }
  latest = null;
  put(m);
}

function put(m) {
  const kept = table ? table.snapshot(true) : null, scroll = kept ? [scrollX, scrollY] : [0, 0];
  let saved = kept ? null : local("table:" + tableName(), null);      // the table kept for this version, if it is the one asked for
  if (saved && (!saved.table || !Array.isArray(saved.stack) || (asking && JSON.stringify(asking.at) !== JSON.stringify(saved.stack)))) saved = null;
  if (table) table.close();
  if (!table && !finished) say($("waiting").textContent);      // how far the reading is goes on in the header
  show("waiting", false);
  model = m;
  table = ArianeTable.open(m, kept || (saved && saved.table), hooks());
  window.scrollTo(...scroll);
  if (saved && (asking || JSON.stringify(table.stack()) !== JSON.stringify(saved.stack))) asking = { at: saved.stack, table: saved.table };
  if (asking) pursue(kept);
  written();
}

// The pile of the link, or the table kept, on the table: as much of it as has been read. The rest comes with
// the next models, as long as the reader has not begun to walk.
function pursue(again) {
  const { at } = asking, same = () => JSON.stringify(table.stack()) === JSON.stringify(at);
  if (again && asking.stack !== undefined && JSON.stringify(table.stack()) !== asking.stack) { asking = null; return; }
  if (again && asking.table) {     // the table kept: whole, or not at all
    table.close();
    table = ArianeTable.open(model, asking.table, hooks());
  }
  if (same()) { asking = null; return; }
  const stopped = asking.table && !finished ? null : table.openStack(at);
  if (!finished) { asking.stack = JSON.stringify(table.stack()); return; }      // what is still to be read may give a better way
  asking = null;
  if (stopped && stopped.absent) say("« " + stopped.absent + " » n'existe pas dans cette version.", true);
  if (stopped && stopped.several) table.find(stopped.several);
}

// The table was drawn: its place is written in the address and kept, once the reader has stopped moving.
let writing = null;
function changed() {
  if (!table) return;
  clearTimeout(writing);
  writing = setTimeout(written, 300);
}
function written() {
  clearTimeout(writing);
  if (!table || !source) return;
  if (asking) { if (asking.stack === undefined || JSON.stringify(table.stack()) === asking.stack) return; asking = null; }
  const at = table.stack();
  if (source.repo) history.replaceState(null, "", place(at));
  keepTable(tableName(), { stack: at, table: table.snapshot(false) });
  if (!source.modelOnly) remember(at);
}
addEventListener("pagehide", written);

// The address of what is shown, with this pile.
const place = (at) => address.write({ repo: source.repo, ref: short(source.sha), settings: address.differing(settings, own), at });

// The project in the list of the recent ones, first.
function remember(at) {
  const r = { project: source.project, name: source.name, version: source.version, date: source.date, seen: Date.now(),
    ...(source.repo ? { repo: source.repo, ref: source.ref, at: place(at), settings: address.differing(settings, own) } : { settings }) };
  setLocal("recents", [r, ...recents().filter((x) => x.project !== r.project)].slice(0, 30));
}

// ---- the reading ---------------------------------------------------------------------------------------------
const modelKey = async () => {
  const [{ version }, published] = await Promise.all([asset("cxx/version.json"), asset("version.json").catch(() => null)]);
  return JSON.stringify([ArianeTable.format, version, published && published.rules, source.project, source.sha || source.version, settingsWritten(settings)]);
};

// The model of the project: kept, ready, or made from its files.
async function start(names = []) {
  const mine = turn, now = () => mine === turn;
  $("project").textContent = source.name + " · " + source.version;
  document.title = source.name + " · " + source.version + " — Ariane";
  show("open", true);
  show("share", true);
  source.licence = null;
  key = await modelKey();
  const kept = await store.get("models", key);
  if (!now()) return;
  if (kept) {
    try {
      const m = await store.unpack(kept.gz);
      if (!now()) return;
      report = kept.report;
      finished = true;
      ended();
      present(m);
      return;
    } catch (e) { /* lost: made again */ }
  }
  const ready = source.repo && (await prepared()).find((r) => r.repo.toLowerCase() === source.repo.toLowerCase() && r.sha === source.sha && r.settings === JSON.stringify(settingsWritten(settings)));
  if (ready && now()) {
    wait("Réception du modèle…");
    try {
      const m = await modelIn(await (await fetch(new URL("modeles/" + ready.file, import.meta.url))).blob());
      if (!now()) return;
      report = m.report || null;
      source.licence = ready.licence;
      finished = true;
      ended();
      present(m);
      return;
    } catch (e) { /* not there: read here */ }
  }
  if (!now()) return;
  if (!source.paths) { wait("Demande de la liste des fichiers à GitHub…"); await source.list(); if (!now()) return; }

  worker = new Worker(new URL("project.js", import.meta.url), { type: "module" });
  worker.onerror = (e) => { e.preventDefault(); if (now()) failed("La lecture s'est arrêtée : " + (e.message || "ce navigateur ne peut pas lancer le lecteur") + "."); };
  worker.onmessage = ({ data: m }) => { if (now()) heard(m).catch((e) => { if (now()) failed(e.message); }); };
  wait("Chargement du lecteur…");
  worker.postMessage({ open: { paths: source.paths, settings, source: about(source), project: source.project, key, names } });
}

let received = 0, wanted = 0, count = null;
async function heard(m) {
  const mine = turn, from = source, to = worker;
  if (m.spawn) lend(m.spawn, m.port);
  else if (m.stop) { readers.get(m.stop)?.terminate(); readers.delete(m.stop); }
  else if (m.failed !== undefined) { stop(); failed(m.failed); }
  else if (m.want) {
    wanted += m.want.length;
    const got = await from.files(m.want, () => { received++; if (mine === turn && (received % 10 === 0 || received === wanted)) wait("Fichiers reçus : " + received + " sur " + wanted, received, wanted); });
    if (mine !== turn) return;
    to.postMessage({ files: got });
  } else if (m.doing) wait(m.doing);
  else if (m.count) {
    count = m.count;
    const n = count.read + count.kept;
    wait("Analyse : " + many(n, "fichier") + " sur " + count.units + (count.kept ? ", dont " + count.kept + " déjà connus" : ""), n, count.units);
  } else if (m.choose) {
    if (m.report) report = m.report;
    choose(m.choose, m.among, m.names);
  } else if (m.model) {
    report = m.report;
    if (m.final) { finished = true; ended(); }
    present(m.model);
  }
}

// The reading is over: what it did not read is said.
function ended() {
  show("settings", true);
  const n = report ? (report.lost || []).length : 0;
  say(n ? many(n, "fichier non lu", "fichiers non lus") : "", !!n);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// The card at the front is read first: told to the worker while it reads.
let told = null;
setInterval(() => {
  if (!table || finished || !worker || !table.front) return;
  const f = table.front(), name = f && f.file + ":" + f.line;
  if (f && name !== told) { told = name; worker.postMessage({ front: f }); }
}, 400);

// ---- a dialog -----------------------------------------------------------------------------------------------------
let dialog = null;
function openDialog(name, ...content) {
  dialog = name;
  $("dialog").replaceChildren(...content.flat().filter(Boolean));
  $("dialog").dataset.name = name;
  show("dialog", true);
}
function closeDialog() { dialog = null; show("dialog", false); $("dialog").replaceChildren(); }
// While a dialog is open, the keys are its own, wherever the focus is.
const dialogKey = (e) => { if (e.key === "Escape" && dialog !== "choose") { e.preventDefault(); closeDialog(); } };
$("dialog").addEventListener("keydown", (e) => { e.stopPropagation(); dialogKey(e); });
document.addEventListener("keydown", (e) => { if (dialog && !e.target.closest("#dialog")) { e.stopImmediatePropagation(); dialogKey(e); } }, true);
document.addEventListener("pointerdown", (e) => { if (dialog === "settings" && !e.target.closest("#dialog, #settings")) closeDialog(); }, true);

// Where to start: the functions named main, or those that no other calls; the pages, or the modules that no other loads.
function choose(why, among, names) {
  show("waiting", false);
  const list = el("ol", { class: "found" }), field = el("input", { type: "text", placeholder: "un nom", "aria-label": "chercher un nom", autocomplete: "off", spellcheck: "false" });
  const take = (x) => { closeDialog(); begin([x.name]); };
  const fill = () => {
    const words = field.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = among.filter((x) => words.every((w) => (x.q + " " + x.file).toLowerCase().includes(w)));
    list.replaceChildren(...hits.slice(0, 200).map((x) => el("li", { onclick: () => take(x), tabindex: "0" }, el("b", {}, x.q),
      el("span", { class: "why" }, [x.file === x.q ? "" : x.file + (x.line ? ", l. " + x.line : ""), x.reach > 1 ? "mène à " + many(x.reach - 1, x.page === undefined ? "fonction" : "texte") : ""].filter(Boolean).join(" · ")))));
    if (hits.length > 200) list.append(el("li", { class: "note" }, "… et " + (hits.length - 200) + " autres : préciser le nom"));
  };
  field.addEventListener("input", fill);
  field.addEventListener("keydown", (e) => { if (e.key === "Enter" && list.firstChild) list.firstChild.click(); });
  list.addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.click(); });
  const says = why === "mains" ? "Ce projet a plusieurs programmes."
    : why === "pages" ? "Ce projet a plusieurs pages, ou des modules qu'aucun autre ne charge. Un texte est une fonction, ou ce qu'un fichier exécute à son chargement."
    : why === "modules" ? "Ce projet n'a pas de page. Voici les modules qu'aucun autre ne charge, d'abord ceux qui mènent au plus grand nombre de textes."
    : why === "absent" && among.some((x) => x.page !== undefined) ? "Il n'y a pas de " + (names || []).map((n) => "« " + n + " »").join(", ") + " dans ce qui a été lu. Voici les pages, et les modules qu'aucun autre ne charge."
    : why === "absent" ? "Il n'y a pas de fonction " + (names || []).map((n) => "« " + n.replace(/^.*#/, "") + " »").join(", ") + " dans ce qui a été lu. Voici celles qu'aucune autre n'appelle."
    : "Ce projet n'a pas de fonction main. Voici celles qu'aucune autre n'appelle, d'abord celles qui mènent au plus grand nombre.";
  openDialog("choose", el("h2", {}, "Par où commencer ?"), el("p", { class: "note" }, says), among.length > 8 ? field : null, among.length ? list : el("p", {}, "Aucune fonction n'a été lue."));
  if (among.length > 8) field.focus();
  fill();
}
async function begin(departs) {
  settings = { ...settings, departs };
  if (table) { table.close(); table = null; }
  key = await modelKey();
  if (!worker) return;
  if (count && !finished) wait("Analyse : " + (count.read + count.kept) + " sur " + count.units, count.read + count.kept, count.units); else wait("Calcul du modèle…");
  worker.postMessage({ departs, key });
}

// The settings: what was read, what was not and why, and what can be changed. `name`: the option to show at once.
function openSettings(name) {
  if (dialog) { closeDialog(); return; }
  const r = report || {}, now = settings, inside = [];
  const lines = (list) => (list || []).join("\n"), area = (name, says, rows) => { const t = el("textarea", { rows: String(rows), spellcheck: "false", "aria-label": name }); t.value = lines(now[name]); inside.push([name, t]); return [el("h3", {}, says), t]; };
  const files = (title, list) => (list && list.length ? el("details", {}, el("summary", {}, title), el("ul", { class: "files" }, ...list.map((t) => el("li", {}, t)))) : null);
  const ts = r.language === "typescript", language = el("select", { "aria-label": "langage lu" }, ...Object.entries(LANGUAGES).filter(([x]) => r.counts && (r.counts[x] || x === r.language)).map(([x, name]) => el("option", { value: x }, name + ", " + many(r.counts[x], "fichier"))));
  if (r.language) language.value = r.language;
  const macros = r.macros || [], ticked = new Set(now.definitions || []), boxes = [];
  const others = [...ticked].filter((d) => !macros.some((m) => m.name === d));
  const free = el("input", { type: "text", "aria-label": "autres définitions", placeholder: "autres : NOM ou NOM=valeur, séparées par des espaces", spellcheck: "false" });
  free.value = others.join(" ");
  const apply = () => {
    const next = { ...now };
    for (const [name, t] of inside) { const list = t.value.split("\n").map((x) => x.trim()).filter(Boolean); if (list.length || (own[name] || []).length) next[name] = list; else delete next[name]; }
    const defs = new Set([...boxes.filter((b) => b.checked).map((b) => b.value), ...free.value.split(/\s+/).filter(Boolean)]);
    next.definitions = [...ticked].filter((d) => defs.has(d)).concat([...defs].filter((d) => !ticked.has(d)));      // those there already keep their order
    if (!next.definitions.length && !(own.definitions || []).length) delete next.definitions;
    // Another language: where to start is another matter.
    if (r.counts && language.value !== r.language) { next.langage = [language.value]; delete next.departs; }
    closeDialog();
    again(next);
  };
  openDialog("settings", el("h2", {}, "Réglages de " + source.name),
    el("p", { class: "note" }, r.units === undefined ? "Ce modèle a été calculé d'avance." : many(r.units, "fichier analysé", "fichiers analysés") + (ts ? "." : ", avec leurs en-têtes.")),
    r.counts ? el("p", { class: "note" }, "Langage lu : ", language) : null,
    source.licence ? el("p", { class: "note" }, "Ce modèle a été préparé d'avance. Il contient le texte du projet, sous ", el("a", { href: "modeles/" + source.licence, target: "_blank", rel: "noopener" }, "sa licence"), ".") : null,
    files(many((r.lost || []).length, "fichier non lu", "fichiers non lus"), (r.lost || []).map((x) => x.file + " : " + x.why)),
    files(many((r.errors || []).length, "fichier lu avec des erreurs", "fichiers lus avec des erreurs"), (r.errors || []).map((x) => x.file + " : " + many(x.errors, "erreur") + (x.first ? ", la première : " + x.first : ""))),
    ts ? files(many((r.missing || []).length, "module absent", "modules absents") + " (bibliothèques, ou fichiers écartés)", r.missing) : files(many((r.missing || []).length, "en-tête introuvable", "en-têtes introuvables") + " (bibliothèques absentes)", r.missing),
    files(many((r.unknown || []).length, "chargement dont l'adresse", "chargements dont l'adresse") + " n'est connue qu'à l'exécution", r.unknown),
    files(many((r.aside || []).length, "fichier écarté", "fichiers écartés") + (now.ecarter ? "" : " (tests, exemples, bibliothèques copiées)"), r.aside),
    r.units === undefined ? null : [
      ts ? null : el("h3", {}, "Options du projet"),
      ts ? null : el("p", { class: "note" }, "Les noms que le code teste sans les définir, les plus testés d'abord. Cocher une option fait relire les fichiers qui en dépendent."),
      macros.length ? el("div", { class: "choices" }, ...macros.map((m) => { const b = el("input", { type: "checkbox", value: m.name }); b.checked = ticked.has(m.name); boxes.push(b); return el("label", {}, b, el("span", {}, m.name)); })) : null, ts ? null : free,
      area("sources", "Dossiers lus (un par ligne ; vide : tout le projet)", 2), area("ecarter", "Fichiers écartés (un motif par ligne ; vide : les tests, les exemples, les bibliothèques copiées)", 2),
      area("departs", ts ? "Points de départ (une page, un module ou une fonction par ligne ; vide : la page, si elle est seule)" : "Points de départ (un nom de fonction par ligne ; vide : main)", 2),
      el("p", { class: "buttons" }, el("button", { type: "button", class: "main", onclick: apply }, "Relire"), el("button", { type: "button", onclick: closeDialog }, "Fermer"))].flat(2));
  const box = name && boxes.find((b) => b.value === name);
  if (box) { box.scrollIntoView({ block: "center" }); box.focus(); box.parentElement.classList.add("asked"); }
}

// The same project, with other settings.
function again(next) {
  const was = source, ours = own, at = table ? table.stack() : [];
  leave();
  source = was; own = ours; settings = next;
  received = wanted = 0; count = null;
  link = { at };
  asking = at.length ? { at } : null;
  if (source.repo) history.replaceState(null, "", place(at));
  start(at).catch((e) => failed(e.message));
}

// ---- a project of GitHub -----------------------------------------------------------------------------------------
const tokens = () => local("tokens", {});

async function openGitHub(l) {
  leave();
  const mine = turn, now = () => mine === turn, token = tokens()[l.repo] || "";
  link = l;
  show("open", true);
  $("project").textContent = l.repo;
  wait("Demande de la version à GitHub…");
  // A commit already seen is known without asking.
  const name = l.repo + "@" + l.ref.toLowerCase();
  let c = /^[0-9a-f]{10}$|^[0-9a-f]{40}$/i.test(l.ref) ? await store.get("versions", l.repo + "@" + short(l.ref.toLowerCase())) : null;
  if (c && !c.sha.startsWith(name.slice(l.repo.length + 1))) c = null;
  // Nor one whose model Ariane comes with.
  if (!c && /^[0-9a-f]{10,40}$/i.test(l.ref)) c = (await prepared()).find((r) => r.repo.toLowerCase() === l.repo.toLowerCase() && r.sha.startsWith(l.ref.toLowerCase())) || null;
  if (!c) c = await github.commit(l.repo, l.ref, token);
  if (!now()) return;
  const blobs = async (list, one) => {
    const kept = await store.many("blobs", list.map((p) => source.hash.get(p))), out = [], fresh = [];
    await pool(list, 24, async (p) => {
      const sha = source.hash.get(p), k = kept.get(sha);
      const bytes = k ? k.bytes : await github.file(l.repo, c.sha, p, sha, token);
      if (!k && bytes) fresh.push([sha, { bytes, project: source.project }]);
      out.push([p, bytes]);
      one();
    });
    if (fresh.length) await store.put("blobs", fresh);
    return out;
  };
  const list = async () => {
    source.hash = await github.tree(l.repo, c.sha, token);
    source.paths = [...source.hash].filter(([p]) => READ.test(p));
  };
  source = { project: "github:" + l.repo.toLowerCase(), name: l.repo, repo: l.repo, sha: c.sha, version: short(c.sha), date: c.date, files: blobs, list, paths: null,
    ref: /^[0-9a-f]{7,40}$/i.test(l.ref) ? recents().find((r) => r.repo === l.repo)?.ref || "" : l.ref };
  // Its own settings: its ariane.json, else those that Ariane has for it.
  own = c.own;
  if (!own) {
    wait("Demande de la liste des fichiers à GitHub…");
    await list();
    if (!now()) return;
    if (source.hash.has("ariane.json")) own = checked(JSON.parse(new TextDecoder().decode((await blobs(["ariane.json"], () => {}))[0][1])), "ariane.json");
    if (!now()) return;
    await store.put("versions", [[l.repo + "@" + short(c.sha), { sha: c.sha, date: c.date, own: own || {} }]]);
  }
  if (!own || !Object.keys(own).length) own = (await known()).find((p) => p.repo === l.repo)?.settings || {};
  if (!now()) return;
  settings = { ...own, ...l.settings };
  for (const f of FIELDS) if (settings[f] && !settings[f].length) delete settings[f];
  asking = l.at.length ? { at: l.at } : null;
  history.replaceState(null, "", place(l.at));
  await start(l.at);
}

// ---- a folder of the disk, a file of model ------------------------------------------------------------------------
const NOT_WALKED = /^(\.git|node_modules|\.svn|\.hg)$/;

async function* walk(handle, path = "") {
  for await (const h of handle.values()) {
    if (h.kind === "file") { if (READ.test(h.name)) yield [path + h.name, () => h.getFile()]; }
    else if (!NOT_WALKED.test(h.name)) yield* walk(h, path + h.name + "/");
  }
}

async function sha1(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The files of a folder: [path, () => File]. Its version is the print of all of them.
async function openFolder(name, entries, handle = null) {
  leave();
  history.replaceState(null, "", "./");
  const mine = turn, now = () => mine === turn;
  show("open", true);
  $("project").textContent = name;
  wait("Lecture du dossier…");
  const bytes = new Map(), paths = [], enc = new TextEncoder();
  await pool(entries.sort((a, b) => (a[0] < b[0] ? -1 : 1)), 16, async ([p, file]) => { bytes.set(p, new Uint8Array(await (await file()).arrayBuffer())); });
  for (const p of [...bytes.keys()].sort()) {
    const b = bytes.get(p), head = enc.encode("blob " + b.length + "\0"), whole = new Uint8Array(head.length + b.length);
    whole.set(head); whole.set(b, head.length);
    paths.push([p, await sha1(whole)]);
  }
  if (!now()) return;
  if (!paths.length) throw new Error("Ce dossier n'a aucun fichier C, C++, TypeScript ou JavaScript.");
  const project = "disque:" + name, version = "disque " + short(await sha1(enc.encode(paths.map((x) => x.join("\0")).join("\n"))));
  if (!now()) return;
  source = { project, name, version, date: new Date().toISOString(), paths, list: async () => {}, files: async (list, one) => list.map((p) => { one(); return [p, bytes.get(p) || null]; }) };
  own = bytes.has("ariane.json") ? checked(JSON.parse(new TextDecoder().decode(bytes.get("ariane.json"))), "ariane.json") : {};
  const was = recents().find((r) => r.project === project);
  settings = { ...own, ...(was ? checked(was.settings || {}, "les réglages gardés") : {}) };
  if (handle) await store.put("folders", [[project, { handle }]]);
  link = { at: [] };
  received = wanted = 0;
  await start();
}

async function chooseFolder() {
  if (window.showDirectoryPicker) {
    let h;
    try { h = await window.showDirectoryPicker({ id: "ariane", mode: "read" }); } catch (e) { return; }
    await openHandle(h);
  } else $("folder").click();
}
async function openHandle(h) {
  wait("Lecture du dossier…");
  const list = [];
  for await (const x of walk(h)) list.push(x);
  await openFolder(h.name, list, h);
}
function openList(files) {
  const list = [...files].filter((f) => READ.test(f.name) && !f.webkitRelativePath.split("/").some((d) => NOT_WALKED.test(d)));
  const name = files.length ? files[0].webkitRelativePath.split("/")[0] : "dossier";
  return openFolder(name, list.map((f) => [f.webkitRelativePath.split("/").slice(1).join("/"), async () => f]));
}

// A model in a file, compressed or not.
async function modelIn(blob) {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const text = head[0] === 0x1f && head[1] === 0x8b ? await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).text() : await blob.text();
  return JSON.parse(text);
}
async function openModel(file) {
  leave();
  const mine = turn;
  history.replaceState(null, "", "./");
  wait("Lecture du modèle…");
  const m = await modelIn(file).catch(() => { throw new Error("« " + file.name + " » n'est pas un modèle d'Ariane."); });
  if (mine !== turn) return;
  if (!m || typeof m !== "object" || !/^ariane-model\/[1234]$/.test(m.format) || !m.source) throw new Error("« " + file.name + " » n'est pas un modèle d'Ariane.");
  const name = m.source.project || m.source.describe || file.name;
  source = { project: "modèle:" + name, name, version: m.source.version || "", modelOnly: true };
  settings = {};
  finished = true;
  show("open", true);
  document.title = name + " — Ariane";
  present(m);
}

// ---- the empty page ---------------------------------------------------------------------------------------------------
async function empty(message = "", text = "") {
  document.title = "Ariane";
  $("project").textContent = "";
  show("waiting", false);
  const says = (m, bad) => { const p = $("message"); p.textContent = m; p.classList.toggle("failed", bad); };
  const run = (work) => work().catch((e) => { leave(); empty(e.message || String(e)); });
  const field = el("input", { type: "text", id: "repo", placeholder: "propriétaire/dépôt, ou l'adresse d'une page du dépôt", "aria-label": "un dépôt GitHub", autocomplete: "off", spellcheck: "false" });
  const token = el("input", { type: "password", id: "token", placeholder: "jeton", "aria-label": "jeton de lecture", autocomplete: "off" });
  field.value = text;
  const go = (e) => {
    e.preventDefault();
    const l = address.repository(field.value);
    if (!l) { says("Il faut un dépôt, comme ninja-build/ninja, ou l'adresse d'une de ses pages.", true); field.focus(); return; }
    if (token.value.trim()) setLocal("tokens", { ...tokens(), [l.repo]: token.value.trim() });
    const was = recents().find((r) => r.repo === l.repo);
    if (was) l.settings = { ...was.settings, ...l.settings };
    location.assign(address.write(l));
  };
  const form = el("form", {}, field, el("button", { class: "main", type: "submit" }, "Ouvrir"));
  form.addEventListener("submit", go);
  token.addEventListener("keydown", (e) => { if (e.key === "Enter") go(e); });
  const folder = el("input", { type: "file", id: "folder", webkitdirectory: true, hidden: true });
  folder.addEventListener("change", () => { if (folder.files.length) run(() => openList(folder.files)); });
  const file = el("input", { type: "file", id: "file", accept: ".json,.gz,application/json,application/gzip", hidden: true });
  file.addEventListener("change", () => { if (file.files.length) run(() => openModel(file.files[0])); });

  const list = recents(), examples = await known(), models = await prepared();
  // An example opens at the last version that has its model, at once; else at the last one, which is read.
  const example = (p) => {
    const m = models.find((r) => r.repo === p.repo), last = address.write({ repo: p.repo, ref: p.ref });
    return el("li", {}, el("a", { href: m ? address.write({ repo: p.repo, ref: short(m.sha) }) : last }, p.name), el("span", { class: "when" }, m ? "version du " + day(m.date) + ", déjà lue" : p.repo),
      m ? el("a", { href: last }, "dernière version") : null);
  };
  const row = (r) => {
    // The annotations and the draws cannot be made again: how many go with the project is said first, and they can be saved.
    const gone = el("button", { type: "button", class: "forget", title: "effacer ce projet de ce navigateur", "aria-label": "effacer " + r.name, onclick: async () => {
      const n = gone.dataset.sure ? [0, 0] : await notes.adopt(r.project).then(async () => [await notes.count(r.project), (await notes.load(r.project, "draws")).length]).catch(() => null);      // null: not known, so asked
      if (n && !n[0] && !n[1]) { forget(r).then(() => empty()); return; }
      gone.dataset.sure = "1";
      gone.textContent = "effacer aussi " + (n === null ? "ses annotations" : [n[0] && (n[0] > 1 ? "ses " + n[0] + " annotations" : "son annotation"), n[1] && (n[1] > 1 ? "ses " + n[1] + " tirages" : "son tirage")].filter(Boolean).join(" et ")) + " ?";
      gone.before(el("button", { type: "button", class: "forget", onclick: () => saveNotes(r) }, "les sauvegarder"));
    } }, "✕");
    const last = r.repo ? el("a", { href: address.write({ repo: r.repo, ref: r.ref || "", settings: r.settings, at: [] }) }, "dernière version") : null;
    const open = r.repo ? el("a", { href: r.at }, r.name) : el("a", { href: "./", onclick: (e) => { e.preventDefault(); reopen(r); } }, r.name);
    return el("li", {}, open, el("span", { class: "when" }, r.version + (r.date ? " · " + day(r.date) : "")), last, gone);
  };
  async function reopen(r) {
    const k = await store.get("folders", r.project);
    if (!k || !k.handle.requestPermission) { says("Ce navigateur ne retient pas les dossiers : le choisir de nouveau.", false); return; }
    if (await k.handle.requestPermission({ mode: "read" }) === "granted") run(() => openHandle(k.handle));
  }
  $("empty").replaceChildren(
    el("section", {}, el("h2", {}, "Ouvrir un dépôt GitHub"), form,
      el("p", { id: "message", role: "alert", class: message ? "failed" : "" }, message || "Ariane lit le C, le C++, TypeScript et JavaScript. Elle prend les fichiers, les analyse dans ce navigateur, et n'envoie rien ailleurs."),
      el("details", {}, el("summary", {}, "Un dépôt privé"), el("p", {}, "Il faut un jeton GitHub limité à ce dépôt, avec le seul droit « Contents : read ». Il reste dans ce navigateur."), token)),
    list.length ? el("section", { id: "recents" }, el("h2", {}, "Récents"), el("ul", {}, ...list.map(row))) : "",
    examples.length ? el("section", { id: "ready" }, el("h2", {}, "Exemples"), el("ul", {}, ...examples.map(example))) : "",
    el("section", { id: "disk" }, el("h2", {}, "Ouvrir depuis le disque"),
      el("p", {}, "Choisir un dossier, ou le déposer sur la page. Rien n'est envoyé."),
      el("p", {}, el("button", { type: "button", onclick: () => run(chooseFolder) }, "Choisir un dossier"), " ", el("button", { type: "button", onclick: () => file.click() }, "Ouvrir un fichier de modèle")), folder, file));
  // The licence and the source, said here too: the help is only there once a project is open.
  $("empty").append($("helptext").content.querySelector("#licence").cloneNode(true));
  show("empty", true);
  field.focus();
}

// All that the browser keeps of a project.
async function forget(r) {
  setLocal("recents", recents().filter((x) => x.project !== r.project));
  const mine = local("tables", []).filter((n) => n.startsWith(r.project + "@"));
  for (const n of mine) setLocal("table:" + n, null);
  setLocal("tables", local("tables", []).filter((n) => !mine.includes(n)));
  if (r.repo) { const t = tokens(); delete t[r.repo]; setLocal("tokens", t); }
  await notes.forget(r.project);
  await store.forget(r.project);
}
// Its annotations and its draws, in a file that the list of the annotations (L) reads again.
async function saveNotes(r) {
  const [all, draws] = await Promise.all([notes.load(r.project), notes.load(r.project, "draws")]), a = el("a", { href: URL.createObjectURL(new Blob([ArianeNotes.backup(all, draws)], { type: "application/json" })), download: "annotations-" + r.name.replace(/[^\p{L}\p{N}.-]+/gu, "-") + ".json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  await notes.saveNow(r.project, new Date().toISOString());
}

// ---- the page --------------------------------------------------------------------------------------------------------------
// The version of the application, at the end of the help: written when it is published (.github/workflows/publier.yml).
asset("version.json").then((v) => {
  if (v) $("helptext").content.append(el("p", { class: "note", id: "version" }, "Ariane, version " + short(v.commit) + " du " + day(v.date) + "."));
}).catch(() => {});
$("settings").addEventListener("click", (e) => { e.currentTarget.blur(); openSettings(); });
$("share").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  b.blur();
  written();
  if (!source || !source.repo) { say("Un dossier du disque n'a pas d'adresse à partager.", true); return; }
  try { await navigator.clipboard.writeText(location.href); b.textContent = "Copié"; } catch (x) { say("Le navigateur refuse de copier : l'adresse est dans sa barre.", true); return; }
  setTimeout(() => { b.textContent = "Partager"; }, 1500);
});
document.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); $("empty").classList.toggle("dropping", !$("empty").hidden); } });
document.addEventListener("dragleave", () => $("empty").classList.remove("dropping"));
document.addEventListener("drop", async (e) => {
  e.preventDefault();
  $("empty").classList.remove("dropping");
  if ($("empty").hidden || !e.dataTransfer.items.length) return;
  const item = e.dataTransfer.items[0], file = item.getAsFile(), dir = item.webkitGetAsEntry && item.webkitGetAsEntry();
  const handle = item.getAsFileSystemHandle ? item.getAsFileSystemHandle() : null;
  try {
    if (dir && dir.isDirectory) {
      const h = handle && await handle;
      if (h && h.kind === "directory") return await openHandle(h);
      const list = [];
      await walkEntry(dir, "", list);
      return await openFolder(dir.name, list);
    }
    if (file) await openModel(file);
  } catch (x) { leave(); empty(x.message || String(x)); }
});
// A folder dropped, in a browser without handles.
async function walkEntry(dir, path, out) {
  const reader = dir.createReader();
  for (;;) {
    const some = await new Promise((ok, no) => reader.readEntries(ok, no));
    if (!some.length) return;
    for (const x of some) {
      if (x.isFile) { if (READ.test(x.name)) out.push([path + x.name, () => new Promise((ok, no) => x.file(ok, no))]); }
      else if (!NOT_WALKED.test(x.name)) await walkEntry(x, path + x.name + "/", out);
    }
  }
}

function boot() {
  const l = address.parse(location.search);
  if (!l) { leave(); empty(); return; }
  if (l.wrong !== undefined) { leave(); empty("« " + l.wrong + " » n'est pas un dépôt GitHub.", l.wrong); return; }
  received = wanted = 0; count = null;
  const opening = openGitHub(l), mine = turn;
  opening.catch((e) => { if (mine !== turn) return; leave(); empty(e.message || String(e), l.repo + (l.ref ? "/tree/" + l.ref : "")); });
}
addEventListener("popstate", boot);
boot();

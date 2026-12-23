// The worker of a project: it finds the commands of its files, has its units read, and makes its model,
// again and again as the reading goes on. The page gives it the files and shows the models.
//
// It is told { open: { paths: [[path, hash or null]], settings, source, project, key, names } }, then
// { files: [[path, bytes or null]] } when it asks for some, { departs } when the reader chose where to
// start, { front: { file, line, end } } when a card comes to the front: what it calls is read first.
// It says { want: [path] }; { count }: how much is read; { choose, among }: where to start is to be chosen,
// among these names; { model, report, final }; { failed }.
import { read, assets, spawn, inSystem } from "./cxx/read.js";
import { guess } from "./cxx/commands.js";
import { model } from "./cxx/model.js";
import * as store from "./store.js";

const MAIN = /^[ \t]*(?:extern[ \t]+"C"[ \t]+)?(?:int|auto|void)\s+(?:\w+\s+)?main\s*\(/m;
const latin1 = new TextDecoder("latin1");
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ownName = (s) => /[~\w]+$/.exec(s.replace(/^.*#/, "").replace(/\(.*$/, ""))?.[0] || "";

let job = null;                    // what was asked: { settings, source, project, key }
const files = new Map(), shas = new Map();
let given = null;                  // called when the files asked for are there
let commands = null, run = null, departs = [], entries = null, asked = false;
let shown = 0, cost = 0, busy = false;

const text = (path) => latin1.decode(files.get(path) || new Uint8Array(0));

// The units whose text seems to define these names: a line that begins in the first column, holds the name
// and a parenthesis, and does not end a declaration. It only decides what is read first.
function definers(names) {
  const list = [...new Set(names)].filter((n) => /^~?[A-Za-z_]\w*$/.test(n)).slice(0, 300);
  if (!list.length || !commands) return [];
  const here = new RegExp("^[A-Za-z_][^;\\n]*\\b(?:" + list.map(escaped).join("|") + ")\\s*\\([^;\\n]*$", "m");
  return commands.units.map((u) => u.file).filter((f) => here.test(text(f)));
}

// The keys of the functions that these names mean, among those read so far: a key, a qualified name, that
// name with its file before it (file#name), or the end of a name.
function resolve(names) {
  const out = [], table = run.index.tables.functions;
  for (const name of names) {
    if (table.has(name)) { out.push(name); continue; }
    const cut = name.lastIndexOf("#"), file = cut > 0 ? name.slice(0, cut) : null, q = cut > 0 ? name.slice(cut + 1) : name;
    for (const [key, [, f]] of table) if ((file === null || f.file === file) && (f.qname === q || f.qname.endsWith("::" + q))) { out.push(key); break; }
  }
  return out;
}

const report = () => ({
  units: commands.units.length, files: [...files.values()].filter(Boolean).length, aside: commands.aside, missing: commands.missing.slice(0, 200), macros: commands.macros.project,
  lost: run.lost, errors: [...run.index.units.values()].filter((u) => typeof u.errors === "number" && u.errors > 0).map((u) => ({ file: u.file, errors: u.errors, first: u.first_error || "" })),
  settings: job.settings,
});

const failed = (e) => postMessage({ failed: String((e && e.message) || e) });

// The model of what is read, sent to the page.
async function show(final) {
  busy = true;
  try { await compute(final); } catch (e) { failed(e); }
  busy = false;
}
async function compute(final) {
  const t0 = performance.now();
  if (!entries || entries.length < departs.length) { const found = resolve(departs); entries = found.length ? found : null; }
  if (entries) {
    const m = model(run.index.done(), files, { entries, infrastructure: job.settings.infrastructure || [], whole: true, source: job.source });
    postMessage({ model: m, report: report(), final });
    shown = performance.now();
    cost = shown - t0;
    if (final) await keep(m);
  }
}

// The model kept for the next time, the last five of the project; what no unit uses any more is let go.
async function keep(m) {
  await store.put("models", [[job.key, { gz: await store.pack(m), report: report(), project: job.project, at: Date.now() }]]);
  const mine = [], old = [];
  await store.each("models", (k, r) => { if (r.project === job.project) mine.push([r.at, k]); });
  await store.remove("models", mine.sort((a, b) => b[0] - a[0]).slice(5).map(([, k]) => k));
  const now = new Set(shas.values());
  await store.each("blobs", (k, r) => { if (r.project === job.project && !now.has(k)) old.push(k); });
  await store.remove("blobs", old);
  await store.sweep();
}

// The functions that no other calls, those that reach the most first: where a library can be entered.
function roots() {
  const table = run.index.tables.functions, called = new Set(), to = new Map();
  for (const [key, [, f]] of table) {
    const list = f.steps.map((s) => s.target).filter((t) => t && t !== key && table.has(t));
    to.set(key, list);
    for (const t of list) called.add(t);
  }
  const reach = (key) => { const seen = new Set([key]), todo = [key]; while (todo.length) for (const t of to.get(todo.pop())) if (!seen.has(t)) { seen.add(t); todo.push(t); } return seen.size; };
  return [...table].filter(([key]) => !called.has(key)).map(([key, [, f]]) => ({ name: f.file + "#" + f.qname, key, q: f.qname, file: f.file, line: f.line, reach: reach(key) }))
    .sort((a, b) => b.reach - a.reach || (a.q < b.q ? -1 : 1));
}

// The answers of the reader, kept in the browser: the last six for each unit, whatever the project.
const kept = {
  find: async (key) => (await store.get("units", key))?.list || [],
  texts: async (hashes) => {
    const out = new Map();
    for (let i = 0; i < hashes.length; i += 200) for (const [h, r] of await store.many("pieces", hashes.slice(i, i + 200))) out.set(h, await store.unpack(r.gz));
    return out;
  },
  async save(key, answer, texts) {
    await store.put("pieces", await Promise.all(Object.entries(texts).map(async ([h, p]) => [h, { gz: await store.pack(p) }])));
    const old = (await store.get("units", key))?.list || [];
    await store.put("units", [[key, { list: [answer, ...old].slice(0, 6), project: job.project }]]);
  },
};

async function open(asked_) {
  job = asked_;
  for (const [p, sha] of job.paths) { files.set(p, null); if (sha) shas.set(p, sha); }
  const loading = assets(), settings = { ...job.settings, aside: job.settings.ecarter };
  loading.catch(() => {});
  // The files, received as they are found to be needed.
  const scans = new Map(), system = inSystem((await loading).headers);
  for (;;) {
    commands = guess(files, settings, system, scans);
    if (!commands.wanted.length) break;
    postMessage({ want: commands.wanted });
    await new Promise((ok) => { given = ok; });
  }
  if (!commands.units.length) throw new Error("Aucun fichier C ou C++ à lire" + (settings.sources?.length ? " dans " + settings.sources.join(", ") : "") + ". TypeScript et JavaScript ne sont pas encore lus.");

  // Where to start: as asked, or the main of the project if it has one, else it is for the reader to say.
  const mains = commands.units.map((u) => u.file).filter((f) => /\bmain\b/.test(text(f)) && MAIN.test(text(f)));
  departs = job.settings.departs?.length ? job.settings.departs : mains.length === 1 ? [mains[0] + "#main"] : [];
  if (!departs.length && mains.length > 1) { asked = true; postMessage({ choose: "mains", among: mains.map((f) => ({ name: f + "#main", q: "main", file: f })) }); }
  const first = [...(departs.length ? departs.filter((d) => d.includes("#")).map((d) => d.slice(0, d.lastIndexOf("#"))) : mains), ...definers([...departs, ...job.names].map(ownName))];

  const cores = navigator.hardwareConcurrency || 4;
  run = await read({
    assets: await loading, spawn, files, shas, settings, commands, first, kept, workers: Math.max(2, cores >= 8 ? 6 : Math.min(4, cores)),
    progress(count) {
      postMessage({ count: { ...count } });
      // Not more than a tenth of the time goes to showing what is read.
      if (run && !busy && departs.length && performance.now() - shown > Math.max(3000, 10 * cost)) show(false);
    },
  });
  if (departs.length && run.count.kept) show(false);
  await run.done;
  while (busy) await new Promise((ok) => setTimeout(ok, 20));
  if (!departs.length && !asked) { asked = true; postMessage({ choose: "roots", among: roots().slice(0, 2000), report: report() }); }
  finished = true;
  if (departs.length) await last();
}
let finished = false;
async function last() {
  await show(true);
  if (!entries) {
    postMessage({ choose: "absent", names: departs, among: roots().slice(0, 2000), report: report() });
    departs = [];
  }
}

onmessage = ({ data: m }) => {
  if (m.open) open(m.open).catch(failed);
  else if (m.files) { for (const [p, b] of m.files) files.set(p, b || new Uint8Array(0)); given(); }
  else if (m.departs) {
    departs = m.departs;
    job.settings.departs = departs;
    job.key = m.key;
    entries = null;
    if (finished) last().catch(failed);
    else if (run) { run.want(definers(departs.map(ownName))); if (!busy) show(false); }
  } else if (m.front && run && !finished) {
    const lines = text(m.front.file).split("\n").slice(m.front.line - 1, m.front.end).join("\n");
    const known = new Set([...run.index.tables.functions.values()].map(([, f]) => f.name));
    const calls = [...lines.matchAll(/([A-Za-z_]\w*)\s*\(/g)].map((x) => x[1]).filter((n) => !known.has(n) && !/^(if|for|while|switch|return|sizeof|catch)$/.test(n));
    run.want(definers(calls));
  }
};

// Judge the closure of the TypeScript reader by what really runs: a page of a project is opened in Chromium and used at
// random, the engine says which functions ran, and each of them must be in a text that the model reaches from that page.
//
//   node tests/couverture.mjs PROJECT PAGE [--settings ariane.json] [--steps N] [--seed N] [--give "#input=FILE"] [--show]
//
// The project is served as it is: it must run without a build. The network is closed, but for the project itself. A function that
// has no name is judged by the text that holds it. What ran in files that the reader sets aside is counted and not judged; so
// are the workers, that the engine does not tell of. A function that ran and is not reached has two excuses, checked and counted:
//   set aside  only what is set aside calls it: the project is read again with the files set aside that ran, and it is reached
//   no type    it is called on a value whose type the parser does not know: its name is written after a dot, somewhere in what
//              ran, where the index has no link; and what these functions reach
// Any other is a failure, and said.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "../web/vendor/typescript.js";
import { read } from "../web/ts/read.js";
import { model } from "../web/cxx/model.js";
import { filesOf, libs } from "./projet.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), option = (name, otherwise) => { const i = args.indexOf(name); return i < 0 ? otherwise : args.splice(i, 2)[1]; };
const show = args.includes("--show") && args.splice(args.indexOf("--show"), 1), steps = +option("--steps", 150), settings = option("--settings", null) ? JSON.parse(fs.readFileSync(option("--settings"), "utf8")) : {};
const give = option("--give", null);
let seed = +option("--seed", 1);
const random = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x80000000) * n); };
const [root, page] = args;

// ---- what the reader says -----------------------------------------------------------------------------------------------
const files = filesOf(root), { index, plan } = read(ts, libs, files, settings), F = index.functions;
// Those of the walk, not those that are only in the project (o).
const reachedIn = (index, more = []) => new Set(model(index, files, { entries: [page, ...more], infrastructure: settings.infrastructure || [], whole: true, source: {} }).functions.filter((f) => !f.o).map((f) => f.u));
const reached = reachedIn(index), byFile = new Map();
for (const [key, f] of Object.entries(F)) if (!f.page) (byFile.get(f.file) || byFile.set(f.file, []).get(f.file)).push({ key, f });
// The smallest text that holds this place of a file.
function textAt(file, line, col) {
  let best = null, size = Infinity;
  for (const { key, f } of byFile.get(file) || []) {
    const [a, b] = f.cols || [1, Infinity];
    if (f.module ? false : line < f.line || line > f.end || (line === f.line && col < a) || (line === f.end && col > b)) continue;
    const s = f.module ? 1e12 : (f.end - f.line) * 1e6 + (f.line === f.end && f.cols ? b - a : 1e5);
    if (s < size) { size = s; best = key; }
  }
  return best;
}

// ---- what ran --------------------------------------------------------------------------------------------------------------
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = await new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const p = path.join(root, path.normalize(decodeURIComponent(q.url.split("?")[0])));
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(r);
  }).listen(0, "127.0.0.1", () => ok(s));
});
const url = "http://127.0.0.1:" + server.address().port + "/", browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1300, height: 850 } });
await ctx.route((u) => !u.href.startsWith(url), (r) => r.abort());
const p = await ctx.newPage(), t0 = Date.now();
p.on("dialog", (d) => d.dismiss().catch(() => {}));
ctx.on("page", (x) => { if (x !== p) x.close().catch(() => {}); });
await p.coverage.startJSCoverage({ resetOnNavigation: false });
// The page, with the file that it is given.
const home = new Set([page, page.slice(0, page.lastIndexOf("/") + 1)]), away = () => !p.url().startsWith(url) || !home.has(decodeURIComponent(new URL(p.url()).pathname.slice(1)));
async function enter() {
  await p.goto(url + page);
  await p.waitForTimeout(1500);
  if (give) { await p.setInputFiles(give.slice(0, give.indexOf("=")), give.slice(give.indexOf("=") + 1)); await p.waitForTimeout(1000); }
}
await enter();
// Used at random: a click on something that can be clicked, a key, a word written. A step that leads out of the page comes back.
const KEYS = ["Enter", "Escape", "Tab", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "Space", "b", "n", "?", "/", "Control+Enter", "Control+s"];
let done = 0;
for (let i = 0; i < steps && Date.now() - t0 < 60000; i++) {
  if (away()) await enter().catch(() => {});
  const kind = random(10);
  if (kind < 7) {
    const at = await p.evaluate((r) => {
      const all = [...document.querySelectorAll("button, a[href], input, select, textarea, summary, label, [role=button], [role=tab], [role=menuitem], [onclick], li, canvas, [tabindex]")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; });
      if (!all.length) return null;
      const b = all[r % all.length].getBoundingClientRect();
      return [b.left + b.width / 2, b.top + b.height / 2];
    }, random(1e6)).catch(() => null);
    if (at) await p.mouse.click(...at).catch(() => {});
  } else if (kind < 9) await p.keyboard.press(KEYS[random(KEYS.length)]).catch(() => {});
  else await p.keyboard.type("process = osc(440);").catch(() => {});
  await p.waitForTimeout(40);
  done++;
}
await p.waitForTimeout(500);
const coverage = await p.coverage.stopJSCoverage();
await browser.close();
server.close();

// ---- the two together ----------------------------------------------------------------------------------------------------
const lost = new Map(), texts = new Set(), ranAside = new Set();
let ran = 0, aside = 0, changed = 0;
for (const { url: from, source, functions } of coverage) {
  const file = from.startsWith(url) ? decodeURIComponent(from.slice(url.length).split(/[?#]/)[0]) : null, mine = file !== null && byFile.has(file), bytes = mine ? new TextDecoder().decode(files.get(file)) : "";
  const starts = [0];
  for (let i = source.indexOf("\n"); i >= 0; i = source.indexOf("\n", i + 1)) starts.push(i + 1);
  // A script written in a page is given alone: where it is in the page.
  const shift = mine ? (/\.html?$/i.test(file) ? bytes.indexOf(source) : bytes === source ? 0 : -1) : 0;
  if (mine && shift < 0) { changed++; continue; }
  const before = bytes.slice(0, shift), lines = before.split("\n").length - 1, last = shift - (before.lastIndexOf("\n") + 1);
  for (const f of functions) {
    if (!f.ranges[0].count) continue;
    if (!mine) { aside++; if (file !== null) ranAside.add(file); continue; }
    const pos = f.ranges[0].startOffset;
    let lo = 0, hi = starts.length;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid; }
    const line = lo + 1 + lines, col = pos - starts[lo] + 1 + (lo ? 0 : last), key = textAt(file, line, col);
    ran++;
    if (key && reached.has(key)) texts.add(key);
    else lost.set(file + ":" + line + ":" + col, { key, what: (f.functionName || "sans nom") + ", dans " + key });
  }
}
// The excuses, checked.
let excused = 0, untyped = 0;
if (lost.size) {
  const { index: all } = read(ts, libs, files, { ...settings, ecarter: plan.aside.filter((f) => !ranAside.has(f)).map((f) => "/" + f) }), more = reachedIn(all);
  for (const [at, { key }] of [...lost]) if (more.has(key)) { lost.delete(at); excused++; if (show) console.log("  par ce qui est écarté : " + at + " " + key); }
  // The names after a dot that have no link.
  const without = new Set();
  for (const file of Object.keys(all.names)) {
    const linked = new Set(all.names[file].map(([line, col]) => line + ":" + col));
    new TextDecoder().decode(files.get(file)).split("\n").forEach((t, i) => { for (const x of t.matchAll(/(?<=\.)[\w$]+/g)) if (!linked.has(i + 1 + ":" + (x.index + 1))) without.add(x[0]); });
  }
  const called = new Set([...lost.values()].map((x) => x.key).filter((k) => k && F[k].class && without.has(F[k].name))), then = reachedIn(all, [...called]);
  for (const [at, { key }] of [...lost]) if (then.has(key)) { lost.delete(at); untyped++; if (show) console.log("  par une valeur sans type : " + at + " " + key + (called.has(key) ? "" : ", ensuite")); }
}
const named = [...reached].filter((k) => F[k] && !F[k].page).length;
console.log(`${path.basename(path.resolve(root))}, ${page} : ${done} gestes en ${((Date.now() - t0) / 1000).toFixed(0)} s ; ${ran} fonctions exécutées, dans ${texts.size} des ${named} textes atteints ; ${lost.size} hors du modèle, ${excused} appelées seulement par ce qui est écarté, ${untyped} par une valeur sans type ; ${aside} dans ce qui est écarté${changed ? " ; " + changed + " scripts qui ne sont pas ceux du projet" : ""}`);
for (const [at, what] of [...lost].slice(0, 40)) console.log("  " + at + " " + what.what);
if (show) for (const k of [...reached].filter((k) => F[k] && !F[k].page && !texts.has(k)).slice(0, 60)) console.log("  not run: " + k);
if (!ran || lost.size || changed) process.exitCode = 1;

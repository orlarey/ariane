// The C++ reader in a browser: a project read in a page, as the application will read it.
//
//   node tests/reader.js ROOT [--project src/] [--define NAME]... [--workers 4] [--every N] [--out index.json]
//
// It serves web/ and the project over HTTP on this machine, with the content security policy of the
// application, reads the project in Chromium, and says how long it took. It fails when a unit is lost, when
// the policy is violated, or when anything is asked from elsewhere than the page's own server.
const fs = require("node:fs"), http = require("node:http"), path = require("node:path");
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const all = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const option = (name, otherwise) => all(name).at(-1) ?? otherwise;
const ROOT = path.resolve(args[0]), WEB = path.join(__dirname, "../web");
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' data:";
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" };

const list = [];
const walk = (d) => {
  for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = d ? d + "/" + e.name : e.name;
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && /\.(c|cc|cpp|cxx|c\+\+|h|hh|hpp|hxx|h\+\+|inc|inl|ipp|tcc|def)$/i.test(p)) list.push(p);
  }
};
walk("");

const server = http.createServer((q, r) => {
  const url = decodeURIComponent(new URL(q.url, "http://x").pathname);
  const say = (type, body) => { r.writeHead(200, { "content-type": type, "content-security-policy": CSP }); r.end(body); };
  if (url === "/") return say("text/html", "<!doctype html><title>reader</title>");
  const from = url.startsWith("/web/") ? [WEB, url.slice(5)] : url.startsWith("/project/") ? [ROOT, url.slice(9)] : null;
  const file = from && path.join(from[0], from[1]);
  if (!file || !file.startsWith(from[0] + path.sep) || !fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  say(TYPES[path.extname(file)] || "application/octet-stream", fs.readFileSync(file));
});

(async () => {
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const faults = [];
  page.on("request", (q) => { if (!q.url().startsWith(origin) && !q.url().startsWith("data:")) faults.push("asked from elsewhere: " + q.url()); });
  page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.location().url)) faults.push(m.text()); });
  page.on("pageerror", (e) => faults.push(String(e)));
  await page.goto(origin + "/");
  const settings = { sources: all("--project"), definitions: all("--define"), every: Number(option("--every", 1)) };
  const out = await page.evaluate(async ({ list, settings, workers }) => {
    const { read, assets, spawn } = await import("/web/cxx/read.js");
    const files = new Map(await Promise.all(list.map(async (p) =>
      [p, new Uint8Array(await (await fetch("/project/" + p.split("/").map(encodeURIComponent).join("/"))).arrayBuffer())])));
    const t0 = performance.now(), at = [];
    const a = await assets(), opened = performance.now() - t0;
    const run = await read({ assets: a, spawn, files, settings, workers, progress: (count, unit) => { if (unit) at.push(performance.now() - t0); } });
    await run.done;
    const t1 = performance.now(), index = run.index.done({ project: settings.sources.join(" ") });
    return { opened, first: at[0], last: at.at(-1), merged: performance.now() - t1, units: at.length, lost: run.lost, memory: run.memory(), text: JSON.stringify(index) };
  }, { list, settings, workers: Number(option("--workers", 4)) });
  await browser.close();
  server.close();
  const index = JSON.parse(out.text), s = (ms) => (ms / 1000).toFixed(1) + " s";
  if (option("--out")) fs.writeFileSync(option("--out"), out.text);
  console.log(`${out.units} units, ${Object.keys(index.functions).length} functions, `
    + `${Object.values(index.names).reduce((n, x) => n + x.length, 0)} names, ${index.source.units_with_errors} units with errors`);
  console.log(`the reader opened in ${s(out.opened)}, first unit at ${s(out.first)}, last at ${s(out.last)}, merged in ${s(out.merged)}; `
    + `${(out.memory / 1e6).toFixed(0)} MB at most in a worker`);
  for (const l of out.lost) faults.push(`lost: ${l.file}: ${l.why.slice(0, 200)}`);
  for (const f of new Set(faults)) console.log("FAULT " + f);
  process.exit(faults.length ? 1 : 0);
})();

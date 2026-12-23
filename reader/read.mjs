#!/usr/bin/env node
// Read a C or C++ project with the reader of the page, in Node.
//
//   read.mjs ROOT --project src/ --out index.json [--define NAME[=VALUE]]... [--workers 4] [--every N] [--describe TEXT]
//   read.mjs --request FILE        one request of reader.cpp, its files taken from this machine (the judge)
//
// The first form does what the page does: the commands are guessed from the files, and the index
// is the one that extract/codemodel.py reads. The second runs the WebAssembly reader as if it were the
// native one: the files are those of the machine, at their own places.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { HEADER, SOURCE } from "../web/cxx/commands.js";
import { read } from "../web/cxx/read.js";
import { ask, start } from "../web/cxx/unit.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(HERE, "../web/cxx");
const args = process.argv.slice(2);
const all = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const option = (name, otherwise) => all(name).at(-1) ?? otherwise;
const plain = (name) => zlib.gunzipSync(fs.readFileSync(path.join(WEB, name)));

if (all("--request").length) {
  const { default: create } = await import("../web/cxx/reader.js");
  const m = await start(create, await WebAssembly.compile(plain("reader.wasm.gz")), (s) => console.error(s));
  // The folders of the machine, seen through Node's file system.
  for (const d of ["/usr", "/home", "/tmp"]) { m.FS.mkdirTree(d); m.FS.mount(m.NODEFS, { root: d }, d); }
  for (const f of all("--request")) {
    m._ariane_forget();
    fs.writeFileSync(1, ask(m, fs.readFileSync(f, "utf8")) + "\n");
  }
  process.exit(0);
}

const root = path.resolve(args[0]), project = option("--project", "");
const files = new Map();
const walk = (d) => {
  for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = d ? d + "/" + e.name : e.name;
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && (SOURCE.test(p) || HEADER.test(p))) files.set(p, fs.readFileSync(path.join(root, p)));
  }
};
walk("");
const t0 = performance.now(), seconds = () => ((performance.now() - t0) / 1000).toFixed(1) + " s";
const assets = { wasm: await WebAssembly.compile(plain("reader.wasm.gz")), headers: JSON.parse(plain("headers.json.gz")) };
const spawn = () => {
  const w = new Worker(path.join(WEB, "worker.js"));
  return { post: (m) => w.postMessage(m), listen: (f, fail) => { w.on("message", f); w.on("error", fail); }, stop: () => w.terminate() };
};
const run = read({
  assets, spawn, files, workers: Number(option("--workers", 4)),
  settings: { project, definitions: all("--define"), standard: option("--standard"), every: Number(option("--every", 1)) },
  progress: (n, of) => process.stderr.write(`\r${n}/${of} units, ${seconds()}`),
});
await run.done;
const index = run.index.done({ describe: option("--describe", ""), project });
fs.writeFileSync(option("--out", "index.json"), JSON.stringify(index));
console.error(`\n${Object.keys(index.functions).length} functions, ${Object.values(index.names).reduce((n, x) => n + x.length, 0)} names, `
  + `${index.source.units_with_errors} units with errors, ${run.lost.length} lost, ${(run.memory() / 1e6).toFixed(0)} MB at most in a worker`);
for (const l of run.lost) console.error("  lost: " + l.file + ": " + l.why.slice(0, 200));

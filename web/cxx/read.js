// Read a C or C++ project: its commands guessed, its units given to workers, their answers merged.
//
// The answers come as the units are read: the index can be asked at any time, and says more and more.
// The answers kept from another reading, of this version of the project or of another one, serve
// again for the units that nothing touched since; the others are read.
import { guess, prints } from "./commands.js";
import { Index } from "./merge.js";

const IN_SYSTEM = ["sys/", "sys/c++/13/", "sys/x86_64-linux-gnu/", "clang/include/"];
export const inSystem = (headers) => (x) => IN_SYSTEM.some((d) => d + x in headers);

// assets    { wasm: WebAssembly.Module, headers: { path: text }, version }, see assets() below
// spawn     () => a worker of worker.js, as { post(message), listen(f), stop() }; it says { up } when it listens
// files     Map of path to bytes
// shas      Map of path to the hash that git gives to the file, for those already known
// settings  see commands.js; `every`: one unit out of N, for a trial
// first     the files to read before the others
// commands  what guess says of these files, if it was asked already
// kept      the answers kept (see below), or nothing
// progress  called with ({ read, kept, units }, answer) after each unit read, and once at the start
//
// kept is { find(key): [{ reads: [[path, print]], unit }], texts(hashes): Map of hash to piece,
//           save(key, { reads, unit }, texts: { hash: piece }) }, the first two asynchronous.
export async function read({ assets, spawn, files, shas = new Map(), settings = {}, workers = 4, first = [], kept = null, commands = null, progress = () => {} }) {
  commands ||= guess(files, settings, inSystem(assets.headers));
  const units = commands.units.filter((_, i) => i % (settings.every || 1) === 0);
  const pieces = new Map(), index = new Index((hash) => pieces.get(hash));
  const lost = [], count = { read: 0, kept: 0, units: units.length };
  let memory = 0;

  // The units that nothing touched since their answer was kept.
  const sources = kept ? await prints(files, shas, commands, settings, assets.headers) : null;
  const key = (unit) => [assets.version, unit.file, ...unit.args.filter((a) => /^-(x|std)/.test(a)), sources.common].join("\n");
  const again = new Set(units.keys());           // the ranks of the units to read
  if (kept) {
    const found = new Map();
    await Promise.all(units.map(async (u, rank) => {
      const hit = (await kept.find(key(u))).find((k) => k.reads.every(([p, print]) => sources.prints.get(p) === print));
      if (hit) found.set(rank, hit.unit);
    }));
    const texts = await kept.texts([...new Set([...found.values()].flatMap((u) => u.pieces.flatMap(([, a, b]) => [a, b])))].filter(Boolean));
    for (const [h, p] of texts) pieces.set(h, p);
    for (const [rank, u] of [...found].sort((a, b) => a[0] - b[0])) {
      if (!u.pieces.every(([, a, b]) => (!a || pieces.has(a)) && (!b || pieces.has(b)))) continue;   // a piece was lost
      index.add(rank, u);
      again.delete(rank);
      count.kept++;
    }
  }
  progress(count, null);

  // The units to read, in the order they are given out; a rank is the place of the unit in the project.
  const wish = new Set(first), queue = [...again];
  const sort = () => queue.sort((a, b) => wish.has(units[b].file) - wish.has(units[a].file) || a - b);
  sort();

  // The headers of the C++ library take a third of the time of a unit: the first worker precompiles those
  // that the project asks for, while the others begin to read. Not for a few units.
  const cxx = queue.map((r) => units[r]).filter((u) => u.args.includes("-xc++"));
  let toPrecompile = settings.precompile !== false && cxx.length >= 8 && {
    text: commands.standard.filter((x) => "sys/c++/13/" + x in assets.headers).map((x) => `#include <${x}>\n`).join(""),
    args: cxx[0].args,
  };
  let precompiled = null;
  const open = { wasm: assets.wasm, headers: assets.headers, project: (settings.sources || []).join("\t"), files: [...files].filter(([, b]) => b) };
  const pool = new Set();
  let left = queue.length, stopped = false;

  const done = new Promise((ok, no) => {
    const finish = () => { if (!left) { for (const w of pool) w.stop(); ok(); } };
    const start = () => {
      const w = spawn();
      let rank = -1;                              // the unit being read
      let opened = false;
      let has = false;                            // the precompiled headers were given to it
      pool.add(w);
      const give = () => {
        rank = -1;
        if (toPrecompile) { w.post({ precompile: toPrecompile }); toPrecompile = null; has = true; return; }
        if (!queue.length) return;
        rank = queue.shift();
        w.post({ rank, unit: units[rank], ...(precompiled && !has ? { take: precompiled } : {}) });
        has ||= !!precompiled;
      };
      const took = (answer) => {
        const { texts = {}, reads = [], ...unit } = answer;
        const fresh = {};
        for (const h in texts) if (!pieces.has(h)) { pieces.set(h, texts[h]); fresh[h] = texts[h]; }
        index.add(rank, unit);
        if (kept && reads.length) kept.save(key(units[rank]), { reads: reads.map((p) => [p, sources.prints.get(p)]), unit }, fresh);
        left--;
        count.read++;
        progress(count, unit);
      };
      const died = (why) => {
        w.stop(); pool.delete(w);
        if (stopped) return;
        if (!opened) return no(new Error(why));
        if (rank >= 0) {                          // else it was precompiling: the units do without
          lost.push({ file: units[rank].file, why });
          took({ file: units[rank].file, errors: why });
        }
        if (queue.length) start();
        finish();
      };
      w.listen((m) => {
        if (m.up) return w.post({ open });
        if (m.failed !== undefined) return died([m.failed, ...(m.errors || [])].join(" | "));
        if (m.precompiled !== undefined) precompiled = m.precompiled;
        else if (!m.ready) { memory = Math.max(memory, m.memory); took(JSON.parse(m.text)); }
        opened = true;
        give();
        finish();
      }, (e) => died(String((e && e.message) || e)));
    };
    if (!left) return ok();
    for (let i = 0; i < Math.min(workers, left); i++) start();
  });
  return {
    commands, index, lost, count, done,
    memory: () => memory,
    want(list) { for (const f of list) wish.add(f); sort(); },   // read these before the others
    stop() { stopped = true; for (const w of pool) w.stop(); },
  };
}

// The assets, in a page: the reader and the headers, from the folder of this file, and their version.
export async function assets(url = new URL("./", import.meta.url)) {
  const plain = async (name) => new Response((await fetch(new URL(name, url))).body.pipeThrough(new DecompressionStream("gzip")));
  const [wasm, headers, { version }] = await Promise.all([
    plain("reader.wasm.gz").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
    plain("headers.json.gz").then((r) => r.json()),
    fetch(new URL("version.json", url)).then((r) => r.json()),
  ]);
  return { wasm, headers, version };
}

// A worker, in a page.
export function spawn() {
  const w = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return {
    post: (m) => w.postMessage(m),
    listen: (f, fail) => { w.onmessage = (e) => f(e.data); w.onerror = (e) => { e.preventDefault(); fail(e); }; },
    stop: () => w.terminate(),
  };
}

// Read a C or C++ project: its commands guessed, its units given to workers, their answers merged.
//
// The answers come as the units are read: the index can be asked at any time, and says more and more.
import { guess } from "./commands.js";
import { Index } from "./merge.js";

const IN_SYSTEM = ["sys/", "sys/c++/13/", "sys/x86_64-linux-gnu/", "clang/include/"];

// assets: { wasm: WebAssembly.Module, headers: { path: text } }. spawn: () => a worker of worker.js,
// as { post(message), listen(f), stop() }. files: Map of path to bytes. settings: see commands.js; and
// `first`, the files to read before the others. progress: called with (units read, units, answer).
export function read({ assets, spawn, files, settings = {}, workers = 4, progress = () => {} }) {
  const commands = guess(files, settings, (x) => IN_SYSTEM.some((d) => d + x in assets.headers));
  const first = new Set(settings.first || []);
  const units = [...commands.units.filter((u) => first.has(u.file)), ...commands.units.filter((u) => !first.has(u.file))]
    .filter((_, i) => i % (settings.every || 1) === 0);                  // one out of N, for a trial
  const index = new Index(), open = { ...assets, project: settings.project || "", files: [...files] };
  const lost = [];
  let next = 0, read = 0, memory = 0;
  // The headers of the C++ library take a third of the time of a unit: the first worker precompiles those
  // that the project asks for, while the others begin to read. Not for a few units.
  const cxx = units.filter((u) => u.args.includes("-xc++"));
  let toPrecompile = settings.precompile !== false && cxx.length >= 8 && {
    text: commands.standard.filter((x) => "sys/c++/13/" + x in assets.headers).map((x) => `#include <${x}>\n`).join(""),
    args: cxx[0].args,
  };
  let precompiled = null;
  const pool = new Set();

  const done = new Promise((ok, no) => {
    const finish = () => { if (read === units.length) { for (const w of pool) w.stop(); ok(); } };
    const start = () => {
      const w = spawn();
      let rank = -1;                              // the unit being read
      let opened = false;
      let has = false;                            // the precompiled headers were given to it
      pool.add(w);
      const give = () => {
        rank = -1;
        if (toPrecompile) { w.post({ precompile: toPrecompile }); toPrecompile = null; has = true; return; }
        if (next === units.length) return;
        rank = next++;
        w.post({ rank, unit: units[rank], ...(precompiled && !has ? { take: precompiled } : {}) });
        has ||= !!precompiled;
      };
      const took = (answer) => { index.add(rank, answer); read++; progress(read, units.length, answer); };
      const died = (why) => {
        w.stop(); pool.delete(w);
        if (!opened) return no(new Error(why));
        if (rank >= 0) {                          // else it was precompiling: the units do without
          lost.push({ file: units[rank].file, why });
          took({ file: units[rank].file, errors: why });
        }
        if (next < units.length) start();
        finish();
      };
      w.listen((m) => {
        if (m.failed !== undefined) return died([m.failed, ...(m.errors || [])].join(" | "));
        if (m.precompiled !== undefined) precompiled = m.precompiled;
        else if (!m.ready) { memory = Math.max(memory, m.memory); took(JSON.parse(m.text)); }
        opened = true;
        give();
        finish();
      }, (e) => died(String((e && e.message) || e)));
      w.post({ open });
    };
    if (!units.length) return ok();
    for (let i = 0; i < Math.min(workers, units.length); i++) start();
  });
  return { commands, index, lost, done, memory: () => memory };
}

// The assets, in a page: the reader and the headers, from the folder of this file.
export async function assets(url = new URL("./", import.meta.url)) {
  const plain = async (name) => new Response((await fetch(new URL(name, url))).body.pipeThrough(new DecompressionStream("gzip")));
  const [wasm, headers] = await Promise.all([
    plain("reader.wasm.gz").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
    plain("headers.json.gz").then((r) => r.json()),
  ]);
  return { wasm, headers };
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

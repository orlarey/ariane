// The reader of one worker: clang in WebAssembly, the headers of the system, the files of the project.
//
// The files are given once, in the memory of the worker; a unit is then a request and an answer (JSON).
// The project is at /p, the headers of the system at /sys, those of clang at /clang/include.

const TARGET = ["-resource-dir", "/clang", "--target=x86_64-unknown-linux-gnu", "-nostdinc", "-nostdinc++"];
const OF_CXX = ["/sys/c++/13", "/sys/x86_64-linux-gnu/c++/13", "/sys/c++/13/backward"];
const OF_C = ["/clang/include", "/sys/x86_64-linux-gnu", "/sys"];
const system = (cxx) => [...TARGET, ...[...(cxx ? OF_CXX : []), ...OF_C].flatMap((d) => ["-isystem", d])];

// One instance of the reader. create: the default export of reader.js. wasm: the compiled
// WebAssembly.Module, shared by the workers. said: called with each line that clang writes when it stops.
export const start = (create, wasm, said) => create({
  instantiateWasm: (imports, done) => { WebAssembly.instantiate(wasm, imports).then((i) => done(i, wasm)); return {}; },
  print: () => {}, printErr: said,
});

// Call `f` with texts, as C strings.
function call(m, f, ...texts) {
  const at = texts.map((t) => { const n = m.lengthBytesUTF8(t) + 1, p = m._malloc(n); m.stringToUTF8(t, p, n); return p; });
  const r = f(...at);
  for (const p of at) m._free(p);
  return r;
}

// Ask the reader for one unit. request: as reader.cpp describes it. Returns the text of the answer.
export const ask = (m, request) => m.UTF8ToString(call(m, m._ariane_read, request));

// The reader of a worker, with its files in place.
// headers: { path: text }. files: [[path, bytes]].
export async function open({ create, wasm, headers, files }) {
  const errors = [];
  const m = await start(create, wasm, (s) => errors.push(s));
  const made = new Set();
  const write = (path, data) => {
    const d = path.slice(0, path.lastIndexOf("/"));
    if (!made.has(d)) { m.FS.mkdirTree(d); made.add(d); }
    m.FS.writeFile(path, data);
  };
  // The precompiled headers are checked against the dates of the files they come from: all at the same
  // date in all the workers.
  const header = (path, text) => { write(path, text); m.FS.utime(path, 1000, 1000); };
  for (const p in headers) header("/" + p, headers[p]);
  for (const [p, bytes] of files) write("/p/" + p, bytes);
  const PCH = "/sys/ariane.pch", OF_PCH = "/sys/ariane.hh";
  let precompiled = false;
  const request = (project, file, args, cxx) =>
    ["/p", project, file, ...args, ...system(cxx), "-fparse-all-comments", "-Wno-everything"].join("\n") + "\n";
  return {
    // unit: { file, args }, as commands.js gives it.
    read(project, unit) {
      const cxx = unit.args.includes("-xc++");
      return ask(m, request(project, "/p/" + unit.file, precompiled && cxx ? [...unit.args, "-include-pch", PCH] : unit.args, cxx));
    },
    // Precompile the headers that `text` includes, for units of these args: { text, bytes }, to give to
    // the other workers, or null when they cannot be read together.
    precompile({ text, args }) {
      header(OF_PCH, text);
      const args_ = args.map((a) => (a === "-xc++" ? "-xc++-header" : a));
      if (call(m, m._ariane_precompile, request("", OF_PCH, args_, true), PCH) !== 0) return null;
      precompiled = true;
      return { text, bytes: m.FS.readFile(PCH) };
    },
    take({ text, bytes }) { header(OF_PCH, text); write(PCH, bytes); precompiled = true; },
    memory: () => m.HEAPU8.length,
    errors,
  };
}

// One worker: it opens the reader once, then reads the units it is given, one at a time.
// The same file runs in a page (a module Worker) and in Node (worker_threads).
import create from "./reader.js";
import { open } from "./unit.js";

const port = typeof WorkerGlobalScope === "undefined" ? (await import("node:worker_threads")).parentPort : self;
const listen = (f) => (port.on ? port.on("message", f) : port.addEventListener("message", (e) => f(e.data)));

let reader = null, project = "";
listen(async (m) => {
  try {
    if (m.open) {
      project = m.open.project;
      reader = await open({ create, ...m.open });
      port.postMessage({ ready: true });
    } else if (m.precompile) {
      port.postMessage({ precompiled: reader.precompile(m.precompile) });
    } else {
      if (m.take) reader.take(m.take);
      port.postMessage({ rank: m.rank, text: reader.read(project, m.unit), memory: reader.memory() });
    }
  } catch (e) {
    // clang stopped in the middle of a unit: this instance is lost, another worker takes over.
    port.postMessage({ rank: m.rank, failed: String((e && e.message) || e), errors: reader ? reader.errors.splice(0) : [] });
  }
});

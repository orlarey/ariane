// One worker: it opens the reader once, then reads the units it is given, one at a time.
// The same file runs in a page (a module Worker) and in Node (worker_threads). It says { up } once it listens;
// what is sent to it before is lost in some browsers. In a page, it may then be given a channel, { port }, by which
// another worker speaks to it: it says { up } again there.
import create from "./reader.js";
import { open } from "./unit.js";

let port = typeof WorkerGlobalScope === "undefined" ? (await import("node:worker_threads")).parentPort : self;

let reader = null, project = "";
async function heard(m) {
  try {
    if (m.port) {
      port = m.port;
      port.onmessage = (e) => heard(e.data);
      port.postMessage({ up: true });
    } else if (m.open) {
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
}
if (port.on) port.on("message", heard); else port.addEventListener("message", (e) => heard(e.data));
port.postMessage({ up: true });

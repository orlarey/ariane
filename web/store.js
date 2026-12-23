// What the browser keeps, in IndexedDB. Nothing here is needed: what is missing is read or computed again,
// and a browser that keeps nothing (a private window) works the same, more slowly.
//
//   blobs      a file received, by the hash that git gives:        { bytes, project }
//   pieces     what the reader said of a file, by its hash:        { gz }
//   units      the answers for a unit, by its key:                 { list: [{ reads, unit }], project }
//   models     a model made, by all it depends on:                 { gz, report, project, at }
//   versions   the commit of a short one, by repository and hash:  { sha, date }
//   folders    a folder of the disk that the browser remembers:    { handle }

const STORES = ["blobs", "pieces", "units", "models", "versions", "folders"];
let opened = null;

function base() {
  opened ||= new Promise((ok) => {
    let r;
    try { r = indexedDB.open("ariane", 1); } catch (e) { ok(null); return; }
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
    r.onerror = r.onblocked = () => ok(null);
  });
  return opened;
}

// One transaction on one table; `otherwise` when the browser keeps nothing, or refuses.
async function on(table, mode, work, otherwise) {
  const db = await base();
  if (!db) return otherwise;
  return new Promise((ok) => {
    try {
      const t = db.transaction(table, mode), result = work(t.objectStore(table));
      t.oncomplete = () => ok(typeof result === "function" ? result() : result);
      t.onerror = t.onabort = () => ok(otherwise);
    } catch (e) { ok(otherwise); }
  });
}

export const get = (table, key) => on(table, "readonly", (s) => { const r = s.get(key); return () => r.result ?? null; }, null);
export const keys = (table) => on(table, "readonly", (s) => { const r = s.getAllKeys(); return () => r.result; }, []);
export const put = (table, entries) => on(table, "readwrite", (s) => { for (const [k, v] of entries) s.put(v, k); return true; }, false);
export const remove = (table, list) => on(table, "readwrite", (s) => { for (const k of list) s.delete(k); return true; }, false);

// Several records: Map of key to record, those that are there.
export const many = (table, list) => on(table, "readonly", (s) => {
  const rs = list.map((k) => [k, s.get(k)]);
  return () => new Map(rs.filter(([, r]) => r.result !== undefined).map(([k, r]) => [k, r.result]));
}, new Map());

// Every record of a table, one after the other: visit(key, record).
export const each = (table, visit) => on(table, "readonly", (s) => {
  s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { visit(c.key, c.value); c.continue(); } };
}, undefined);

const through = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then((b) => new Uint8Array(b));
export const pack = (value) => through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("gzip"));
export const unpack = async (gz) => JSON.parse(new TextDecoder().decode(await through(gz, new DecompressionStream("gzip"))));

// All that was kept of a project, forgotten; the pieces are, once no unit uses them (see sweep).
export async function forget(project) {
  for (const table of ["blobs", "units", "models"]) {
    const gone = [];
    await each(table, (k, r) => { if (r.project === project) gone.push(k); });
    await remove(table, gone);
  }
  await remove("folders", [project]);
  await sweep();
}
export async function sweep() {
  const used = new Set();
  await each("units", (_, r) => { for (const a of r.list) for (const [, facts, names] of a.unit.pieces || []) { used.add(facts); used.add(names); } });
  await remove("pieces", (await keys("pieces")).filter((k) => !used.has(k)));
}

// What is read of a TypeScript or JavaScript project, from the list of its files: its code, its pages, its
// packages, and where the name of a module leads. Nothing is installed: a library that is not in the project
// is not there.

import { matcher, normal } from "../cxx/commands.js";

export const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;
const TYPES = /\.d\.([\w-]+\.)?[mc]?ts$/i, PAGE = /\.html?$/i;

// What is not read unless the settings ask for it: the tests and the examples, what comes from elsewhere or from a
// build, what was made smaller for a browser, and the descriptions of types, which serve all the same to find the types.
const ASIDE = /(^|\/)(node_modules|bower_components|vendors?|third[_-]?party|dist|build|out|coverage|tests?|__tests__|__mocks__|e2e|examples?|bench(marks?)?)\/|(^|[/._-])(test|tests|spec|bench)\.[^/]*$|[.-]min\.[mc]?js$/i;
// Whatever the settings say: the libraries installed.
const NEVER = /(^|\/)(node_modules|bower_components)\//;

const text8 = new TextDecoder("utf-8", { ignoreBOM: true });
export const textOf = (bytes) => text8.decode(bytes || new Uint8Array(0));
const folder = (p) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// A file written by a tool, whatever its name: it ends by naming the map to its sources, or has a line that nobody would write.
const LONG = 5000;
const madeByTool = (text) => { if (/\/\/[#@]\s*sourceMappingURL=\S+\s*$/.test(text.slice(-2000))) return true; for (let a = 0, b; a < text.length; a = b + 1) { b = text.indexOf("\n", a); if (b < 0) b = text.length; if (b - a > LONG && !/^\s*(\/\/|\*|["'`]|(export\s+)?(const|let|var)\s+[\w$]+\s*=\s*["'`[{])/.test(text.slice(a, a + 200))) return true; } return false; };

// The scripts of a page, in their order: { from, to } the element, { a, b } its text, src, module, the comments of
// the page left out. Only what a browser runs: a type of data is not a script.
export function scriptsOf(html) {
  const bare = html.replace(/<!--[\s\S]*?-->/g, (x) => x.replace(/[^\n]/g, " ")), out = [];
  for (const m of bare.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const at = (name) => { const v = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))", "i").exec(m[1]); return v ? v[1] ?? v[2] ?? v[3] : null; };
    const type = (at("type") || "").trim().toLowerCase(), src = at("src");
    if (type && type !== "module" && !/^(text|application)\/(x-)?(java|ecma)script$/.test(type)) continue;
    const a = m.index + m[0].indexOf(">", 7 + m[1].length) + 1;
    out.push({ from: m.index, to: m.index + m[0].length, a, b: a + m[2].length, module: type === "module", src,
      at: src === null ? -1 : m.index + 7 + m[1].indexOf(src, m[1].search(/\ssrc\s*=|^src\s*=/i)) });
  }
  return out;
}

const parsed = (bytes) => { try { return JSON.parse(textOf(bytes).replace(/^\uFEFF/, "")); } catch (e) { return null; } };
// A JSON with comments and commas at the end of its lists, as tsconfig.json is written.
const relaxed = (bytes) => {
  const t = textOf(bytes).replace(/^\uFEFF/, "").replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (x) => (x[0] === '"' ? x : " ")).replace(/,(\s*[}\]])/g, "$1");
  try { return JSON.parse(t); } catch (e) { return null; }
};

// What the settings give to read: inside(path), in one of the folders asked for; put(path), put aside.
export function scope(settings) {
  const sources = (settings.sources || []).map((d) => d.replace(/^\.?\/+/, "").replace(/\/*$/, "/")).filter((d) => d !== "/");
  return { inside: (p) => !NEVER.test(p) && (!sources.length || sources.some((d) => p.startsWith(d))),
    put: settings.ecarter ? matcher(settings.ecarter) : (p) => ASIDE.test(p.slice(Math.max(0, ...sources.filter((d) => p.startsWith(d)).map((d) => d.length)))) };
}
export const isCode = (p) => CODE.test(p) && !TYPES.test(p);

// files: Map of path to bytes, or to null for a file that is there and not received yet. settings: { sources, ecarter }.
// Returns
//   code      the files whose code is read
//   types     the descriptions of types of the project: they are not read, but they give their types
//   pages     the pages, those that a visitor opens first at their head
//   aside     the files of code that are not read, and `made`, those that a tool wrote
//   wanted    the files to receive before asking again; when there are none, all the above is right
//   resolve   (name of a module, path of the file that names it) => a path of `code` or of `types`, or null
export function plan(files, settings = {}) {
  const { inside, put } = scope(settings), own = [...files.keys()].filter(inside).sort(compare);
  const wanted = [], there = (p) => { const b = files.get(p); if (b === null) wanted.push(p); return b || null; };

  const candidates = own.filter(isCode), kept = candidates.filter((p) => !put(p));
  const types = own.filter((p) => TYPES.test(p) && !ASIDE.test(p));
  const pages = own.filter((p) => PAGE.test(p) && !put(p));
  const manifests = [...files.keys()].filter((p) => /(^|\/)package\.json$/.test(p) && !NEVER.test(p)).sort(compare);
  const configs = [...files.keys()].filter((p) => /(^|\/)(tsconfig|jsconfig)\.json$/.test(p) && !NEVER.test(p)).sort(compare);
  for (const p of [...kept, ...types, ...pages, ...manifests, ...configs]) there(p);
  if (wanted.length) return { code: [], types: [], pages: [], aside: [], made: [], wanted, resolve: () => null };

  const made = kept.filter((p) => madeByTool(textOf(files.get(p)))), out = new Set(made), code = kept.filter((p) => !out.has(p));
  const known = new Set([...code, ...types]);

  // A path without its extension, or with the one it has once compiled, as the file of the project it means.
  const ENDS = ["", ".ts", ".tsx", ".mts", ".cts", ".d.ts", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.mts", "/index.d.ts", "/index.js", "/index.jsx", "/index.mjs", "/index.cjs"];
  function found(path) {
    if (path === null) return null;
    const x = /\.([mc]?)jsx?$/.exec(path), stem = x ? path.slice(0, x.index) : "";
    for (const e of ENDS) if (known.has(path + e)) return path + e;
    if (x) for (const e of ["." + x[1] + "ts", ".tsx", ".d." + x[1] + "ts"]) if (known.has(stem + e)) return stem + e;
    return null;
  }
  // The packages of the project itself: name -> { at: its folder, says: its package.json }.
  const packages = new Map();
  for (const p of manifests) { const says = parsed(files.get(p)); if (says && typeof says.name === "string" && !packages.has(says.name)) packages.set(says.name, { at: folder(p), says }); }
  // All the texts of a part of `exports`: what it may lead to, whatever the condition.
  const leaves = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(leaves) : []);
  // The source of what a package names: the file itself, or what it was built from.
  const source = (at, target) => {
    const p = normal(at + "/" + target);
    return found(p) || (p && found(p.replace(new RegExp("^(" + (at ? at.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/" : "") + ")(?:dist|lib|build|out)(?:/(?:esm|cjs|types))?/"), "$1src/").replace(/\.d\.([mc]?)ts$/, ".$1js"))) || null;
  };
  function inPackage(name) {
    const parts = name.split("/"), n = name.startsWith("@") ? 2 : 1, pack = packages.get(parts.slice(0, n).join("/"));
    if (!pack) return null;
    const { at, says } = pack, sub = parts.slice(n).join("/"), exports = says.exports;
    const listed = exports && typeof exports === "object" && Object.keys(exports).some((k) => k.startsWith("."));
    const targets = sub ? (listed ? leaves(exports["./" + sub]) : []) : [...leaves(listed ? exports["."] : exports), says.module, says.main, says.types].filter((x) => typeof x === "string");
    for (const t of targets) { const f = source(at, t); if (f) return f; }
    for (const t of sub ? [sub, "src/" + sub] : ["src/index", "index"]) { const f = found(normal(at + "/" + t)); if (f) return f; }
    return null;
  }
  // The names that a tsconfig.json gives to folders (paths, baseUrl), for the files under it, the nearest first.
  const maps = configs.map((p) => ({ at: folder(p), options: (relaxed(files.get(p)) || {}).compilerOptions || {} })).filter((c) => c.options.paths || c.options.baseUrl).sort((a, b) => b.at.length - a.at.length);
  function mapped(name, from) {
    for (const { at, options } of maps) {
      if (at && !from.startsWith(at + "/")) continue;
      const base = at + "/" + (options.baseUrl || ".");
      for (const [pattern, targets] of Object.entries(options.paths || {})) {
        const star = pattern.indexOf("*"), head = star < 0 ? pattern : pattern.slice(0, star), tail = star < 0 ? "" : pattern.slice(star + 1);
        if (star < 0 ? name !== pattern : !(name.startsWith(head) && name.endsWith(tail) && name.length >= head.length + tail.length)) continue;
        for (const t of [].concat(targets)) { const f = found(normal(base + "/" + String(t).replace("*", name.slice(head.length, name.length - tail.length)))); if (f) return f; }
      }
      if (options.baseUrl) { const f = found(normal(base + "/" + name)); if (f) return f; }
    }
    return null;
  }
  const roots = [...new Set(["", ...manifests.map(folder), ...pages.map(folder)])];
  // What a module names. What follows a `?` is for the server or the tool that builds: it is still the same file.
  function resolve(name, from) {
    const n = name.replace(/[?#].*$/, "");
    if (!n || /^[a-z][a-z0-9+.-]*:/i.test(n)) return null;
    if (/^\.\.?(\/|$)/.test(n)) return found(normal(folder(from) + "/" + n));
    if (n.startsWith("/")) {                                               // from the root of the site: the folder of a page, or of a package
      for (const r of roots.slice().sort((a, b) => from.startsWith(b + "/") - from.startsWith(a + "/") || a.length - b.length)) { const f = found(normal(r + n)) || found(normal(r + "/public" + n)); if (f) return f; }
      return null;
    }
    return inPackage(n) || mapped(n, from);
  }

  const rank = (p) => p.split("/").length * 2 + (/(^|\/)index\.html?$/i.test(p) ? 0 : 1);
  return { code, types, pages: pages.sort((a, b) => rank(a) - rank(b) || compare(a, b)), aside: candidates.filter((p) => put(p)), made, wanted, resolve };
}

// The compile commands of a C or C++ project, from its files alone: no CMake, no configure.
//
// clang needs one command per unit: the folders of its headers, the language, the macros the build
// defines. The units and the folders are read in the files. The macros cannot be: the ones the
// project tests and never defines are listed, for the reader of the project to choose.
//
// It also says what the reading of a file depends on (its print): two versions of a project that give
// the same prints to the files of a unit give the same answer for it.

export const SOURCE = /\.(c|cc|cpp|cxx|c\+\+)$/i;
export const HEADER = /\.(h|hh|hpp|hxx|h\+\+|inc|inl|ipp|tcc|def)$/i;

// What is not read unless the settings ask for it: the tests and the examples, by a word of their name;
// what comes from elsewhere or from a build, by the whole name of its folder.
const ASIDE = /(^|[/_-])(tests?|unittests?|perftests?|bench|benchmarks?|examples?)([/_.-]|$)|(^|\/)(third[_-]?party|vendor|node_modules|build)\//i;

const latin1 = new TextDecoder("latin1");
const base = (p) => p.slice(p.lastIndexOf("/") + 1);
const folder = (p) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A path without its `.` and `..`; null when it leaves the project.
export function normal(p) {
  const out = [];
  for (const s of p.split("/")) {
    if (s === "..") { if (!out.length) return null; out.pop(); }
    else if (s && s !== ".") out.push(s);
  }
  return out.join("/");
}

const ranked = (counts) => [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i).split("/").length; };

// Does a path match one of these patterns? `name/` is a folder anywhere, `a/b/` or `/a/` one from the root;
// else a name, or a path from the root when it has a `/`, where * stands for any letters but `/`.
export function matcher(patterns) {
  const one = (p) => {
    const rooted = p.replace(/\/$/, "").includes("/"), text = escaped(p.replace(/^\//, "")).replace(/\\\*/g, "[^/]*");
    return (rooted ? "^" : "(^|/)") + text + (p.endsWith("/") ? "" : "$");
  };
  const r = patterns.length ? new RegExp(patterns.map(one).join("|")) : null;
  return (path) => !!r && r.test(path);
}

// What the settings give to read: inside(path), in one of the folders asked for; put(path), put aside.
export function scope(settings) {
  const sources = (settings.sources || []).map((d) => d.replace(/^\/|\/$/g, "") + "/").filter((d) => d !== "/");
  return { inside: (p) => !sources.length || sources.some((d) => p.startsWith(d)),
    put: settings.aside ? matcher(settings.aside) : (p) => ASIDE.test(p.slice(Math.max(0, ...sources.filter((d) => p.startsWith(d)).map((d) => d.length)))) };
}

// What a file asks of the others: its includes ([mark, name], the mark `"` or `<`, with a `?` when it only
// asks whether the header is there), the macros it tests (with how many times), those it defines (with their
// texts), and those that an include has in place of a name.
export function scan(text) {
  const includes = [], tested = new Map(), defined = new Map(), computed = [];
  for (const m of text.matchAll(/^[ \t]*#[ \t]*(include|include_next|import|if|ifdef|ifndef|elif|define)\b[ \t]*(.*)/gm)) {
    const [, word, rest] = m;
    if (word === "define") {
      const d = /^(\w+)[ \t]*(.*)/.exec(rest);
      if (d) (defined.get(d[1]) || defined.set(d[1], []).get(d[1])).push(d[2]);
      continue;
    }
    if (/^if|^elif/.test(word)) {
      for (const h of rest.matchAll(/__has_include(?:_next)?\s*\(\s*([<"])([^>"]+)[>"]/g)) includes.push([h[1] + "?", h[2]]);
      for (const w of new Set(rest.replace(/\/\/.*|\/\*.*?(\*\/|$)|"[^"]*"|'[^']*'/g, "").match(/\b[A-Za-z_]\w*/g) || []))
        if (!/^(defined|__has_\w+|and|or|not|true|false)$/.test(w)) tested.set(w, (tested.get(w) || 0) + 1);
      continue;
    }
    const q = /^([<"])([^>"]+)[>"]/.exec(rest);
    if (q) includes.push([q[1], q[2]]); else { const w = /^[A-Za-z_]\w*/.exec(rest); if (w) computed.push(w[0]); }
  }
  return { includes, tested, defined, computed };
}

// files: Map of path (relative to the root) to bytes, or to null for a file that is there and not received
// yet. settings: { sources: [folder], aside: [pattern], definitions: [NAME or NAME=VALUE], standard }.
// system: says whether a name is a header of the system. Returns
//   units     [{ file, args }], the args without the headers of the system, which the reader adds
//   aside     the sources that are not read (tests, examples, what comes from elsewhere)
//   standard  the headers of the system that it asks for, the most asked first
//   missing   the headers that neither the project nor the system has
//   macros    what the project tests and never defines: { project: [{ name, tests }], system: [name] }
//   wanted    the files to receive before the answer is whole: ask again with them
//   resolve   (file, mark, name): the file of the project that this include leads to, or ""
//   scans     path -> scan, of the files seen; given back at the next call, they are not read again
export function guess(files, settings = {}, system = () => false, scans = new Map()) {
  const { inside, put } = scope(settings);
  const paths = [...files.keys()].filter((p) => SOURCE.test(p) || HEADER.test(p)).sort();
  const known = new Set(paths);
  const byName = new Map();
  for (const p of paths) (byName.get(base(p)) || byName.set(base(p), []).get(base(p))).push(p);

  const own = paths.filter(inside);
  let units = own.filter((p) => SOURCE.test(p) && !put(p));
  // A library made of headers has no unit: its headers are read as units.
  if (!units.length) units = own.filter((p) => !put(p));

  const wanted = [];
  // The folders: D is one when D/x is a file of the project, for some #include of x that the folder of
  // the including file does not answer. Where several files answer, the one nearest to who asks. A folder
  // that only "x" asks for is given to "x" only: it must not hide a header of the system from <x>.
  const folders = new Map(), missing = new Map(), standard = new Map(), tested = new Map(), defined = new Set();
  const add = (count, x, n = 1) => count.set(x, (count.get(x) || 0) + n);
  const todo = own.filter((p) => !put(p)), seen = new Set(todo);
  while (todo.length) {
    const p = todo.pop(), bytes = files.get(p);
    if (!bytes) { wanted.push(p); continue; }
    const s = scans.get(p) || scan(latin1.decode(bytes));
    scans.set(p, s);
    for (const d of s.defined.keys()) defined.add(d);
    for (const [w, n] of s.tested) add(tested, w, n);
    for (const [mark, name] of s.includes) {
      if (mark.endsWith("?")) continue;
      const near = mark === '"' ? normal(folder(p) + "/" + name) : null;
      let hit = near !== null && known.has(near) ? near : null;
      if (!hit) {
        const x = normal(name);
        if (!x) continue;
        let all = (byName.get(base(x)) || []).filter((c) => c === x || c.endsWith("/" + x));
        const mine = all.filter(inside);
        if (mark === "<" && (!mine.length || system(x))) {   // a header of the system or of a library
          add(system(x) ? standard : missing, x);
          continue;
        }
        if (mine.length) all = mine;
        if (!all.length) { if (!system(x)) add(missing, x); continue; }
        hit = all.reduce((a, b) => (common(b, p) > common(a, p) ? b : a));
        const d = hit.slice(0, hit.length - x.length).replace(/\/$/, "");
        const f = folders.get(d) || folders.set(d, { asked: 0, angle: false }).get(d);
        f.asked++;
        f.angle ||= mark === "<";
      }
      if (!seen.has(hit)) { seen.add(hit); todo.push(hit); }
    }
  }
  const dirs = [...folders].sort((a, b) => b[1].asked - a[1].asked || (a[0] < b[0] ? -1 : 1));
  const flags = [...(settings.definitions || []).map((d) => "-D" + d),
    ...dirs.flatMap(([d, f]) => (f.angle ? ["-I/p/" + d] : ["-iquote", "/p/" + d]))];
  const free = ranked(tested).filter(([w]) => !defined.has(w));
  // The names that begin with _ and a capital, or __, belong to the compiler and the system (the
  // standard reserves them): apart.
  const reserved = ([w]) => /^_[_A-Z]/.test(w);

  // As clang does it: "x" beside the file, then in the folders of "x", then in those of <x>.
  const quoted = dirs.filter(([, f]) => !f.angle).map(([d]) => d), angled = dirs.filter(([, f]) => f.angle).map(([d]) => d);
  const resolve = (file, mark, name) => {
    for (const d of mark[0] === '"' ? [folder(file), ...quoted, ...angled] : angled) {
      const p = normal(d + "/" + name);
      if (p !== null && known.has(p)) return p;
    }
    return "";
  };
  return {
    units: units.map((file) => ({ file, args: [...language(file, settings), ...flags] })),
    aside: own.filter((p) => SOURCE.test(p) && put(p)),
    standard: ranked(standard).map(([x]) => x),
    missing: ranked(missing).map(([x]) => x),
    macros: { project: free.filter((m) => !reserved(m)).map(([w, n]) => ({ name: w, tests: n })), system: free.filter(reserved).map(([w]) => w) },
    wanted, resolve, scans,
  };
}

const language = (file, settings) => (/\.c$/i.test(file) ? [] : ["-xc++", "-std=" + (settings.standard || "gnu++20")]);

export const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
const sha1 = async (bytes) => hex(await crypto.subtle.digest("SHA-1", bytes));

// The hash that git gives to a file.
export async function blob(bytes) {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`), all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  return sha1(all);
}

// What the reading of each file depends on: its content, where its includes lead, the definitions it names.
// shas: Map of path to the hash that git gives; what it lacks is computed. commands: what guess says.
// headers: the headers of the system. Returns { prints: Map of path to print, common }: `common` is what
// all the units depend on, the definitions that the headers of the system name.
export async function prints(files, shas, commands, settings = {}, headers = {}) {
  const chosen = new Map((settings.definitions || []).map((d) => [d.split("=")[0], d]));
  const naming = chosen.size ? new RegExp("\\b(" + [...chosen.keys()].map(escaped).join("|") + ")\\b", "g") : null;
  const named = (text) => (naming ? [...new Set(text.match(naming) || [])].sort().map((n) => chosen.get(n)) : []);
  const all = new Set();
  if (naming) for (const h in headers) for (const d of named(headers[h])) all.add(d);
  const out = new Map(), utf8 = new TextEncoder();
  // An include whose name is a macro leads where the texts of the macro say; it can lead anywhere when one
  // of them is not the name of a header, and nowhere when nothing defines it.
  const tree = [...files.keys()].sort().join("\n"), defined = new Map();
  for (const s of commands.scans.values()) for (const [n, l] of s.defined) defined.set(n, [...(defined.get(n) || []), ...l]);
  const computed = (p, n) => [...(defined.get(n) || []), ...(chosen.has(n) ? [chosen.get(n).slice(n.length + 1)] : [])].map((text) => {
    const q = /^([<"])([^>"]+)[>"]\s*(\/[/*].*)?$/.exec(text);
    return q ? n + "=" + q[1] + q[2] + "=" + commands.resolve(p, q[1], q[2]) : tree;
  });
  await Promise.all([...files].map(async ([p, bytes]) => {
    if (!bytes) return;
    const text = latin1.decode(bytes), s = commands.scans.get(p) || scan(text);
    const leads = [...new Set([...s.includes.map(([mark, x]) => mark + x + "=" + commands.resolve(p, mark, x)),
      ...s.computed.flatMap((n) => computed(p, n))])].sort();
    const content = shas.get(p) || await blob(bytes);
    out.set(p, await sha1(utf8.encode([content, ...leads, "", ...named(text)].join("\n"))));
  }));
  return { prints: out, common: [...all].sort().join(" ") };
}

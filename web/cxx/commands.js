// The compile commands of a C or C++ project, from its files alone: no CMake, no configure.
//
// clang needs one command per unit: the folders of its headers, the language, the macros the build
// defines. The units and the folders are read in the files. The macros cannot be: the ones the
// project tests and never defines are listed, for the reader of the project to choose.

export const SOURCE = /\.(c|cc|cpp|cxx|c\+\+)$/i;
export const HEADER = /\.(h|hh|hpp|hxx|h\+\+|inc|inl|ipp|tcc|def)$/i;

// What is not read unless the settings ask for it: the tests and the examples, by a word of their name;
// what comes from elsewhere or from a build, by the whole name of its folder.
const ASIDE = /(^|[/_-])(tests?|unittests?|benchmarks?|examples?)([/_.-]|$)|(^|\/)(third[_-]?party|vendor|node_modules|build)\//i;

const latin1 = new TextDecoder("latin1");
const base = (p) => p.slice(p.lastIndexOf("/") + 1);
const folder = (p) => p.slice(0, Math.max(0, p.lastIndexOf("/")));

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

// files: Map of path (relative to the root) to bytes. settings: { project, definitions, standard, all }.
// system: says whether a name is a header of the system. Returns
//   units     [{ file, args }], the args without the headers of the system, which the reader adds
//   aside     the sources that are not read (tests, examples, what comes from elsewhere)
//   standard  the headers of the system that it asks for, the most asked first
//   missing   the headers that neither the project nor the system has
//   macros    what the project tests and never defines: { project: [{ name, tests }], system: [name] }
export function guess(files, settings = {}, system = () => false) {
  const project = settings.project || "";
  const inside = (p) => p.startsWith(project);
  const paths = [...files.keys()].filter((p) => SOURCE.test(p) || HEADER.test(p)).sort();
  const known = new Set(paths);
  const byName = new Map();
  for (const p of paths) (byName.get(base(p)) || byName.set(base(p), []).get(base(p))).push(p);

  const kept = (p) => settings.all || !ASIDE.test(p.slice(project.length));
  const sources = paths.filter((p) => inside(p) && SOURCE.test(p));
  let units = sources.filter(kept);
  // A library made of headers has no unit: its headers are read as units.
  const headersOnly = !units.length;
  if (headersOnly) units = paths.filter((p) => inside(p) && kept(p));

  // The folders: D is one when D/x is a file of the project, for some #include of x that the folder of
  // the including file does not answer. Where several files answer, the one nearest to who asks. A folder
  // that only "x" asks for is given to "x" only: it must not hide a header of the system from <x>.
  const folders = new Map(), missing = new Map(), standard = new Map(), tested = new Map(), defined = new Set();
  const todo = paths.filter(inside), seen = new Set(todo);
  while (todo.length) {
    const p = todo.pop(), text = latin1.decode(files.get(p));
    for (const m of text.matchAll(/^[ \t]*#[ \t]*(include|include_next|import|if|ifdef|ifndef|elif|define)\b[ \t]*(.*)/gm)) {
      const [, word, rest] = m;
      if (word === "define") { const d = /^\w+/.exec(rest); if (d) defined.add(d[0]); continue; }
      if (!word.startsWith("i") || /^if/.test(word) || word === "elif") {
        for (const w of new Set(rest.replace(/\/\/.*|\/\*.*?(\*\/|$)|"[^"]*"|'[^']*'/g, "").match(/\b[A-Za-z_]\w*/g) || []))
          if (!/^(defined|__has_\w+|and|or|not|true|false)$/.test(w)) tested.set(w, (tested.get(w) || 0) + 1);
        continue;
      }
      const q = /^([<"])([^>"]+)[>"]/.exec(rest);
      if (!q) continue;
      const near = q[1] === '"' ? normal(folder(p) + "/" + q[2]) : null;
      let hit = near !== null && known.has(near) ? near : null;
      if (!hit) {
        const x = normal(q[2]);
        if (!x) continue;
        let all = (byName.get(base(x)) || []).filter((c) => c === x || c.endsWith("/" + x));
        const own = all.filter(inside);
        if (q[1] === "<" && (!own.length || system(x))) {   // a header of the system or of a library
          const count = system(x) ? standard : missing;
          count.set(x, (count.get(x) || 0) + 1);
          continue;
        }
        if (own.length) all = own;
        if (!all.length) { if (!system(x)) missing.set(x, (missing.get(x) || 0) + 1); continue; }
        hit = all.reduce((a, b) => (common(b, p) > common(a, p) ? b : a));
        const d = hit.slice(0, hit.length - x.length).replace(/\/$/, "");
        const f = folders.get(d) || folders.set(d, { asked: 0, angle: false }).get(d);
        f.asked++;
        f.angle ||= q[1] === "<";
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
  return {
    units: units.map((file) => ({ file, args: [...(/\.c$/i.test(file) ? [] : ["-xc++", "-std=" + (settings.standard || "gnu++20")]), ...flags] })),
    aside: sources.filter((p) => !kept(p)),
    standard: ranked(standard).map(([x]) => x),
    missing: ranked(missing).map(([x]) => x),
    macros: { project: free.filter((m) => !reserved(m)).map(([w, n]) => ({ name: w, tests: n })), system: free.filter(reserved).map(([w]) => w) },
  };
}

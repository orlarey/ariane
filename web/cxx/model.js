// The model of a project (what the table shows), from its index (ariane-code/2): the one of the C++ reader, or the one of
// the TypeScript reader (../ts/read.js), which says a few things more; they are marked below, and change nothing for C++.
//
// For C++, the rules of extract/codemodel.py, in the page; tests/model.py judges that both give the same model.
// Two differences, asked for by the caller: several points of departure, and `whole`, which keeps
// every text of the project and not only what the walk and its names reach. A function that the walk
// does not reach is then in the model all the same, marked as such (o: 1).

// A pourquoi says what a function is for: at least this many words. A banner such as "// accessors"
// names a group, not a purpose.
const POURQUOI_MIN_WORDS = 3;
const hasPourquoi = (text) => (text.match(/[A-Za-z]{2,}/g) || []).length >= POURQUOI_MIN_WORDS;

const count = (text, a, b) => { let n = 0; for (let i = text.indexOf("\n", a); i >= 0 && i < b; i = text.indexOf("\n", i + 1)) n++; return n; };

// ---- the comments --------------------------------------------------------------------------------

// A block of comment: one /* */, or a run of // lines.
const COMMENT_BLOCK = /\/\*.*?\*\/|\/\/[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/gs;

// The text of a block of comment, without its markers and decorations.
function cleanBlock(raw) {
  const lines = raw.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/).map((line) => {
    const s = line.trim().replace(/^\/\*+!?|\*+\/$/g, "").trim().replace(/^(\/\/\/?!?<?|\*+)\s?/, "");
    return /^[-=*_#~/ ]*$/.test(s) ? "" : s.trimEnd();
  });
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.filter((s, i) => s || lines[i - 1]).join("\n");             // at most one empty line in a row
}

// The text of the last block of a comment that has one, and the number of lines before it. libclang
// gives as one the blocks that follow each other above a declaration; its own is the one that touches it.
function lastBlock(raw) {
  const blocks = [...raw.matchAll(COMMENT_BLOCK)].map((b) => [cleanBlock(b[0]), count(raw, 0, b.index)]);
  return (blocks.length ? blocks : [[cleanBlock(raw), 0]]).reverse().find((b) => b[0]) || ["", 0];
}

// What may hold the markers of a comment without being one (strings, characters), and comments.
const LEXEME = /R"(\w*)\(.*?\)\1"|"(?:\\.|[^"\\\n])*"|(?<!\d)'(?:\\.|[^'\\\n])*'|\/\*.*?\*\/|\/\/[^\n]*/gs;
const REST_OF_LINE = /[ \t\r]*\n/y;

// The comments of a file, by the number of a line: those that stand on lines of their own, just above
// it, and those that begin at its end. As for libclang, comments with no empty line between them are
// one; one that begins at the end of a line of code goes on with those that begin at the same column,
// the others are for what comes next.
function commentsOf(text) {
  const column = (at) => at - (at ? text.lastIndexOf("\n", at - 1) : -1);
  const above = new Map(), beside = new Map();
  let line = 1, end = null, start = 0, own = 0;
  for (const x of text.matchAll(LEXEME)) {
    if (!/^\/[*/]/.test(x[0])) continue;
    const a = x.index, b = a + x[0].length, lines = end === null ? 0 : count(text, end, a);
    if (end === null || text.slice(end, a).trim() || lines > 1 || (own && lines && column(a) !== column(start))) {
      start = a;
      own = text.slice(a - column(a) + 1, a).trim() ? line + count(text, end || 0, a) : 0;
    }
    line += count(text, end || 0, b);
    end = b;
    REST_OF_LINE.lastIndex = b;
    if (REST_OF_LINE.test(text)) {
      if (own) beside.set(own, text.slice(start, b)); else above.set(line + 1, text.slice(start, b));
    }
  }
  return { above, beside };
}

// Whether a text has every word of another one, in the same order.
function holds(text, other) {
  const words = (t) => t.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [], all = words(text);
  let i = 0;
  return words(other).every((w) => { while (i < all.length && all[i] !== w) i++; return i++ < all.length; });
}

// What is shown of the comment that touches a definition and of the one that libclang gives, which may
// be the one of another declaration (a prototype): both, the one of the definition first; only one when
// it holds the other, or when the other is only a title.
function commentsShown(own, other) {
  if (!own || !other) return [own || other, ""];
  if (!hasPourquoi(own) || !hasPourquoi(other)) return [hasPourquoi(own) || !hasPourquoi(other) ? own : other, ""];
  if (holds(own, other)) return [own, ""];
  return holds(other, own) ? [other, ""] : [own, other];
}

// ---- the branches that the compilation did not keep ------------------------------------------------

const CONDITIONAL = /^[ \t]*(#[ \t]*(if|ifdef|ifndef|elif|elifdef|elifndef|else|endif)\b(?:\\\r?\n|[^\n])*)/gm;

// For each line of a text with an #if, an #elif or an #else: the directives that lead there, each [line, its text without
// comments], from the #if to that one.
function directivesOf(text) {
  const bare = text.replace(LEXEME, (x) => (/^\/[*/]/.test(x) || x.includes("\n") ? x.replace(/[^\n]/g, " ") : x));
  const at = new Map(), open = [];
  let line = 1, end = 0;
  for (const m of bare.matchAll(CONDITIONAL)) {
    line += count(bare, end, m.index);
    end = m.index;
    if (m[2] === "endif") { open.pop(); continue; }
    const said = [line, m[1].replace(/\\\r?\n/g, " ").replace(/\s+/g, " ").replace(/^# /, "#").trim()];
    if (m[2].startsWith("if")) open.push([said]);
    else if (open.length) open.push([...open.pop(), said]);
    else continue;
    at.set(line, open[open.length - 1]);
  }
  return at;
}

// The ranges that clang skipped, cut at the #elif and the #else of the same #if, each with the directives that lead to it.
function branches(ranges, at) {
  const out = [];
  for (const [a, b] of ranges) {
    const first = (at.get(a) || [[0]])[0][0], cuts = [a];
    if (first) for (const [l, chain] of at) if (l > a && l < b && chain[0][0] === first) cuts.push(l);
    cuts.sort((x, y) => x - y).forEach((l, i) => { const next = cuts[i + 1] || b; if (next > l + 1) out.push([l, next, at.get(l) || []]); });
  }
  return out;
}

// ---- the calls -----------------------------------------------------------------------------------

// For each method, the methods that override it, directly or not.
function overridersOf(functions) {
  const direct = new Map(), closure = new Map();
  for (const u in functions) for (const o of functions[u].overrides || []) (direct.get(o) || direct.set(o, []).get(o)).push(u);
  for (const m of direct.keys()) {
    const seen = new Set([m]), stack = [m], out = [];
    while (stack.length) for (const y of direct.get(stack.pop()) || []) if (!seen.has(y)) { seen.add(y); out.push(y); stack.push(y); }
    closure.set(m, out);
  }
  return closure;
}

// ---- the texts -----------------------------------------------------------------------------------

// The files of the project: their lines, and the columns of libclang (in bytes) as columns of a text. With utf16, the
// columns of the index are those of the text already.
class Sources {
  constructor(files, utf16) { this.files = files; this.utf16 = utf16; this.known = new Map(); }
  get(path) {
    let f = this.known.get(path);
    if (f) return f;
    const bytes = this.files.get(path) || new Uint8Array(0), text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    f = { bytes, text, lines: text.split("\n"), plain: bytes.every((b) => b < 128), starts: null, comments: null };
    this.known.set(path, f);
    return f;
  }
  // The column, from 0, of a character of the text, from the one of its first byte, from 1.
  column(path, line, col) {
    if (this.utf16) return col - 1;
    const f = this.get(path);
    if (f.plain) return col - 1;
    if (!f.starts) { f.starts = [0]; f.bytes.forEach((b, i) => { if (b === 10) f.starts.push(i + 1); }); }
    const at = f.starts[line - 1];
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(f.bytes.subarray(at, at + col - 1)).length;
  }
  // The comment that touches the lines of a definition, or nothing: just above them, or for a variable,
  // and before that, at their end.
  touching(path, first, last, variable) {
    const f = this.get(path);
    f.comments ||= commentsOf(f.text);
    return (variable && f.comments.beside.get(last)) || f.comments.above.get(first) || "";
  }
}

// The kinds of the names, as the model numbers them: a field, a global variable, a class, a function, a
// method declared without a body, a typedef, an enumeration, one of its constants, a macro, a local
// variable or parameter; and in TypeScript, a property that a text writes without a class to declare it.
const KINDS = { m: 0, v: 1, c: 2, f: 3, g: 4, t: 5, e: 6, k: 7, x: 8, l: 9, p: 10 };
const IDENT = /~?[A-Za-z_][A-Za-z_0-9]*/y;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// The place of the first item of a sorted list that is at least x.
function lowest(list, x) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < x) lo = mid + 1; else hi = mid; }
  return lo;
}

// index: ariane-code/2. files: Map of path to bytes. options:
//   entries         the keys of the functions the walk starts from, the first one first
//   infrastructure  the beginnings of the paths whose functions are not steps
//   whole           keep every text of the project
//   source          what to say of the project, copied in the model
export function model(index, files, { entries, infrastructure = [], whole = false, source = {} }) {
  const functions = index.functions, overriders = overridersOf(functions), usrs = index.usrs, indexNames = index.names;
  const tables = { f: functions, c: index.classes, t: index.typedefs, e: index.enums, v: index.variables, x: index.macros };
  const has = (table, u) => Object.prototype.hasOwnProperty.call(tables[table], u);
  const isInfra = (f) => infrastructure.some((p) => f.file.startsWith(p));
  const typescript = index.language === "typescript", sources = new Sources(files, index.columns === "utf16");

  // The functions a step may run: its callee, if it has a body, and the overriders of a virtual callee
  // (a pure virtual method has no body, only overriders). A step of TypeScript may have several callees.
  const targetsOf = (t, virtual) => [...(t && has("f", t) ? [t] : []), ...((t && virtual && overriders.get(t)) || [])];
  const targets = (s) => (s.targets ? [...new Set(s.targets.flatMap((t) => targetsOf(t, s.virtual)))] : targetsOf(s.target, s.virtual));

  const kept = new Set(entries), walk = [...entries], waiting = new Map();
  for (let i = 0; i < walk.length; i++) {
    const go = (t) => { if (!kept.has(t) && !isInfra(functions[t])) { kept.add(t); walk.push(t); } };
    for (const s of functions[walk[i]].steps) {
      for (const t of targets(s)) {
        // In TypeScript, what redefines a method is a candidate from the time when its module is loaded.
        const home = functions[t].home;
        if (home === undefined || !s.virtual || kept.has(home) || (s.targets || [s.target]).includes(t)) go(t);
        else (waiting.get(home) || waiting.set(home, []).get(home)).push(t);
      }
    }
    (functions[walk[i]].loads || []).forEach(go);                            // what a text makes run without a step
    if (waiting.has(walk[i])) { waiting.get(walk[i]).forEach(go); waiting.delete(walk[i]); }
  }
  const mayRun = (s) => { const all = targets(s); return typescript && s.virtual ? all.filter((t) => kept.has(t) || (s.targets || [s.target]).includes(t)) : all; };

  // What holds a field, a method declared without a body, a constant.
  const fieldOwner = new Map(), fieldRec = new Map(), methodOwner = new Map(), constOwner = new Map();
  for (const c in index.classes) {
    for (const fd of index.classes[c].fields || []) { fieldOwner.set(fd.usr, c); fieldRec.set(fd.usr, fd); }
    for (const md of index.classes[c].methods || []) if (!has("f", md.usr) && !methodOwner.has(md.usr)) methodOwner.set(md.usr, [c, md]);
  }
  for (const e in index.enums) for (const k of index.enums[e].constants || []) constOwner.set(k.usr, [e, k]);

  // The text a name leads to, as [table, key]: a body, the declaration of a class (for a field, a method
  // without a body), of an enumeration (for a constant), of a typedef, a global variable, a macro. Null
  // for what the index does not hold.
  function definition(kind, key) {
    const u = usrs[key];
    if (kind === "f") return has("f", u) ? ["f", u] : methodOwner.has(u) ? ["c", methodOwner.get(u)[0]] : null;
    if (kind === "m") return fieldOwner.has(u) ? ["c", fieldOwner.get(u)] : null;
    if (kind === "k") return constOwner.has(u) ? ["e", constOwner.get(u)[0]] : null;
    if (kind === "p") return index.properties[u].holder;
    return kind in tables && has(kind, u) ? [kind, u] : null;
  }

  const nameLines = new Map();
  function namesIn(path, first, last) {
    const rs = indexNames[path];
    if (!rs) return [];
    if (!nameLines.has(path)) nameLines.set(path, rs.map((r) => r[0]));
    const lines = nameLines.get(path);
    return rs.slice(lowest(lines, first), lowest(lines, last + 1));
  }
  const place = (table, u) => { const r = tables[table][u]; return [r.file, r.line, r.end ?? r.line]; };

  // A local named in a text nested in the body that declares it (a class declared in a body, a method of
  // that class): the innermost function whose text holds both its declaration and the name.
  const spansOf = new Map();
  for (const u in functions) { const f = functions[u]; (spansOf.get(f.file) || spansOf.set(f.file, []).get(f.file)).push([f.line, f.end, u]); }
  function enclosing(path, a, b) {
    let best = null;
    for (const s of spansOf.get(path) || []) {
      if (s[0] <= Math.min(a, b) && Math.max(a, b) <= s[1] && (!best || s[1] - s[0] < best[1] - best[0])) best = s;
    }
    return best && best[2];
  }

  // The model is closed under the names: every text named in a text of the model is in it; and with a
  // body, its class and the functions its calls may run.
  const texts = Object.fromEntries(Object.keys(tables).map((t) => [t, new Set()])), queue = [];
  const need = (table, u) => { if (!texts[table].has(u)) { texts[table].add(u); queue.push([table, u]); } };
  if (whole) for (const t in tables) for (const u in tables[t]) need(t, u);
  for (const u of kept) need("f", u);
  for (let i = 0; i < queue.length; i++) {
    const [table, u] = queue[i], [path, first, last] = place(table, u);
    if (!whole) {
      for (const r of namesIn(path, first, last)) {
        if (r[2] === "l") {
          const w = first <= r[3] && r[3] <= last ? null : enclosing(path, r[3], r[0]);
          if (w !== null) need("f", w);
          continue;
        }
        const d = definition(r[2], r[3]);
        if (d) need(d[0], d[1]);
      }
    }
    if (table === "f") {
      const f = functions[u];
      if (f.class && has("c", f.class)) need("c", f.class);
      for (const s of f.steps) for (const t of mayRun(s)) if (!isInfra(functions[t])) need("f", t);
      for (const t of f.loads || []) need("f", t);
    } else if (table === "c") for (const b of index.classes[u].bases) if (has("c", b)) need("c", b);
  }

  const paths = [], pathNumber = new Map();
  const fileNo = (path) => { if (!pathNumber.has(path)) { pathNumber.set(path, paths.length); paths.push(path); } return pathNumber.get(path); };

  // The functions: those of the walk first, then the others.
  const byPlace = (a, b) => compare(functions[a].file, functions[b].file) || functions[a].line - functions[b].line || compare(a, b);
  const slice = [...kept].sort(byPlace), order = slice.concat([...texts.f].filter((u) => !kept.has(u)).sort(byPlace));
  const ranks = (list) => new Map(list.map((u, i) => [u, i]));
  const byName = (table) => [...texts[table]].sort((a, b) => compare(tables[table][a].qname, tables[table][b].qname) || compare(a, b));
  const orders = { c: byName("c"), v: byName("v"), t: byName("t"), e: byName("e"), x: byName("x") };
  const number = ranks(order), numbers = Object.fromEntries(Object.entries(orders).map(([t, l]) => [t, ranks(l)]));
  const fieldOrder = orders.c.flatMap((c) => (index.classes[c].fields || []).map((fd) => fd.usr)), fieldNumber = ranks(fieldOrder);
  const guards = [], guardNumber = new Map(), methods = [], methodNumber = new Map(), constants = [], constantNumber = new Map(), properties = [], propertyNumber = new Map();
  const guard = (text) => { if (!guardNumber.has(text)) { guardNumber.set(text, guards.length); guards.push(text); } return guardNumber.get(text); };

  // The common part of a text: its file, its first and last lines, its comment (a macro has none). The TypeScript reader
  // gives the comment that touches the definition, and no other.
  function declared(rec, table) {
    const out = { f: fileNo(rec.file), l: rec.line, e: rec.end ?? rec.line }, other = rec.declared || rec;
    const [given, before] = lastBlock(other.comment || "");
    let own = table !== "x" && !typescript ? sources.touching(rec.file, out.l, out.e, table === "v") : "";
    if (!own && other !== rec) own = rec.comment;                          // behind an empty line
    const [first, second] = commentsShown(lastBlock(own)[0], given);
    if (first) out.c = first;
    if (second) out.c2 = [second, fileNo(other.comment_at[0]), other.comment_at[1] + before];
    return out;
  }

  // Where a name is written, as [line in the text, column, length], or null when the text does not show it
  // there (a macro, an implicit constructor).
  function position(name, line, col, path, first, last) {
    if (line < first || line > last) return null;
    const text = sources.get(path).lines[line - 1];
    let at = sources.column(path, line, col);
    if (!text.startsWith(name, at)) at = text.indexOf(name, at);
    return at < 0 ? null : [line - first, at, typescript ? name.length : [...name].length];
  }

  // Each name, as the model writes it: its kind and its target (see KINDS).
  function target([line, , kind, key]) {
    if (kind === "l") return [KINDS.l, key - line];                        // the line of its declaration, from the name
    const u = usrs[key];
    const once = (table, list, make) => { if (!table.has(u)) { table.set(u, list.length); list.push(make()); } return table.get(u); };
    if (kind === "f") {
      if (number.has(u)) return [KINDS.f, number.get(u)];
      const [c, md] = methodOwner.get(u) || [];
      if (!numbers.c.has(c)) return null;
      return [KINDS.g, once(methodNumber, methods, () => ({ n: md.name, k: numbers.c.get(c), l: md.line }))];
    }
    if (kind === "m") return fieldNumber.has(u) ? [KINDS.m, fieldNumber.get(u)] : null;
    if (kind === "k") {
      const [e, k] = constOwner.get(u) || [];
      if (!numbers.e.has(e)) return null;
      return [KINDS.k, once(constantNumber, constants, () => ({ n: k.name, e: numbers.e.get(e), l: k.line }))];
    }
    if (kind === "p") {
      const { name, line: l, holder: [t, h] } = index.properties[u], i = (t === "f" ? number : numbers[t]).get(h);
      return i === undefined ? null : [KINDS.p, once(propertyNumber, properties, () => ({ n: name, h: [t, i], l }))];
    }
    return numbers[kind].has(u) ? [KINDS[kind], numbers[kind].get(u)] : null;
  }

  // The functions of the walk that assign a field, and those that name it without assigning it (a body
  // nested in another, a method of a local class, is its own).
  const readers = new Map(), writers = new Map(), byFile = new Map();
  for (const u of order) (byFile.get(functions[u].file) || byFile.set(functions[u].file, []).get(functions[u].file)).push(u);
  for (const [path, us] of byFile) {
    // In TypeScript several functions may share a line: their columns part them. What a module shows folded is not its own.
    const owner = new Map(), size = (u) => functions[u].end - functions[u].line + (functions[u].cols ? (functions[u].cols[1] - functions[u].cols[0]) * 1e-6 : 0);
    const within = ({ line, end, cols, folds }, r) => !cols ? !folds || !folds.some(([a, b]) => r[0] >= a && r[0] <= b) : (r[0] > line || r[1] >= cols[0]) && (r[0] < end || r[1] < cols[1]);
    for (const u of us.slice().sort((a, b) => size(b) - size(a))) for (const r of namesIn(path, functions[u].line, functions[u].end)) if (!typescript || within(functions[u], r)) owner.set(r[0] + ":" + r[1], u);
    for (const r of indexNames[path] || []) {
      if (r[2] !== "m" || !fieldNumber.has(usrs[r[3]])) continue;
      const u = owner.get(r[0] + ":" + r[1]), table = r.length > 4 ? writers : readers;
      if (u !== undefined && kept.has(u)) (table.get(usrs[r[3]]) || table.set(usrs[r[3]], new Set()).get(usrs[r[3]])).add(number.get(u));
    }
  }
  const increasing = (set) => [...set].sort((a, b) => a - b);

  const membersOf = new Map();
  const outFunctions = order.map((u, i) => {
    const f = functions[u], rec = { u, n: f.name, q: f.qname, ...declared(f, "f") };
    if (!kept.has(u)) rec.o = isInfra(f) ? 2 : 1;
    if (f.module) { rec.m = f.page ? 2 : 1; if (f.folds) rec.z = f.folds; }                // a module, and the lines of it that other texts show
    if (numbers.c.has(f.class)) { rec.k = numbers.c.get(f.class); (membersOf.get(rec.k) || membersOf.set(rec.k, []).get(rec.k)).push(i); }
    rec.p = hasPourquoi(rec.c || "") ? 1 : 0;
    rec.s = [];
    for (const s of f.steps) {
      const ts = mayRun(s).filter((t) => number.has(t) && !isInfra(functions[t])).map((t) => number.get(t));
      if (!ts.length && !s.marker && !s.marker_end) continue;
      const step = { n: s.name, l: s.line };
      if (ts.length) {
        step.t = ts.length > 1 ? ts : ts[0];
        const [line, col] = s.at || [s.line, s.col], at = position(s.name, line, col, f.file, f.line, f.end);
        if (at) step.a = at;
      }
      if (s.reference) step.r = 1;
      if (s.self) step.s = 1;
      if (s.computed) step.i = 1;                                             // the files that a computed address may name
      if (s.guards && s.guards.length) step.g = s.guards.map(guard);
      if (s.marker) step.m = s.marker;
      if (s.marker_end) step.me = s.marker_end;
      rec.s.push(step);
    }
    return rec;
  });

  const classes = orders.c.map((c, i) => {
    const ic = index.classes[c];
    const rec = { u: c, q: ic.qname, b: ic.bases.filter((b) => numbers.c.has(b)).map((b) => numbers.c.get(b)), ...declared(ic, "c") };
    rec.p = hasPourquoi(rec.c || "") ? 1 : 0;
    if (ic.kind === "interface") rec.i = 1;
    rec.d = (ic.fields || []).map((fd) => fieldNumber.get(fd.usr));
    rec.m = membersOf.get(i) || [];
    return rec;
  });
  const fields = fieldOrder.map((u) => {
    const fd = fieldRec.get(u), c = fieldOwner.get(u), ic = index.classes[c];
    const rec = { n: fd.name, k: numbers.c.get(c), t: fd.type, l: fd.line }, at = position(fd.name, fd.line, fd.col, ic.file, ic.line, ic.end);
    if (at) rec.a = at;
    if (numbers.c.has(fd.class)) rec.y = numbers.c.get(fd.class);
    if (fd.static) rec.s = 1;
    if (writers.has(u)) rec.w = increasing(writers.get(u));
    if (readers.has(u)) rec.r = increasing(readers.get(u));
    return rec;
  });
  const variables = orders.v.map((v) => {
    const iv = index.variables[v], rec = { u: v, n: iv.name, q: iv.qname, t: iv.type, ...declared(iv, "v") };
    if (numbers.c.has(iv.class)) rec.k = numbers.c.get(iv.class);
    return rec;
  });
  const plain = (table) => orders[table].map((u) => ({ u, n: tables[table][u].name, q: tables[table][u].qname, ...declared(tables[table][u], table) }));
  const typedefs = plain("t"), enums = plain("e"), macros = plain("x");

  // The lines of the files that the texts show, each once (a method defined in its class is in the text of
  // both): runs of lines; and the names written in them: [line, from the previous name; column; kind * 2 +
  // write; target].
  const spans = new Map();
  for (const table in texts) for (const u of texts[table]) { const [path, first, last] = place(table, u); (spans.get(path) || spans.set(path, []).get(path)).push([first, last]); }
  // With them, the branches of #if that no unit kept: [line of the directive that opens it, line of the next one, the
  // directives that lead to it].
  // With TypeScript, where its comments and its literal texts are: [line, from the previous one; column; how many lines
  // further it ends; the column after it; 1 for a comment].
  const src = [], names = [], skipped = [], marks = [];
  for (const path of [...spans.keys()].sort((a, b) => fileNo(a) - fileNo(b))) {
    const { lines } = sources.get(path), runs = [];
    for (const [first, last] of spans.get(path).sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      const run = runs[runs.length - 1];
      if (run && first <= run[1] + 1) run[1] = Math.max(run[1], last); else runs.push([first, last]);
    }
    const flat = [];
    let prev = 0;
    for (const [first, last] of runs) {
      src.push([fileNo(path), first, lines.slice(first - 1, last)]);
      for (const r of namesIn(path, first, last)) {
        const t = target(r);
        if (!t) continue;
        const col = sources.column(path, r[0], r[1]);
        IDENT.lastIndex = col;
        if (!typescript && !IDENT.test(lines[r[0] - 1] || "")) continue;
        flat.push(r[0] - prev, col, t[0] * 2 + (r.length > 4 ? 1 : 0), t[1]);
        prev = r[0];
      }
    }
    names.push([fileNo(path), flat]);
    if (index.marks) {
      let last = 0;
      marks.push([fileNo(path), index.marks[path].flatMap(([line, col, end, stop, comment]) => { const d = line - last; last = line; return [d, col - 1, end - line, stop - 1, comment]; })]);
    }
    const off = branches((index.skipped || {})[path] || [], (index.skipped || {})[path] ? directivesOf(sources.get(path).text) : null)
      .filter(([a, b]) => runs.some(([first, last]) => a < last && b > first));
    if (off.length) skipped.push([fileNo(path), off]);
  }

  return {
    format: "ariane-model/4", kind: "code",
    source: { language: index.language || "c++", ...source, entry: number.get(entries[0]), entries: entries.map((u) => number.get(u)), functions: slice.length,
      ...(typescript ? { modules: slice.filter((u) => functions[u].module && !functions[u].page).length, pages: slice.filter((u) => functions[u].page).length } : {}),
      with_pourquoi: outFunctions.slice(0, slice.length).reduce((n, r) => n + r.p, 0), infrastructure, indexed: Object.keys(functions).length },
    files: paths, guards, classes, fields, variables, typedefs, enums, constants, macros, methods, functions: outFunctions, src, names, skipped,
    ...(typescript ? { properties, marks } : {}),
  };
}

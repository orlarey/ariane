// The reader of TypeScript and JavaScript: what a project says of itself, resolved by the TypeScript compiler.
//
// It gives an index of the same form as the one of the C++ reader (ariane-code/2, see extract/codeindex.py), so that the
// same model and the same table serve both. What is particular to the language:
//
//   a function     says in `home` the module that holds it: what redefines it is there only once this module is loaded
//   a page         is one too, whose steps are its scripts
//   a module       is a function whose text is a file, or a script written in a page; `folds` are the lines of its text
//                  that other texts show: those of the functions and of the types it declares, but for their first line
//   a function     is what has a body and a name: its own, or the one of the variable, of the property or of the field it is
//                  the value of. One without a name is a part of the text that writes it
//   a property     that no class nor interface declares is known by the line that writes it (`properties`)
//   a step         may have several targets (`targets`), and a text may make others run without a step: the modules it
//                  imports, what its class gives to its fields (`loads`)
//   the columns    are those of the text, from 1, and not of its bytes (columns: "utf16")
//   the marks      say where the comments and the literal texts are: the table need not guess it
//
// A key is the path of the file and the qualified name: src/main.ts#open.close; the second of that name in the same text
// is src/main.ts#open.close~2. A module has the path of its file, a script of a page index.html#script.

import { plan, scriptsOf, textOf } from "./files.js";

const LONGEST_TYPE = 160;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const oneLine = (s) => s.split(/\s+/).filter(Boolean).join(" ");

// ts: the compiler. libs: the descriptions of the libraries, name -> text. files: Map of path to bytes. settings: see files.js.
// progress is called with (files read, files to read).
export function read(ts, libs, files, settings = {}, progress = () => {}) {
  const what = plan(files, settings), S = ts.SyntaxKind;
  if (what.wanted.length) throw new Error("these files are not there yet: " + what.wanted.slice(0, 5).join(", "));

  // ---- the program -----------------------------------------------------------------------------------------------

  // The files given to the compiler: name -> { path, text, key, lines, page?, script? }. A script of a page has the
  // text of the whole page, blank but for the script: a place in it is a place in the page.
  const given = new Map(), pages = [];
  const NAME = (path) => "/" + path;
  const add = (name, path, text, more) => {
    const lines = [0];
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) lines.push(i + 1);
    given.set(name, { name, path, text, lines, read: true, ...more });
  };
  for (const p of what.code) add(NAME(p), p, textOf(files.get(p)), { key: p });
  for (const p of what.types) { add(NAME(p), p, textOf(files.get(p)), { key: p }); given.get(NAME(p)).read = false; }
  for (const page of what.pages) {
    const html = textOf(files.get(page)), scripts = scriptsOf(html), folder = page.slice(0, page.lastIndexOf("/") + 1), mine = [];
    let rank = 0;
    for (const s of scripts) {
      if (s.src !== null) {
        const to = what.resolve(/^(\.\.?)?\//.test(s.src) ? s.src : "./" + s.src, page);
        if (to && given.get(NAME(to)).read) mine.push({ name: NAME(to), classic: !s.module, said: s.src, at: s.at });
      } else if (html.slice(s.a, s.b).trim()) {
        const name = NAME(page) + "." + ++rank + ".js", key = page + "#script" + (rank > 1 ? "~" + rank : "");
        add(name, page, html.slice(0, s.a).replace(/[^\n]/g, " ") + html.slice(s.a, s.b) + html.slice(s.b).replace(/[^\n]/g, " "), { key, page: true, folder, span: [s.a, s.b] });
        mine.push({ name, classic: !s.module, said: "script", at: s.from + 1, a: s.a, b: s.b });
      }
    }
    if (mine.length) pages.push({ page, html, scripts: mine });
  }

  // A script that is not a module shares its names with those of its pages. One that is loaded as a module, or that is alone in its
  // pages, has a scope of its own: the compiler is told so, or it would mix the names of pages that never meet.
  const alone = new Set(pages.flatMap((p) => p.scripts.filter((s) => !s.classic || p.scripts.length === 1).map((s) => s.name)));
  for (const p of pages) if (p.scripts.length > 1) for (const s of p.scripts) if (s.classic) alone.delete(s.name);
  const indicator = ts.getSetExternalModuleIndicator({ module: ts.ModuleKind.ESNext, moduleDetection: ts.ModuleDetectionKind.Auto, jsx: ts.JsxEmit.Preserve });

  const sources = new Map(), folders = new Set(["/"]), missing = new Set();
  for (const f of [...given.keys(), ...Object.keys(libs).map((l) => "/lib/" + l)]) for (let d = f; (d = d.slice(0, d.lastIndexOf("/"))); ) folders.add(d);
  const textAt = (f) => (given.has(f) ? given.get(f).text : f.startsWith("/lib/") ? libs[f.slice(5)] : undefined);
  const host = {
    fileExists: (f) => textAt(f) !== undefined, readFile: textAt, directoryExists: (d) => folders.has(d.replace(/\/$/, "") || "/"), getDirectories: () => [],
    getSourceFile(f, version) {
      if (textAt(f) === undefined) return undefined;
      if (!sources.has(f)) sources.set(f, ts.createSourceFile(f, textAt(f), { ...version, setExternalModuleIndicator: (file) => { indicator(file); if (alone.has(f)) file.externalModuleIndicator ||= true; } }, true));
      return sources.get(f);
    },
    getDefaultLibFileName: () => "/lib/lib.esnext.full.d.ts", getDefaultLibLocation: () => "/lib", getCurrentDirectory: () => "/", getCanonicalFileName: (f) => f,
    useCaseSensitiveFileNames: () => true, getNewLine: () => "\n", realpath: (f) => f, writeFile() {},
    resolveModuleNameLiterals: (names, from) => names.map((n) => {
      const to = given.has(from) ? what.resolve(n.text, given.get(from).path) : null;
      if (!to && given.has(from) && given.get(from).read && !/\.(css|scss|less|svg|png|jpe?g|gif|webp|json|html?|txt|md|wasm|woff2?|ttf|otf)$|[?!]/i.test(n.text)) missing.add(/^[./]/.test(n.text) ? n.text : n.text.split("/").slice(0, n.text.startsWith("@") ? 2 : 1).join("/"));
      return { resolvedModule: to ? { resolvedFileName: NAME(to), extension: ts.extensionFromPath(NAME(to)), isExternalLibraryImport: false } : undefined };
    }),
  };
  const options = { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true, checkJs: false, noEmit: true, skipLibCheck: true,
    types: [], allowImportingTsExtensions: true, allowArbitraryExtensions: true, jsx: ts.JsxEmit.Preserve, experimentalDecorators: true, strict: true };
  const program = ts.createProgram([...given.keys()], options, host), ck = program.getTypeChecker();
  const own = [...given.values()].filter((g) => g.read && program.getSourceFile(g.name)).map((g) => Object.assign(g, { sf: program.getSourceFile(g.name) }));
  const givenOf = (node) => given.get(node.getSourceFile().fileName);

  // ---- places ----------------------------------------------------------------------------------------------------

  // The line and the column of a place, from 1. The lines are cut at \n alone, as the model does.
  function at(g, pos) {
    let lo = 0, hi = g.lines.length;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (g.lines[mid] <= pos) lo = mid; else hi = mid; }
    return [lo + 1, pos - g.lines[lo] + 1];
  }
  const startOf = (node, g) => node.getStart(g.sf);
  const lineOf = (g, pos) => at(g, pos)[0];
  const quoted = (node) => ts.isStringLiteralLike(node);
  // Where a name is written: the text itself, without its quotes.
  const nameAt = (node, g) => at(g, startOf(node, g) + (quoted(node) ? 1 : 0));

  // ---- what is declared --------------------------------------------------------------------------------------------

  const index = { format: "ariane-code/2", language: "typescript", columns: "utf16", functions: {}, classes: {}, typedefs: {}, enums: {}, variables: {}, macros: {}, properties: {},
    usrs: [], names: {}, marks: {}, skipped: {}, pages: [], roots: [], missing: [...missing].sort(), errors: [], lost: [], count: { files: own.length, lines: 0, modules: own.length, anonymous: 0, names: 0, links: 0, library: 0, untyped: 0, absent: 0, unknown: 0 } };
  const TABLES = { f: index.functions, c: index.classes, t: index.typedefs, e: index.enums, v: index.variables };
  const entities = new Map();          // a declaration -> { kind, key }; the kinds are those of the names of the index
  const taken = new Set(), usrNumber = new Map();
  const usr = (key) => { if (!usrNumber.has(key)) { usrNumber.set(key, index.usrs.length); index.usrs.push(key); } return usrNumber.get(key); };
  function keyOf(g, qname) {
    const first = g.path + "#" + qname;
    let key = first;
    for (let i = 2; taken.has(key); i++) key = first + "~" + i;
    taken.add(key);
    return key;
  }

  const isFunction = (n) => ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isAccessor(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n);
  const outside = (n) => { let p = n.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isNonNullExpression(p) || ts.isTypeAssertionExpression(p))) p = p.parent; return p; };
  const inside = (n) => ts.skipOuterExpressions(n);
  // `a.b = …` as a declaration of b: when the compiler knows b by this line and by no other kind of declaration.
  function declares(p) {
    if (!ts.isBinaryExpression(p) || p.operatorToken.kind !== S.EqualsToken || !ts.isAccessExpression(p.left)) return false;
    const s = ck.getSymbolAtLocation(ts.isPropertyAccessExpression(p.left) ? p.left.name : p.left.argumentExpression);
    return !!s && !!s.declarations && s.declarations.some((d) => d === p || d === p.left);
  }
  // What gives its name to a function or to a class: itself, or what it is the value of. None: it has no name.
  function bearer(n) {
    if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isAccessor(n) || ts.isClassDeclaration(n)) return n;
    const p = outside(n);
    if ((ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) || ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p)) { if (p.initializer && inside(p.initializer) === n) return p; }
    if (ts.isExportAssignment(p) || (ts.isBinaryExpression(p) && inside(p.right) === n && declares(p))) return p;
    return n.name || ts.isClassLike(n) ? n : null;
  }
  const textOfName = (x) => (ts.isIdentifier(x) || ts.isPrivateIdentifier(x) || quoted(x) || ts.isNumericLiteral(x) ? x.text : "[" + oneLine(x.getText()).replace(/^\[|\]$/g, "").slice(0, 60) + "]");
  // The node that writes the name of a declaration, or null: `export default`, `class` alone.
  function nameNode(b) {
    if (ts.isBinaryExpression(b)) return ts.isPropertyAccessExpression(b.left) ? b.left.name : b.left.argumentExpression;
    return ts.isExportAssignment(b) || ts.isConstructorDeclaration(b) ? null : b.name || null;
  }
  const nameOf = (b) => { const x = nameNode(b); return x ? textOfName(x) : ts.isConstructorDeclaration(b) ? "constructor" : ts.isExportAssignment(b) || (ts.getCombinedModifierFlags(b) & ts.ModifierFlags.Default) ? "default" : "(classe sans nom)"; };
  // The whole text of a declaration: the statement of a variable declared alone, else itself.
  const whole = (b) => (ts.isVariableDeclaration(b) && ts.isVariableDeclarationList(b.parent) && ts.isVariableStatement(b.parent.parent) && b.parent.declarations.length === 1 ? b.parent.parent
    : ts.isBinaryExpression(b) && ts.isExpressionStatement(b.parent) ? b.parent : b);

  // The comment of a declaration: the last one above it that touches it; for a variable, else the one at the end of its line.
  function commentOf(b, g) {
    let node = whole(b);
    if (ts.isVariableDeclaration(node) && node.parent.declarations && node.parent.declarations[0] === node && ts.isVariableStatement(node.parent.parent)) node = node.parent.parent;
    const from = node.getFullStart(), start = startOf(node, g), blank = (a, b) => (g.text.slice(a, b).match(/\n/g) || []).length > 1;
    const list = (ts.getLeadingCommentRanges(g.text, from) || []).filter((c) => c.end <= start);
    let i = list.length - 1;
    if (i >= 0 && !blank(list[i].end, start) && !(i === 0 && list[0].pos > 0 && !g.text.slice(g.lines[lineOf(g, list[0].pos) - 1], list[0].pos).match(/^\s*$/))) {
      while (i > 0 && !blank(list[i - 1].end, list[i].pos)) i--;
      return { comment: g.text.slice(list[i].pos, list[list.length - 1].end), comment_at: [g.path, lineOf(g, list[i].pos)] };
    }
    const beside = ts.isVariableStatement(node) || ts.isPropertyDeclaration(node) ? ts.getTrailingCommentRanges(g.text, node.end) : null;
    return beside && beside.length ? { comment: g.text.slice(beside[0].pos, beside[beside.length - 1].end), comment_at: [g.path, lineOf(g, beside[0].pos)] } : {};
  }

  const written = (node, g) => oneLine(g.text.slice(startOf(node, g), node.end));
  const shortened = (t) => (t.length > LONGEST_TYPE ? t.slice(0, LONGEST_TYPE - 1) + "…" : t);
  const typeText = (d, g) => shortened(d.type ? written(d.type, g) : ck.typeToString(ck.getTypeAtLocation(d), d));
  // The class of the project that a type is, null and undefined left out.
  function classOf(d) {
    const t = ck.getNonNullableType(ck.getTypeAtLocation(d)), s = t.symbol, c = s && (s.declarations || []).map((x) => entities.get(x)).find((e) => e && e.kind === "c");
    return c ? { class: c.key } : {};
  }

  const later = [];                    // what needs all the declarations: the types of the fields and of the variables
  function declare(g) {
    const entity = (table, b, chain, more = {}) => {
      const name = nameOf(b), qname = [...chain, name].join("."), key = keyOf(g, qname), node = whole(b), w = nameNode(b);
      TABLES[table][key] = { name, qname, file: g.path, line: lineOf(g, startOf(node, g)), end: lineOf(g, node.end), ...(w ? { name_at: nameAt(w, g) } : {}), ...more, ...commentOf(b, g) };
      entities.set(b, { kind: table, key });
      return key;
    };
    const variable = (b, name, chain, stands) => {
      const qname = [...chain, name].join("."), key = keyOf(g, qname), w = ts.isBindingElement(b) || ts.isVariableDeclaration(b) ? b.name : null;
      const rec = index.variables[key] = { name, qname, file: g.path, line: lineOf(g, startOf(stands, g)), end: lineOf(g, stands.end), type: "", definition: true, ...(w ? { name_at: nameAt(w, g) } : {}), ...commentOf(b, g) };
      entities.set(b, { kind: "v", key });
      later.push(() => { rec.type = ts.isExportAssignment(b) ? "" : typeText(b, g); if (!ts.isExportAssignment(b)) Object.assign(rec, classOf(b)); });
    };

    function type(n, chain) {
      const key = entity("c", bearer(n), chain, { bases: [], fields: [], methods: [], kind: ts.isInterfaceDeclaration(n) ? "interface" : "class" }), rec = index.classes[key], inner = [...chain, rec.name];
      entities.set(n, { kind: "c", key });
      const field = (d, name, w) => {
        const fd = { usr: keyOf(g, [...inner, name].join(".")), name, type: "", line: 0, col: 0, ...(ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Static ? { static: true } : {}) };
        [fd.line, fd.col] = nameAt(w, g);
        rec.fields.push(fd);
        entities.set(d, { kind: "m", key: fd.usr });
        later.push(() => { fd.type = typeText(ts.isBinaryExpression(d) ? d.right : d, g); Object.assign(fd, classOf(ts.isBinaryExpression(d) ? d.right : d)); });
      };
      for (const m of n.members) {
        if ((ts.isPropertyDeclaration(m) || ts.isPropertySignature(m)) && m.name) { if (!(m.initializer && isFunction(inside(m.initializer)))) field(m, textOfName(m.name), m.name); }
        else if (ts.isConstructorDeclaration(m)) for (const p of m.parameters) { if (ts.isParameterPropertyDeclaration(p, m) && ts.isIdentifier(p.name)) field(p, p.name.text, p.name); }
        else if ((ts.isMethodSignature(m) || ts.isMethodDeclaration(m) || ts.isAccessor(m)) && !m.body && m.name) {
          const s = ck.getSymbolAtLocation(m.name);                                     // one of several forms of a method that has a body
          if (s && s.declarations.some((d) => d.body)) continue;
          const known = s && s.declarations.map((d) => entities.get(d)).find(Boolean), usr = known ? known.key : keyOf(g, [...inner, textOfName(m.name)].join("."));
          if (!known) rec.methods.push({ usr, name: textOfName(m.name), line: lineOf(g, startOf(m.name, g)), name_at: nameAt(m.name, g) });
          entities.set(m, { kind: "g", key: usr });
        }
      }
      // In JavaScript, the fields that nothing declares: those that a method gives to `this`.
      if (ts.isInJSFile(n)) {
        const s = n.symbol || ck.getSymbolAtLocation(n.name || n);
        for (const [, x] of [...((s && s.members) || []), ...((s && s.exports) || [])]) for (const d of x.declarations || []) {
          const b = ts.isBinaryExpression(d) ? d : ts.isAccessExpression(d) && ts.isBinaryExpression(d.parent) && d.parent.left === d ? d.parent : null;
          if (!b || entities.has(b) || givenOf(b) !== g || isFunction(inside(b.right)) || x.declarations.some((o) => entities.has(o))) continue;
          field(b, x.name, nameNode(b));
          entities.set(b.left, entities.get(b));
        }
      }
      ts.forEachChild(n, (c) => visit(c, inner, key, false));
    }

    // chain: the names around; cls: the class whose member this is; top: a statement of the module.
    function visit(n, chain, cls, top) {
      if (isFunction(n)) {
        if (!n.body) { if (ts.isFunctionDeclaration(n) && n.name && !(ck.getSymbolAtLocation(n.name)?.declarations || []).some((d) => d.body)) variable(n, n.name.text, chain, n); return; }
        const b = bearer(n);
        if (!b) index.count.anonymous++;
        else {
          const holder = ts.isClassLike(b.parent) ? entities.get(b.parent) : ts.isBinaryExpression(b) ? classAround(b) : null;
          if (holder && ts.isBinaryExpression(b)) chain = index.classes[holder.key].qname.split(".");
          const key = entity("f", b, chain, { kind: ts.isConstructorDeclaration(n) ? "constructor" : ts.isAccessor(n) ? "accessor" : "function", steps: [], ...(holder ? { class: holder.key } : {}) });
          index.functions[key].home = g.key;
          index.functions[key].cols = [at(g, startOf(b, g))[1], at(g, b.end)[1]];
          entities.set(n, { kind: "f", key });
          if (ts.isBinaryExpression(b)) entities.set(b.left, { kind: "f", key });
          chain = [...chain, index.functions[key].name];
        }
        ts.forEachChild(n, (c) => visit(c, chain, null, false));
        return;
      }
      if (ts.isClassLike(n) || ts.isInterfaceDeclaration(n)) return type(n, chain);
      if (ts.isTypeAliasDeclaration(n)) { entity("t", n, chain); return; }
      if (ts.isEnumDeclaration(n)) {
        const key = entity("e", n, chain), rec = index.enums[key];
        rec.constants = n.members.map((m) => { const k = { usr: keyOf(g, [...chain, rec.name, textOfName(m.name)].join(".")), name: textOfName(m.name), line: lineOf(g, startOf(m, g)), name_at: nameAt(m.name, g) }; entities.set(m, { kind: "k", key: k.usr }); return k; });
        return;
      }
      if (ts.isModuleDeclaration(n)) { if (n.body) ts.forEachChild(n.body, (c) => visit(c, ts.isGlobalScopeAugmentation(n) || quoted(n.name) ? chain : [...chain, n.name.text], null, true)); return; }
      if (ts.isVariableStatement(n) && top) {
        const names = (x, d, alone) => { if (ts.isIdentifier(x)) variable(d, x.text, chain, alone ? n : d.parent === n.declarationList ? d : rootOf(d)); else for (const e of x.elements) if (!ts.isOmittedExpression(e)) names(e.name, e, alone); };
        const rootOf = (d) => { while (!ts.isVariableDeclaration(d)) d = d.parent; return d; };
        for (const d of n.declarationList.declarations) {
          const v = d.initializer && inside(d.initializer);
          if (!(v && ts.isIdentifier(d.name) && ((isFunction(v) && bearer(v) === d) || (ts.isClassExpression(v) && bearer(v) === d)))) names(d.name, d, n.declarationList.declarations.length === 1);
        }
      } else if (ts.isExportAssignment(n)) {
        const v = inside(n.expression);
        if (!isFunction(v) && !ts.isClassExpression(v) && !ts.isIdentifier(v)) variable(n, "default", chain, n);
      }
      // What a name holds is under it: the functions of an object have its name before theirs.
      const holds = ((ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) || ts.isPropertyAssignment(n) || ts.isPropertyDeclaration(n)) && n.initializer;
      const v = holds && inside(n.initializer), deeper = holds && !((isFunction(v) || ts.isClassExpression(v)) && bearer(v) === n) ? [...chain, nameOf(n)] : chain;
      ts.forEachChild(n, (c) => visit(c, c === n.initializer ? deeper : chain, cls, false));
    }
    const classAround = (b) => { for (let p = b.parent; p; p = p.parent) if (ts.isClassLike(p)) return entities.get(p) || null; else if (ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p)) return null; return null; };

    // The module itself: its comment is the one at the head of the file, when it is not the one of its first declaration.
    const [a, b] = g.span || [0, g.text.length], first = lineOf(g, a), last = g.span ? lineOf(g, b) : g.lines.length - (g.text.endsWith("\n") && g.lines.length > 1 ? 1 : 0);
    const rec = index.functions[g.key] = { name: g.page ? g.key.slice(g.key.lastIndexOf("/") + 1) : g.path.slice(g.path.lastIndexOf("/") + 1), qname: g.key, file: g.path, line: first, end: last, kind: "module", module: true, steps: [], loads: [] };
    index.count.lines += last - first + 1;
    entities.set(g.sf, { kind: "f", key: g.key });
    taken.add(g.key);
    for (const s of g.sf.statements) visit(s, [], null, true);
    const shebang = ts.getShebang(g.text) || "", head = (ts.getLeadingCommentRanges(g.text, a + shebang.length) || []).filter((c) => !/^\/\/\/?\s*(<reference|@ts-|eslint|prettier)/.test(g.text.slice(c.pos, c.end)));
    if (head.length) {
      let i = 0;
      while (i + 1 < head.length && !/\n\s*\n/.test(g.text.slice(head[i].end, head[i + 1].pos))) i++;
      const st = g.sf.statements[0], touches = st && !/\n\s*\n/.test(g.text.slice(head[i].end, Math.max(head[i].end, startOf(st, g))));
      if (!touches || ts.isImportDeclaration(st) || ts.isExpressionStatement(st)) {
        Object.assign(rec, { comment: g.text.slice(head[0].pos, head[i].end), comment_at: [g.path, lineOf(g, head[0].pos)] });
        // Its text begins after it, as the one of any function.
        if (st) rec.line = lineOf(g, head[i].end + /^\s*/.exec(g.text.slice(head[i].end))[0].length);
      }
    }
  }
  for (const g of own) declare(g);
  for (const f of later) f();

  // ---- what a name means --------------------------------------------------------------------------------------------

  // The scripts that are not modules share their names, within a page. `modules`: those that something imports, or that
  // a page loads as such: their names are their own, even when the compiler takes them for a script.
  const imports = new Map(own.map((g) => [g, new Set()])), modules = new Set();
  const moduleOf = (spec, g) => { const to = what.resolve(spec, g.path), m = to && given.get(NAME(to)); return m && m.read ? m : null; };
  for (const p of pages) for (const s of p.scripts) if (!s.classic) modules.add(s.name);
  const pagesOf = new Map();           // a file -> the pages that load it, itself or through others
  function reachPages() {
    for (const g of own) for (const m of imports.get(g)) modules.add(m.name);
    for (const p of pages) {
      const seen = new Set(p.scripts.map((s) => s.name));
      for (const f of seen) { (pagesOf.get(f) || pagesOf.set(f, new Set()).get(f)).add(p); for (const m of imports.get(given.get(f)) || []) seen.add(m.name); }
    }
  }
  for (const g of own) for (const i of g.sf.imports || []) { const m = moduleOf(i.text, g); if (m) imports.get(g).add(m); }
  reachPages();
  function visible(d, from) {
    const g = givenOf(d);
    if (!g || g === from || !g.read || ts.isExternalModule(g.sf) || !ts.isSourceFile(scopeOf(d))) return true;
    if (modules.has(g.name)) return from.sf.locals === undefined;
    const mine = pagesOf.get(from.name), its = pagesOf.get(g.name);
    if (!mine && !its) return true;
    return !!mine && !!its && [...mine].some((p) => p.scripts.some((s) => s.name === g.name && s.classic));
  }
  // The function, the class or the file whose scope a declaration is in.
  function scopeOf(d) {
    let p = d.parent;
    while (p && !ts.isSourceFile(p) && !isFunction(p) && !ts.isClassLike(p) && !ts.isInterfaceDeclaration(p) && !ts.isObjectLiteralExpression(p) && !ts.isTypeLiteralNode(p) && !ts.isEnumDeclaration(p) && !ts.isBlock(p) && !ts.isModuleBlock(p)) p = p.parent;
    return p || d;
  }
  const real = (s) => {
    if (!s || !(s.flags & ts.SymbolFlags.Alias)) return s || null;
    const a = ck.getAliasedSymbol(s);
    return a && a.declarations ? a : null;
  };

  // The symbols of a property of an object, from the type that is expected of the object: that of an interface rather than its own.
  // The argument of a generic call may have made the type that it is expected to have: asked again without counting it.
  const typeExpected = new Map();
  function expected(p) {
    const o = p.parent;
    if (!ts.isObjectLiteralExpression(o) || !p.name || ts.isComputedPropertyName(p.name)) return [];
    const of = (type) => (type ? (ts.getPropertySymbolsFromContextualType(p, ck, type, false) || []).filter((s) => s && (s.declarations || []).some((d) => d !== p && given.has(d.getSourceFile().fileName))) : []);
    if (!typeExpected.has(o)) typeExpected.set(o, [ck.getContextualType(o)]);
    const types = typeExpected.get(o), list = of(types[0]);
    if (list.length) return list;
    if (types.length < 2) types.push(ts.findAncestor(o, ts.isCallLikeExpression) ? ck.getContextualType(o, ts.ContextFlags.IgnoreNodeInferences) : undefined);
    return of(types[1]);
  }
  // The property of an object that a name takes out of it: { a } or { b: a } of a declaration.
  function takenOut(e) {
    if (!ts.isObjectBindingPattern(e.parent) || e.dotDotDotToken) return null;
    const x = e.propertyName || e.name;
    return ts.isIdentifier(x) || quoted(x) ? ck.getTypeAtLocation(e.parent).getProperty(x.text) || null : null;
  }

  // The symbols that a name may mean, the first one first.
  function symbolsOf(n) {
    const p = n.parent;
    if (ts.isShorthandPropertyAssignment(p) && p.name === n) return [ck.getShorthandAssignmentValueSymbol(p)];
    if (ts.isBindingElement(p) && (p.propertyName === n || (p.name === n && !p.propertyName))) { const s = takenOut(p); if (s) return [s, p.name === n ? ck.getSymbolAtLocation(n) : null]; }
    if (ts.isObjectLiteralElement(p) && p.name === n && ts.isObjectLiteralExpression(p.parent) && !entities.has(p)) { const list = expected(p); if (list.length) return [...list, ck.getSymbolAtLocation(n)]; }
    if (!ts.isSourceFile(p) && from.sf.locals && !ts.isExternalModule(from.sf) && from.sf.locals.has(n.text)) {     // a name of this script, that another script has too
      const s = ck.getSymbolAtLocation(n), mine = from.sf.locals.get(n.text);
      if (s && s !== mine && (s.declarations || []).length && s.declarations.every((d) => givenOf(d) !== from && given.has(d.getSourceFile().fileName) && ts.isSourceFile(scopeOf(d)))) return [mine];
      return [s];
    }
    return [ck.getSymbolAtLocation(n)];
  }
  let from = null;                     // the file whose names are read

  // What a declaration is, as the index says it: { kind, key, decl }, or null for what is not of the project.
  const properties = new Map();
  function meant(d, s, deep = 0) {
    const g = givenOf(d);
    if (!g || !g.read) return null;
    const e = entities.get(d);
    if (e && !(ts.isParameter(d) && !(s.flags & ts.SymbolFlags.Property))) return { ...e, decl: d };
    if (ts.isVariableDeclaration(d) || ts.isBindingElement(d) || ts.isParameter(d) || ts.isTypeParameterDeclaration(d)) return g === from ? { kind: "l", key: lineOf(g, startOf(d.name, g)), decl: d } : null;
    // A property whose value is the name of a function is that function.
    if (deep < 5 && (ts.isShorthandPropertyAssignment(d) || (ts.isPropertyAssignment(d) && ts.isIdentifier(inside(d.initializer))))) {
      const v = real(ts.isShorthandPropertyAssignment(d) ? ck.getShorthandAssignmentValueSymbol(d) : ck.getSymbolAtLocation(inside(d.initializer)));
      for (const x of (v && v.declarations) || []) { const m = visible(x, g) && meant(x, v, deep + 1); if (m && m.kind === "f" && !index.functions[m.key].module) return { ...m, decl: d }; }
    }
    const w = ts.isBinaryExpression(d) ? nameNode(d) : ts.isPropertyAccessExpression(d) ? d.name : ts.isElementAccessExpression(d) ? d.argumentExpression
      : ts.isPropertyAssignment(d) || ts.isShorthandPropertyAssignment(d) || ts.isPropertySignature(d) || ts.isMethodSignature(d) || ts.isAccessor(d) || ts.isJsxAttribute(d) ? d.name
      : ts.isIndexSignatureDeclaration(d) ? d.parameters[0].name : null;
    if (!w || inComment(d)) return null;
    if (!properties.has(d)) {
      let h = d.parent;
      while (!(entities.has(h) && entities.get(h).kind in TABLES)) h = h.parent;
      const key = g.path + "@" + startOf(w, g), [line, col] = nameAt(w, g);
      index.properties[key] = { name: textOfName(w), file: g.path, line, name_at: [line, col], holder: [entities.get(h).kind, entities.get(h).key] };
      properties.set(d, key);
    }
    return { kind: "p", key: properties.get(d), decl: d };
  }
  const inComment = (d) => { for (let p = d; p; p = p.parent) if (ts.isJSDoc(p)) return true; return false; };

  const isType = (n) => ts.isPartOfTypeNode(n) || (ts.isIdentifier(n) && ts.isHeritageClause(n.parent.parent || n) && n.parent.parent.token === S.ImplementsKeyword);
  // All that a name of the text means in the project, what it is for the text at this place first.
  function meanings(n) {
    const out = [], where = { known: false };
    for (const s0 of symbolsOf(n)) {
      const s = real(s0);
      if (!s || !s.declarations) continue;
      where.known = true;
      const list = s.declarations.filter((d) => visible(d, from)).map((d) => meant(d, s)).filter(Boolean);
      const rank = (m) => (m.decl.name === n ? -4 : 0) + (isType(n) === /[ctek]/.test(m.kind) ? 0 : 2) + (givenOf(m.decl) === from ? 0 : 1);
      for (const m of list.sort((a, b) => rank(a) - rank(b))) if (!out.some((o) => o.kind === m.kind && o.key === m.key)) out.push(m);
      if (out.length) break;
    }
    return { list: out, known: where.known };
  }

  // ---- what redefines what -----------------------------------------------------------------------------------------

  const above = new Map(), given_to = new Map();       // a member -> those it redefines; a member -> the functions that redefine it, directly or not
  function redefines(key, symbol) {
    for (const d of (symbol && symbol.declarations) || []) {
      const m = given.has(d.getSourceFile().fileName) && !inComment(d) ? meant(d, symbol) : null;
      if (m && m.kind !== "l" && m.key !== key) (above.get(key) || above.set(key, new Set()).get(key)).add(m.key);
    }
  }
  function overriding(n) {
    if (ts.isClassLike(n) || ts.isInterfaceDeclaration(n)) for (const h of n.heritageClauses || []) for (const t of h.types) {
      const base = ck.getTypeAtLocation(t);
      for (const b of (base.symbol && base.symbol.declarations) || []) { const e = entities.get(b); if (e && e.kind === "c") index.classes[entities.get(n).key].bases.push(e.key); }
      for (const m of n.members) {
        const f = entities.get(m);
        if (f && m.name && !(ts.getCombinedModifierFlags(m) & ts.ModifierFlags.Static)) redefines(f.key, base.getProperty(textOfName(m.name)));
      }
    }
    if (ts.isObjectLiteralExpression(n)) for (const p of n.properties) {
      if (ts.isSpreadAssignment(p)) continue;
      const f = meant(p, p.symbol || ck.getSymbolAtLocation(p.name));
      if (f && f.kind === "f") for (const s of expected(p)) redefines(f.key, s);
    }
    ts.forEachChild(n, overriding);
  }
  for (const g of own) { from = g; overriding(g.sf); }
  for (const c of Object.values(index.classes)) c.bases = [...new Set(c.bases)];
  for (const f of above.keys()) if (index.functions[f]) {
    const all = new Set(above.get(f));
    for (const m of all) { (given_to.get(m) || given_to.set(m, new Set()).get(m)).add(f); for (const x of above.get(m) || []) if (x !== f) all.add(x); }
    index.functions[f].overrides = [...all];
  }

  // ---- the texts ---------------------------------------------------------------------------------------------------

  // The constructor that `new` runs: the one of the class, or of the nearest class it extends that has one; and what
  // the fields of these classes are given, which runs with it.
  const given_fields = new Map();      // a class -> the functions its fields run or are given
  function built(d) {
    const loads = [];
    for (let c = d, i = 0; c && i < 50; i++) {
      const e = entities.get(c);
      if (!e) break;
      loads.push(...(given_fields.get(e.key) || []));
      const k = c.members.find((m) => ts.isConstructorDeclaration(m) && m.body);
      if (k) return { key: entities.get(k).key, loads };
      const h = (c.heritageClauses || []).find((x) => x.token === S.ExtendsKeyword), s = h && real(ck.getSymbolAtLocation(h.types[0].expression));
      c = s && (s.declarations || []).map((x) => (ts.isVariableDeclaration(x) && x.initializer ? inside(x.initializer) : x)).find((x) => ts.isClassLike(x) && entities.has(x));
    }
    return { key: null, loads };
  }

  const callee = (n) => { const p = n.parent, e = ts.isPropertyAccessExpression(p) && p.name === n ? p : n; return e; };
  function called(n) {
    let e = callee(n), p = e.parent;
    while (ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p) || ts.isAsExpression(p)) { e = p; p = p.parent; }
    if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression === e) return true;
    if (ts.isTaggedTemplateExpression(p) && p.tag === e) return true;
    if (ts.isDecorator(p) || ((ts.isJsxOpeningLikeElement(p) || ts.isJsxClosingElement(p)) && p.tagName === e)) return true;
    return ts.isPropertyAccessExpression(p) && p.expression === e && /^(call|apply)$/.test(p.name.text) && ts.isCallExpression(p.parent) && p.parent.expression === p;
  }
  // What the text does of a name: { read, write }. The base of `[]` counts: x[i] = v writes x.
  function use(n) {
    let e = callee(n), p = e.parent;
    if (ts.isShorthandPropertyAssignment(p) && !ts.isAssignmentTarget(p.parent)) return { read: true };
    if (ts.isObjectLiteralElement(p) && p.name === n && ts.isObjectLiteralExpression(p.parent)) return { write: true };
    for (;;) {
      if (ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p) || ts.isAsExpression(p) || ts.isTypeAssertionExpression(p) || (ts.isElementAccessExpression(p) && p.expression === e)) { e = p; p = p.parent; continue; }
      break;
    }
    if (ts.isBinaryExpression(p) && p.left === e && p.operatorToken.kind >= S.FirstAssignment && p.operatorToken.kind <= S.LastAssignment) return { write: true, read: p.operatorToken.kind !== S.EqualsToken };
    if ((ts.isPrefixUnaryExpression(p) || ts.isPostfixUnaryExpression(p)) && (p.operator === S.PlusPlusToken || p.operator === S.MinusMinusToken)) return { write: true, read: true };
    if (ts.isExpressionNode(e) && ts.isAssignmentTarget(e)) return { write: true };
    return { read: true };
  }

  // Under what condition a child of a node runs, as the text says it, or null.
  function guardOf(n, c, g) {
    const head = (to) => oneLine(g.text.slice(startOf(n, g), startOf(to, g)));
    if (ts.isIfStatement(n)) return c === n.thenStatement ? head(c) : c === n.elseStatement ? "else de " + head(n.thenStatement) : null;
    if (ts.isIterationStatement(n, false) && c === n.statement) return ts.isDoStatement(n) ? "do … while (" + written(n.expression, g) + ")" : head(c);
    if (ts.isSwitchStatement(n) && c === n.caseBlock) return head(c);
    if (ts.isCaseClause(n) && c !== n.expression) return "case " + written(n.expression, g) + ":";
    if (ts.isDefaultClause(n)) return "default:";
    if (ts.isConditionalExpression(n)) return c === n.whenTrue ? written(n.condition, g) + " ?" : c === n.whenFalse ? "non (" + written(n.condition, g) + ") :" : null;
    if (ts.isCatchClause(n) && c === n.block) return head(c);
    return null;
  }
  // The same for the body of a function without a name: what the text does of it.
  function guardOfAnonymous(n, g) {
    let p = outside(n), e = n;
    while (e.parent !== p) e = e.parent;
    const last = (x) => { x = inside(x); return ts.isPropertyAccessExpression(x) ? x.name.text : ts.isIdentifier(x) ? x.text : x.kind === S.ImportKeyword ? "import" : null; };
    if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression === e) return null;                       // called where it is written
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) { const x = last(p.expression); return x ? "passée à `" + x + "`" : "passée à une fonction"; }
    if (ts.isBinaryExpression(p) && p.right === e && p.operatorToken.kind === S.EqualsToken) return "donnée à `" + shortened(written(p.left, g)) + "`";
    if (ts.isReturnStatement(p) || (ts.isArrowFunction(p) && p.body === e)) return "dans une fonction rendue";
    return "dans une fonction sans nom";
  }

  const usedAs = new Map();            // a variable that holds a module -> whether all its uses name what they take of it
  function namesWhatItTakes(name, scope) {
    const s = ck.getSymbolAtLocation(name);
    if (!s) return false;
    if (usedAs.has(s)) return usedAs.get(s);
    let all = true;
    const look = (n) => {
      if (ts.isIdentifier(n) && n !== name && n.text === name.text && ck.getSymbolAtLocation(n) === s && !(ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n)
        && !(ts.isVariableDeclaration(n.parent) && n.parent.initializer === n && plainPattern(n.parent.name))) all = false;
      ts.forEachChild(n, look);
    };
    look(scope);
    usedAs.set(s, all);
    return all;
  }
  const plainPattern = (x) => ts.isObjectBindingPattern(x) && x.elements.every((e) => !e.dotDotDotToken);
  // Whether the text says what it takes of a module that it loads with import(…): nothing, or names.
  function saysWhatItTakes(call, scope) {
    let e = call, p = e.parent;
    for (;;) {
      if (ts.isAwaitExpression(p) || ts.isParenthesizedExpression(p) || ts.isVoidExpression(p)) { e = p; p = p.parent; continue; }
      break;
    }
    if (ts.isExpressionStatement(p)) return true;
    if (ts.isVariableDeclaration(p) && p.initializer === e && e !== call) return ts.isIdentifier(p.name) ? namesWhatItTakes(p.name, scope) : plainPattern(p.name);
    if (!ts.isPropertyAccessExpression(p) || p.expression !== e) return false;
    if (e !== call) return true;                                                                              // (await import("m")).x
    const f = ts.isCallExpression(p.parent) && p.name.text === "then" && p.parent.arguments[0] && inside(p.parent.arguments[0]);
    if (f && (ts.isArrowFunction(f) || ts.isFunctionExpression(f))) { const x = f.parameters[0]; return !x || (ts.isIdentifier(x.name) ? namesWhatItTakes(x.name, f) : plainPattern(x.name)); }
    return p.name.text === "catch" || p.name.text === "finally" ? saysWhatItTakes(p.parent, scope) : false;
  }
  // The functions and the classes that a module exports, as what they make run.
  function exportsOf(g) {
    const s = ck.getSymbolAtLocation(g.sf), out = [];
    for (const x of s ? ck.getExportsOfModule(s) : []) { const r = real(x); for (const d of (r && r.declarations) || []) { const m = meant(d, r); if (m && m.kind === "f") out.push(m.key); else if (m && m.kind === "c" && ts.isClassLike(d)) { const b = built(d); out.push(...(b.key ? [b.key] : []), ...b.loads); } } }
    return out;
  }

  // The text of an argument that names a file, known without running: { text, node }, or null.
  function constantText(x) {
    x = inside(x);
    if (quoted(x)) return { text: x.text, node: x };
    if (ts.isNewExpression(x) && ts.isIdentifier(x.expression) && x.expression.text === "URL" && x.arguments && x.arguments[0]) { const u = constantText(x.arguments[0]); return u && { ...u, relative: x.arguments[1] && /import\.meta\.url/.test(x.arguments[1].getText()) }; }
    const t = ts.isIdentifier(x) || ts.isPropertyAccessExpression(x) ? ck.getTypeAtLocation(x) : null;
    return t && t.isStringLiteral() ? { text: t.value, node: null } : null;
  }
  // The parts of a computed address: a regular expression that says which files it may name, or null when no part is written.
  function pattern(x) {
    x = inside(x);
    const parts = [], read = (e) => {
      e = inside(e);
      const c = constantText(e);
      if (c) parts.push(c.text);
      else if (ts.isTemplateExpression(e)) { parts.push(e.head.text); for (const s of e.templateSpans) { read(s.expression); parts.push(s.literal.text); } }
      else if (ts.isBinaryExpression(e) && e.operatorToken.kind === S.PlusToken) { read(e.left); read(e.right); }
      else parts.push(null);
    };
    read(x);
    if (!parts.some((t) => t && /[^./]/.test(t.replace(/\?.*$/s, "")))) return null;
    let out = "", stop = false;
    for (const t of parts) { if (stop) break; if (t === null) { out += "[^/]*"; continue; } const cut = t.search(/[?#]/); if (cut >= 0) stop = true; out += escaped(cut >= 0 ? t.slice(0, cut) : t); }
    return out;
  }
  // The files that a pattern may name, from the folders where it may start.
  function candidates(p, starts) {
    const normal = (s) => { const out = []; for (const x of s.split("/")) { if (x === "\\.\\." && out.length) out.pop(); else if (x && x !== "\\.") out.push(x); } return out.join("/"); };
    for (const s of starts) { const re = new RegExp("^" + normal((p.startsWith("/") ? "" : escaped(s)) + "/" + p) + "$"), hit = own.filter((g) => !g.page && re.test(g.path)); if (hit.length) return hit; }
    return [];
  }

  const folderOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
  function readFile(g) {
    from = g;
    const names = index.names[g.path] ||= [], seen = new Set(), opaque = [], stringNames = new Set();
    const link = (node, kind, key, write) => {
      const [line, col] = nameAt(node, g), place = line + ":" + col;
      if (seen.has(place)) return;
      seen.add(place);
      names.push([line, col, kind === "g" ? "f" : kind, kind === "l" ? key : usr(key), ...(write ? [1] : [])]);
    };
    const step = (cur, name, pos, guards, targets, more) => { const [line, col] = at(g, pos); cur.steps.push({ name, line, col, target: targets[0], ...(targets.length > 1 ? { targets } : {}), ...more, ...(guards.length ? { guards } : {}) }); };
    const load = (cur, keys) => { cur.loads ||= []; for (const k of keys) if (!cur.loads.includes(k)) cur.loads.push(k); };
    const importUse = new Map();       // an import of names -> whether one of them serves as a value

    // A file that the text loads while it runs: import("m"), new Worker("m"), require("m"), addModule("m")…
    function loads(n, x, cur, guards, how) {
      const one = constantText(x), starts = how === "page" ? [...new Set([...[...(pagesOf.get(g.name) || [])].map((p) => folderOf(p.page)), folderOf(g.path)])] : [folderOf(g.path)];
      let to = null;
      if (one) {
        if (how === "page" && !one.relative) for (const s of starts) { to ||= moduleOf(/^\.?\.?\//.test(one.text) ? one.text : "./" + one.text, { path: s ? s + "/x" : "x" }); }
        to ||= moduleOf(how === "import" || /^\.?\.?\//.test(one.text) ? one.text : "./" + one.text, g);
        if (!to) return;
        imports.get(g).add(to);
        const lit = one.node && one.node.getSourceFile() === g.sf ? one.node : null, w = lit || inside(x);
        if (lit) link(lit, "f", to.key);
        step(cur, lit ? lit.text : written(w, g), startOf(w, g) + (lit ? 1 : 0), guards, [to.key], {});
        if (how === "import" && !saysWhatItTakes(n, aroundOf(n))) load(cur, exportsOf(to));
        return;
      }
      const p = pattern(x), list = p ? candidates(p, starts) : [], w = inside(x), quote = ts.isTemplateExpression(w) ? 1 : 0;
      for (const m of list) imports.get(g).add(m);
      if (list.length) {
        step(cur, g.text.slice(startOf(w, g) + quote, w.end - quote), startOf(w, g) + quote, guards, list.map((m) => m.key), { computed: true });
        if (how === "import" && !ts.isExpressionStatement(outside(ts.isAwaitExpression(n.parent) ? n.parent : n))) for (const m of list) load(cur, exportsOf(m));      // the compiler does not know which file it is, nor what is taken of it
      } else (index.unknown_imports ||= []).push([g.path, ...at(g, startOf(w, g)), shortened(written(w, g))]);
    }
    const aroundOf = (n) => { let p = n.parent; while (!ts.isSourceFile(p) && !(isFunction(p) && p.body)) p = p.parent; return p; };

    function name(n, cur, guards) {
      const p = n.parent;
      if (ts.isIdentifier(n)) index.count.names++;
      const { list, known } = meanings(n);
      if (!list.length) {
        if (!ts.isIdentifier(n)) return;
        const s = ck.getSymbolAtLocation(n);
        if (known) index.count.library++; else if (ts.isPropertyAccessExpression(p) && p.name === n) index.count.untyped++; else if (s) index.count.absent++; else index.count.unknown++;
        return;
      }
      if (ts.isIdentifier(n)) index.count.links++;
      const how = use(n), type = isType(n) || ts.isPartOfTypeQuery(n);
      // An accessor is run by what the text does: to read, or to write.
      const runs = list.filter((m) => { const a = m.kind === "f" && ts.isAccessor(m.decl) ? m.decl : null; return !a || a.name === n || (ts.isGetAccessor(a) ? how.read : how.write) || !list.some((o) => o !== m && ts.isAccessor(o.decl)); });
      const first = runs[0] || list[0];
      // The property of an object on the line that writes it leads nowhere else. A function is not written, nor what a name declares.
      if (first.kind !== "p" || first.decl !== p) link(n, first.kind, first.key, how.write && /[mpvl]/.test(first.kind) && first.decl.name !== n);
      // What makes an import run its module: a name of it that serves as a value.
      if (!type && !ts.isImportSpecifier(p) && !ts.isImportClause(p) && !ts.isNamespaceImport(p)) {
        const s0 = ts.isShorthandPropertyAssignment(p) ? ck.getShorthandAssignmentValueSymbol(p) : ts.isExportSpecifier(p) ? ck.getExportSpecifierLocalTargetSymbol(p) : ck.getSymbolAtLocation(n);
        for (const d of (s0 && s0.declarations) || []) if (ts.isImportSpecifier(d) || ts.isImportClause(d) || ts.isNamespaceImport(d)) importUse.set(ts.findAncestor(d, ts.isImportDeclaration), true);
      }
      if (type || ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p) || ts.isExportAssignment(p)) return;
      const out = ts.isBindingElement(p) && (p.propertyName === n || p.name === n), accessor = first.kind === "f" && ts.isAccessor(first.decl);
      if (ts.isDeclarationName(n) && !out && !ts.isShorthandPropertyAssignment(p)) return;
      if (how.write && !how.read && !accessor && !ts.isShorthandPropertyAssignment(p)) return;
      if (ts.isTypeOfExpression(p)) return;
      // The functions that this name may run: itself, those given for it.
      const e = callee(n), over = e !== n && e.expression.kind === S.SuperKeyword ? null : runs.filter((m) => given_to.has(m.key)), targets = runs.filter((m) => m.kind === "f" && !index.functions[m.key].module).map((m) => m.key);
      if (!targets.length && !(over && over.length)) return;
      const call = accessor || called(n), member = e !== n ? e.expression : null;
      step(cur, n.text, startOf(n, g), guards, targets.concat((over || []).map((m) => m.key).filter((k) => !targets.includes(k))),
        { ...(over && over.length ? { virtual: true } : {}), ...(member && member.kind === S.ThisKeyword ? { self: true } : {}), ...(call ? {} : { reference: true }) });
    }

    function walk(n, cur, guards) {
      if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) { if (n.text) name(n, cur, guards); return; }
      if (quoted(n) || n.kind === S.RegularExpressionLiteral || n.kind === S.TemplateHead || n.kind === S.TemplateMiddle || n.kind === S.TemplateTail || n.kind === S.JsxText) {
        opaque.push([n.kind === S.JsxText ? n.pos : startOf(n, g), n.end]);
        if (quoted(n) && ((ts.isElementAccessExpression(n.parent) && n.parent.argumentExpression === n) || (ts.isDeclarationName(n) && !ts.isModuleDeclaration(n.parent)))) name(n, cur, guards);
        return;
      }
      // What has no name of its own is named by its keyword: `constructor`, `default`, `class`.
      const own = entities.get(n), b0 = own && (isFunction(n) || ts.isClassLike(n) ? bearer(n) : n);
      if (own && (ts.isExportAssignment(b0) || isFunction(b0) || ts.isClassLike(b0)) && !nameNode(b0)) {
        const k = [...(ts.canHaveModifiers(b0) && ts.getModifiers(b0) || []), ...b0.getChildren(g.sf)].find((x) => x.kind === S.DefaultKeyword || x.kind === S.ConstructorKeyword || x.kind === S.ClassKeyword);
        if (k) link(k, own.kind, own.key);
      }
      if (isFunction(n)) {
        const e = n.body && entities.get(n);
        if (e) {
          const b = bearer(n), v = b !== n && (ts.isPropertyAssignment(b) || ts.isPropertyDeclaration(b)) ? b : ts.isObjectLiteralExpression(n.parent) ? n : null;
          // A function written as the value of a property, or passed: a step of the text that writes it. Of a field: see built().
          if (v && !ts.isPropertyDeclaration(v) && v.name) step(cur, textOfName(v.name), startOf(v.name, g) + (quoted(v.name) ? 1 : 0), guards, [e.key], { reference: true });
          else if (b === n && ts.isFunctionExpression(n)) { const o = outside(n), now = (ts.isCallExpression(o) || ts.isNewExpression(o)) && inside(o.expression) === n; step(cur, n.name.text, startOf(n.name, g), guards, [e.key], now ? {} : { reference: true }); }
          if (n.name && ts.isIdentifier(n.name) && b !== n) name(n.name, cur, guards);
          const rec = index.functions[e.key];
          if (ts.isConstructorDeclaration(n) && given_fields.has(rec.class)) load(rec, given_fields.get(rec.class));
          ts.forEachChild(n, (c) => (c === n.name && b !== n ? undefined : walk(c, rec, [])));
          return;
        }
        const said = n.body ? guardOfAnonymous(n, g) : null;
        ts.forEachChild(n, (c) => walk(c, cur, said && c === n.body ? [...guards, said] : guards));
        return;
      }
      if (ts.isClassLike(n)) {                                       // the fields first: a constructor runs what they are given
        const key = entities.get(n).key, inner = { steps: [], loads: [] };
        for (const m of n.members) if (ts.isPropertyDeclaration(m) && m.initializer && !(ts.getCombinedModifierFlags(m) & ts.ModifierFlags.Static)) {
          const v = inside(m.initializer);
          if (isFunction(v) && entities.has(v)) inner.loads.push(entities.get(v).key); else walk(m.initializer, inner, []);
        }
        given_fields.set(key, [...new Set([...inner.loads, ...inner.steps.flatMap((s) => s.targets || [s.target]).flatMap((k) => [k, ...(given_to.get(k) || [])])])].filter((k) => index.functions[k]));
        ts.forEachChild(n, (c) => (ts.isPropertyDeclaration(c) && c.initializer && !(ts.getCombinedModifierFlags(c) & ts.ModifierFlags.Static)
          ? ts.forEachChild(c, (x) => { if (x !== c.initializer) walk(x, cur, guards); else if (isFunction(inside(x)) && entities.has(inside(x))) walk(x, { steps: [] }, []); }) : walk(c, cur, guards)));
        return;
      }
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
        const m = n.moduleSpecifier && moduleOf(n.moduleSpecifier.text, g);
        if (m) {
          link(n.moduleSpecifier, "f", m.key);
          if (ts.isImportDeclaration(n) && !n.importClause) step(cur, n.moduleSpecifier.text, startOf(n.moduleSpecifier, g) + 1, guards, [m.key], {});
          else if (!(n.importClause || n).isTypeOnly) wanted.push([n, m]);
        }
      }
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
        const f = inside(n.expression), a = n.arguments || [];
        if (f.kind === S.ImportKeyword && a[0]) loads(n, a[0], cur, guards, "import");
        else if (ts.isIdentifier(f) && f.text === "require" && a.length === 1 && ts.isInJSFile(n) && constantText(a[0])) loads(n, a[0], cur, guards, "require");
        else if (a[0] && ((ts.isNewExpression(n) && ts.isIdentifier(f) && /^(Shared)?Worker$/.test(f.text)) || (ts.isPropertyAccessExpression(f) && /^addModule$|^register$/.test(f.name.text) && (f.name.text === "register" ? /serviceWorker$/ : /worklet$/i).test(f.expression.getText(g.sf))))) loads(n, a[0], cur, guards, "page");
        else if (ts.isIdentifier(f) && f.text === "importScripts") for (const x of a) loads(n, x, cur, guards, "script");
        const c = ts.isNewExpression(n) ? real(ck.getSymbolAtLocation(f)) : f.kind === S.SuperKeyword ? ck.getTypeAtLocation(f).symbol : null;
        for (const d of ((c && c.declarations) || []).map((x) => (ts.isVariableDeclaration(x) && x.initializer ? inside(x.initializer) : x))) if (ts.isClassLike(d) && entities.has(d)) {
          const b = built(d), w = ts.isPropertyAccessExpression(f) ? f.name : f;
          if (b.key) step(cur, f.kind === S.SuperKeyword ? "super" : w.text, startOf(w, g), guards, [b.key], {});
          later2.push([cur, d]);
          break;
        }
      }
      if (quoted(n) === false && ts.isLiteralTypeNode(n) && quoted(n.literal)) { opaque.push([startOf(n, g), n.end]); return; }
      ts.forEachChild(n, (c) => { const said = guardOf(n, c, g); walk(c, cur, said ? [...guards, said] : guards); });
    }
    const wanted = [];
    const mod = index.functions[g.key];
    for (const s of g.sf.statements) walk(s, mod, []);
    // An import in TypeScript that only brings types is not there when the program runs.
    for (const [n, m] of wanted) if (ts.isExportDeclaration(n) || ts.isInJSFile(n) || importUse.has(n)) load(mod, [m.key]);

    // The lines of the module that the texts it declares show.
    const folds = [];
    const fold = (n) => {
      const e = entities.get(n), b = e && e.kind !== "m" && (isFunction(n) || ts.isClassLike(n) || ts.isInterfaceDeclaration(n) || ts.isEnumDeclaration(n) || ts.isTypeAliasDeclaration(n)) ? whole(isFunction(n) || ts.isClassLike(n) ? bearer(n) : n) : null;
      if (!b) { ts.forEachChild(n, fold); return; }
      const line = lineOf(g, startOf(b, g)), end = lineOf(g, b.end), rest = g.text.slice(b.end, g.lines[end] === undefined ? g.text.length : g.lines[end]);
      const last = /^[\s,;)\]}]*(\/\/.*|\/\*.*\*\/\s*)?$/.test(rest) && !/[)\]}]/.test(rest.replace(/\/[/*].*/, "")) ? end : end - 1;
      if (last > line) folds.push([line + 1, last]);
    };
    ts.forEachChild(g.sf, fold);
    // But a line that the module itself runs something from (the field of a class, once for all) stays.
    for (const s of mod.steps) for (const [i, [a, b]] of folds.entries()) if (s.line >= a && s.line <= b) { folds.splice(i, 1, ...[[a, s.line - 1], [s.line + 1, b]].filter(([x, y]) => y >= x)); break; }
    if (folds.length) mod.folds = folds;

    // Where the comments and the literal texts are: [line, column, last line, column after it, 1 for a comment].
    const marks = index.marks[g.path] ||= [], mark = (a, b, comment) => marks.push([...at(g, a), ...at(g, b), comment]);
    opaque.sort((a, b) => a[0] - b[0]);
    let done = g.span ? g.span[0] : 0;
    const shebang = ts.getShebang(g.text);
    if (shebang) { mark(0, shebang.length, 1); done = shebang.length; }
    const comments = (a, b) => { for (const m of g.text.slice(a, b).matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g)) mark(a + m.index, a + m.index + m[0].replace(/\r$/, "").length, 1); };
    for (const [a, b] of opaque) { if (a > done) comments(done, a); if (b > a) mark(a, b, 0); done = Math.max(done, b); }
    comments(done, g.span ? g.span[1] : g.text.length);
  }
  const later2 = [];                   // [the text, the class it makes]: what the fields of the class are given, once all are read
  own.forEach((g, i) => {
    // What the parser could not make sense of; a file that the reader itself fails on is lost, and said so.
    if (g.sf.parseDiagnostics.length && !g.page) index.errors.push({ file: g.path, errors: g.sf.parseDiagnostics.length, first: "l. " + lineOf(g, g.sf.parseDiagnostics[0].start) + ", " + ts.flattenDiagnosticMessageText(g.sf.parseDiagnostics[0].messageText, " ") });
    try { readFile(g); } catch (e) { index.lost.push({ file: g.path, why: String((e && e.message) || e) }); }
    progress(i + 1, own.length);
  });
  for (const [cur, d] of later2) { const { loads } = built(d); if (loads.length) { cur.loads ||= []; for (const k of loads) if (!cur.loads.includes(k)) cur.loads.push(k); } }
  for (const c in index.classes) for (const f of given_fields.get(c) || []) for (const m of [index.functions[c + ".constructor"]]) if (m && !(m.loads ||= []).includes(f)) m.loads.push(f);

  const byPlace = (a, b) => a[0] - b[0] || a[1] - b[1];
  for (const p in index.names) index.names[p].sort(byPlace);
  for (const p in index.marks) index.marks[p].sort(byPlace);
  for (const f of Object.values(index.functions)) { f.steps.sort((a, b) => a.line - b.line || a.col - b.col); if (f.loads && !f.loads.length) delete f.loads; }

  // Where a reading may start: the scripts of the pages, and the modules that no other one loads.
  const keyFor = (name) => given.get(name).key, loaded = new Set([...imports].flatMap(([g, s]) => [...s].filter((m) => m !== g).map((m) => m.key))), shown = new Set(pages.flatMap((p) => p.scripts.map((s) => keyFor(s.name))));
  index.pages = pages.map((p) => ({ page: p.page, scripts: p.scripts.map((s) => keyFor(s.name)) }));
  // A page is a text whose steps are its scripts, in the order where the browser finds them; what is written in a script has its card.
  for (const { page, html, scripts } of pages) {
    const starts = [0], steps = [], folds = [], marks = index.marks[page] ||= [], names = index.names[page] ||= [];
    for (let i = html.indexOf("\n"); i >= 0; i = html.indexOf("\n", i + 1)) starts.push(i + 1);
    const line = (i) => { let lo = 0, hi = starts.length; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (starts[mid] <= i) lo = mid; else hi = mid; } return lo + 1; };
    const place = (i) => [line(i), i - starts[line(i) - 1] + 1];
    for (const s of scripts) {
      const [l, c] = place(s.at), key = keyFor(s.name);
      steps.push({ name: s.said, line: l, col: c, targets: [key] });
      names.push([l, c, "f", usr(key)]);
      if (s.a !== undefined && line(s.b) > line(s.a) + 1) folds.push([line(s.a) + 1, line(s.b) - 1]);
    }
    for (const m of html.matchAll(/<!--[\s\S]*?-->/g)) if (!scripts.some((s) => m.index >= s.a && m.index < s.b)) marks.push([...place(m.index), ...place(m.index + m[0].length), 1]);
    marks.sort(byPlace);
    names.sort(byPlace);
    index.functions[page] = { name: page.slice(page.lastIndexOf("/") + 1), qname: page, file: page, line: 1, end: starts.length - (html.endsWith("\n") && starts.length > 1 ? 1 : 0), kind: "page", module: true, page: true, steps, ...(folds.length ? { folds } : {}) };
  }
  index.roots = own.filter((g) => !g.page && !loaded.has(g.key) && !shown.has(g.key)).map((g) => g.key);
  return { index, plan: what };
}

// Judge the links of the TypeScript reader (web/ts/read.js) against the language service of TypeScript, the one of the
// editors: for every identifier of every file, what "go to definition" answers is what the index says, or the two say nothing
// of the project.
//
//   node tests/liens-ts.mjs PROJECT [ariane.json]
//
// The service is asked, not the reader's program: the files, and where a module leads, are all they share. What may differ is
// written here, and counted:
//   a relay        the service stops at a line that only passes a name on ({ close } written in an object, `export { a as b }`,
//                  `const { heavy } = …`): asked again from there, it leads where the index does
//   a declaration  the name that declares a thing is a link to itself in the index; the service gives instead what a type
//                  expects there, or nothing; and the other way round for the property of an object, when one of the two finds
//                  the type that is expected and the other does not
//   a library      that is not there: the service stops at the line that imports it
//   a comment      types a value (JSDoc): the service leads into the comment; the index does not
//   an expected type  of an object written in a generic call: what the compiler answers depends on what it was asked before,
//                  and the service may find it for one property of the object and not for the next one
//   a label        of a loop is not an entity
// The scripts of a page are read with it alone: a service for each page that has some, and one for all the rest.
import fs from "node:fs";
import path from "node:path";
import ts from "../web/vendor/typescript.js";
import { read } from "../web/ts/read.js";
import { scriptsOf, textOf } from "../web/ts/files.js";
import { filesOf, libs } from "./projet.mjs";

const root = process.argv[2], files = filesOf(root), settings = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : {};
const { index, plan } = read(ts, libs, files, settings);

// The program of the service: the same files, a script of a page being the page with all the rest blank.
const pageOf = new Map();                // a script written in a page -> the page
const texts = new Map([...plan.code, ...plan.types].map((p) => ["/" + p, textOf(files.get(p))])), pathOf = new Map([...texts.keys()].map((f) => [f, f.slice(1)])), read_ = new Set(plan.code.map((p) => "/" + p));
for (const page of plan.pages) {
  const html = textOf(files.get(page)), blank = (s) => s.replace(/[^\n]/g, " ");
  let i = 0;
  for (const s of scriptsOf(html)) if (s.src === null && html.slice(s.a, s.b).trim()) { const f = "/" + page + "." + ++i + ".js"; texts.set(f, blank(html.slice(0, s.a)) + html.slice(s.a, s.b) + blank(html.slice(s.b))); pathOf.set(f, page); read_.add(f); pageOf.set(f, page); }
}
const lib = (f) => (f.startsWith("/lib/") ? libs[f.slice(5)] : undefined), text = (f) => texts.get(f) ?? lib(f);
// The scripts that share their names on the pages where `f` is not: another page's.
const pagesWith = (p) => index.pages.filter((x) => x.scripts.some((s) => index.functions[s].file === p)).map((x) => x.page);
const registry = ts.createDocumentRegistry(), serviceOf = (page) => ts.createLanguageService({
  getCompilationSettings: () => ({ target: 99, module: 99, moduleResolution: 100, allowJs: true, noEmit: true, skipLibCheck: true, types: [], allowImportingTsExtensions: true, allowArbitraryExtensions: true, jsx: 1, experimentalDecorators: true, strict: true }),
  getScriptFileNames: () => [...texts.keys()].filter((f) => (pageOf.has(f) ? pageOf.get(f) === page : !page || !pagesWith(pathOf.get(f)).length || pagesWith(pathOf.get(f)).includes(page))), getScriptVersion: () => "1", getScriptSnapshot: (f) => (text(f) === undefined ? undefined : ts.ScriptSnapshot.fromString(text(f))),
  getCurrentDirectory: () => "/", getDefaultLibFileName: () => "/lib/lib.esnext.full.d.ts", fileExists: (f) => text(f) !== undefined, readFile: text, directoryExists: () => true, getDirectories: () => [], useCaseSensitiveFileNames: () => true,
  resolveModuleNameLiterals: (names, from) => names.map((n) => { const to = pathOf.has(from) ? plan.resolve(n.text, pathOf.get(from)) : null; return { resolvedModule: to ? { resolvedFileName: "/" + to, extension: ts.extensionFromPath(to), isExternalLibraryImport: false } : undefined }; }),
}, registry);
let service = null, program = null;

const starts = new Map(), startsOf = (f) => { if (!starts.has(f)) { const t = text(f), s = [0]; for (let i = t.indexOf("\n"); i >= 0; i = t.indexOf("\n", i + 1)) s.push(i + 1); starts.set(f, s); } return starts.get(f); };
const place = (f, pos) => { const s = startsOf(f); let lo = 0, hi = s.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= pos) lo = m; else hi = m; } return pathOf.get(f) + ":" + (lo + 1) + ":" + (pos - s[lo] + 1); };

// Where the index says that a thing is declared: the place of its name, or the line of its text when it has none.
const recordOf = new Map();
for (const t of ["functions", "classes", "typedefs", "enums", "variables", "properties"]) for (const [k, r] of Object.entries(index[t])) recordOf.set(k, r);
for (const c of Object.values(index.classes)) { for (const f of c.fields) recordOf.set(f.usr, { file: c.file, line: f.line, name_at: [f.line, f.col] }); for (const m of c.methods) recordOf.set(m.usr, { file: c.file, ...m }); }
for (const e of Object.values(index.enums)) for (const k of e.constants) recordOf.set(k.usr, { file: e.file, ...k });
const links = new Map();
for (const p in index.names) for (const [line, col, kind, key] of index.names[p]) {
  const r = kind === "l" ? null : recordOf.get(index.usrs[key]);
  links.set(p + ":" + line + ":" + col, kind === "l" ? { file: p, line: key } : { file: r.file, line: r.line, at: r.name_at ? r.file + ":" + r.name_at.join(":") : null, module: r.module, end: r.end });
}

const count = { names: 0, "same place": 0, "no link, nor for the service": 0, "a relay": 0, "a declaration": 0, "a library": 0, "a comment": 0, "an expected type": 0, "a label": 0 }, wrong = [];
// Whether a definition is in a comment: outside the tokens of the text.
function inComment(d) {
  const sf = program.getSourceFile(d.fileName), x = ts.getTokenAtPosition(sf, d.textSpan.start);
  return x.getStart(sf) > d.textSpan.start || !!ts.findAncestor(x, ts.isJSDoc);
}
function definitions(f, pos) { return (service.getDefinitionAtPosition(f, pos) || []).filter((d) => read_.has(d.fileName)); }
// Does a definition of the service lie where the index says? A declaration without a name (a constructor, a default) by its lines.
function agrees(d, link, name) {
  const at = place(d.fileName, d.textSpan.start), [, line] = /:(\d+):\d+$/.exec(at);
  if (pathOf.get(d.fileName) !== link.file) return false;
  if (link.module) return d.textSpan.start === 0 || d.kind === "module" || d.kind === "script";
  if (link.at) {
    if (at === link.at || link.at === place(d.fileName, d.textSpan.start + 1)) return true;
    const sf = program.getSourceFile(d.fileName), f = ts.findAncestor(ts.getTokenAtPosition(sf, d.textSpan.start), (x) => ts.isArrowFunction(x) || ts.isFunctionExpression(x));      // the function itself, for a name that is called
    const b = f && f.getStart(sf) === d.textSpan.start && ts.findAncestor(f, (x) => ts.isVariableDeclaration(x) || ts.isPropertyDeclaration(x) || ts.isPropertyAssignment(x) || ts.isBinaryExpression(x));
    const w = b && (b.name || (ts.isAccessExpression(b.left) ? b.left.name || b.left.argumentExpression : b.left));
    return !!w && place(d.fileName, w.getStart(sf)) === link.at;
  }
  return +line === link.line || (link.end !== undefined && +line >= link.line && +line <= link.end);
}
// The files of the pages last: those that share the names of their page with the scripts written in it.
const groups = new Map();
for (const f of read_) { const own = pageOf.get(f) ?? (pagesWith(pathOf.get(f)).length === 1 && index.pages.length > 1 ? pagesWith(pathOf.get(f))[0] : ""); (groups.get(own) || groups.set(own, []).get(own)).push(f); }
for (const [page, list] of groups) { service = serviceOf(page); program = service.getProgram(); for (const f of list) judgeFile(f); }
function judgeFile(f) {
  const sf = program.getSourceFile(f);
  const look = (n) => {
    if ((ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) && n.text) judge(n);
    ts.forEachChild(n, look);
  };
  const judge = (n) => {
    count.names++;
    const pos = n.getStart(sf), here = place(f, pos), link = links.get(here), found = definitions(f, pos), own = found.filter((d) => !(d.fileName === f && d.textSpan.start === pos));
    if (!link) {
      if (!own.length) { count["no link, nor for the service"]++; return; }
      const at = own.map((d) => ts.getTokenAtPosition(program.getSourceFile(d.fileName), d.textSpan.start));
      if (found.length > own.length && own.every((d, i) => at[i].text === n.text) && ts.isAccessExpression(n.parent)) { count["a declaration"]++; return; }      // a property written in two places: here is one
      if (at.every((x) => ts.isLabeledStatement(x.parent))) { count["a label"]++; return; }
      if (at.every((x, i) => inComment(own[i]) || ts.findAncestor(x, (a) => ts.isImportDeclaration(a) || (ts.isVariableDeclaration(a) && ts.isInJSFile(a) && a.initializer && /^require\(/.test(a.initializer.getText()))))) { count["a library"]++; return; }
      if (own.every((d) => inComment(d))) { count["a comment"]++; return; }
      if (n.text === "module" && at.every((x) => x.text === "module")) { count["a library"]++; return; }             // the `module` of Node, that nothing declares
      if (ts.isObjectLiteralElement(n.parent) && n.parent.name === n && ts.findAncestor(n, ts.isCallExpression) && at.every((x) => ts.isPropertySignature(x.parent) || ts.isPropertyDeclaration(x.parent))) { count["an expected type"]++; return; }
      wrong.push([here, n.text, "no link", own.map((d) => place(d.fileName, d.textSpan.start)).join(" "), at.map((x) => ts.SyntaxKind[x.parent.kind]).join(" ")]);
      return;
    }
    if (found.some((d) => agrees(d, link, n.text))) { count["same place"]++; return; }
    if (ts.isDeclarationName(n) && link.file === pathOf.get(f) && link.end !== undefined && +here.split(":").at(-2) >= link.line && +here.split(":").at(-2) <= link.end && found.some((d) => d.fileName === f && d.textSpan.start === pos) && ts.isFunctionExpression(n.parent)) { count["a declaration"]++; return; }      // const f = function g() {}
    if (link.at === here || (!link.at && link.file === pathOf.get(f) && link.line === +here.split(":").at(-2) && ts.isDeclarationName(n))) { count["a declaration"]++; return; }
    if (found.length && found.every(inComment)) { count["a comment"]++; return; }
    const back = ts.isObjectLiteralElement(n.parent) && n.parent.name === n && found.every((d) => d.fileName === f && d.textSpan.start === pos) && link.at && new RegExp("^" + n.text + ":").test(texts.get("/" + link.file)?.slice(startsOf("/" + link.file)[+link.at.split(":").at(-2) - 1] + +link.at.split(":").at(-1) - 1).replace(/^([\w$]+)[?!]?/, "$1") || "");
    if (back) { count["a declaration"]++; return; }                                                   // here it is the index that knows the type that is expected
    const seen = new Set(), queue = [...found];                  // where the definitions lead, asked again
    for (const d of queue) {
      const k = d.fileName + ":" + d.textSpan.start;
      if (seen.has(k) || seen.size > 40) continue;
      seen.add(k);
      if (agrees(d, link, n.text)) { count["a relay"]++; return; }
      queue.push(...definitions(d.fileName, d.textSpan.start));
      const line = text(d.fileName).slice(d.textSpan.start), value = /^(?:[\w$]+|"[^"\n]*"|'[^'\n]*')\s*:\s*(?:[\w$]+\.)*/.exec(line);       // { close: shut }: the value
      if (value) queue.push(...definitions(d.fileName, d.textSpan.start + value[0].length));
    }
    wrong.push([here, n.text, "index " + (link.at || link.file + ":" + link.line), "service " + (found.map((d) => place(d.fileName, d.textSpan.start)).join(" ") || "nothing")]);
  };
  look(sf);
}
console.log(path.basename(root) + " : " + count.names + " identificateurs, écart " + wrong.length + " (" + Object.entries(count).slice(1).filter(([, v]) => v).map(([k, v]) => k + " " + v).join(", ") + ")");
const shown = process.env.ALL ? wrong : wrong.slice(0, 30);
for (const w of shown) console.log("   " + w.join("  "));
process.exitCode = wrong.length ? 1 : 0;

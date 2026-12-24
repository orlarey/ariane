#!/usr/bin/env node
// Judge of the fingerprints of TypeScript and JavaScript, and of the lines of code that a draw counts, against RELIRE-LE-CODE.md.
//
//   prints-ts.mjs PROJECT MODEL.json PAGE.html          what page-ts.mjs made of PROJECT
//
// Every text of the model that the page holds: its lexemes are the tokens of the TypeScript parser, asked here again, file
// by file; nothing between two of them but blanks and comments. The two fingerprints made of them, and the lines that
// hold one, are those of the page. This judges the marks of the reader too: a comment taken for code, or a regular expression for a comment,
// would show.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "../web/vendor/typescript.js";
import { scriptsOf } from "../web/ts/files.js";
import { filesOf } from "./projet.mjs";
const require = createRequire(import.meta.url), { launch } = require("./browser.js"), N = require("../web/notes.js"), S = ts.SyntaxKind;

const [project, file, html] = process.argv.slice(2), files = filesOf(project), M = JSON.parse(fs.readFileSync(file, "utf8"));

// The tokens of a file: [from, to, whether it is one text: a string, a regular expression, a part of a template], in their order; and its comments.
const known = new Map();
function tokensOf(p) {
  if (known.has(p)) return known.get(p);
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(files.get(p)), tokens = [], comments = [];
  const parse = (name, a, b) => {
    const sf = ts.createSourceFile(name, text.slice(0, a).replace(/[^\n]/g, " ") + text.slice(a, b), ts.ScriptTarget.Latest, true), before = (from, to) => {
      const s = sf.text.slice(from, to), lead = /^#!.*/.exec(from === 0 ? s : "");
      for (const m of s.matchAll(/\/\/.*|\/\*[\s\S]*?\*\//g)) if (!lead || m.index >= lead[0].length) comments.push([from + m.index, from + m.index + m[0].replace(/\r$/, "").length]);
      if (lead) comments.push([0, lead[0].length]);
      const left = (lead ? s.slice(lead[0].length) : s).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "").trim();
      if (left && left !== "\uFEFF") throw new Error(p + ": « " + left.slice(0, 80) + " » is between two tokens");
    };
    const look = (n) => {
      if (n.kind >= S.FirstJSDocNode && n.kind <= S.LastJSDocNode) return;
      const kids = n.getChildren(sf).filter((k) => !(k.kind >= S.FirstJSDocNode && k.kind <= S.LastJSDocNode));
      if (kids.length || n.kind === S.SyntaxList) { kids.forEach(look); return; }
      const at = n.kind === S.JsxText ? n.pos : n.getStart(sf);
      if (n.kind !== S.JsxText) before(n.pos, at);
      if (n.end > at) tokens.push([at, n.end, ts.isStringLiteralLike(n) || n.kind === S.RegularExpressionLiteral || n.kind === S.JsxText || (n.kind >= S.TemplateHead && n.kind <= S.TemplateTail)]);
    };
    look(sf);
  };
  if (/\.html?$/i.test(p)) {
    let done = 0;
    const plain = (a, b) => { for (const m of text.slice(a, b).matchAll(/<!--[\s\S]*?-->/g)) comments.push([a + m.index, a + m.index + m[0].length]); };
    for (const s of scriptsOf(text)) if (s.src === null && text.slice(s.a, s.b).trim()) { plain(done, s.a); parse("/" + p + ".js", s.a, s.b); done = s.b; }
    plain(done, text.length);
    // The page around them has no tokens: what is left of it, once its comments are out.
    const taken = [...tokens, ...comments].sort((a, b) => a[0] - b[0]);
    let at = 0;
    for (const [a, b] of [...taken, [text.length, text.length]]) { if (a > at) tokens.push([at, a, false]); at = Math.max(at, b); }
  } else parse("/" + p, 0, text.length);
  const starts = [0];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  known.set(p, { text, starts, tokens: tokens.sort((a, b) => a[0] - b[0]), comments: comments.sort((a, b) => a[0] - b[0]) });
  return known.get(p);
}

// The lexemes of a piece without texts nor comments: names, numbers, and the operators of several characters.
const split = (t) => N.lexemes(t, []).code;
function printed(rec, name) {
  const { text, starts, tokens, comments } = tokensOf(M.files[rec.f]), a = starts[rec.l - 1], b = rec.e < starts.length ? starts[rec.e] - 1 : text.length;
  const folded = new Set((rec.z || []).flatMap(([x, y]) => Array.from({ length: y - x + 1 }, (_, i) => x + i)));
  const line = (i) => { let lo = 0, hi = starts.length; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (starts[mid] <= i) lo = mid; else hi = mid; } return lo + 1; };
  const code = [], held = new Set(), said = [], unfold = (from, to) => text.slice(from, to).split("\n").map((l, i) => (folded.has(line(from) + i) ? "" : l.replace(/\r$/, ""))).join("\n");
  const hold = (from, t) => t.split("\n").forEach((l, i) => { if (l.trim()) held.add(line(from) + i); });
  // A token cut by the first line or the last one of the text is read there as it can be: the same rule on what is left of it.
  for (const [x, y, one] of tokens) {
    if (y <= a || x >= b) continue;
    const from = Math.max(a, x), t = unfold(from, Math.min(b, y)), whole = one && x >= a && y <= b && !folded.has(line(x));
    if (whole) code.push(t); else code.push(...split(t));
    hold(from, t);
  }
  for (const [x, y] of comments) if (x >= a && y <= b && !folded.has(line(x))) said.push(unfold(x, y));
  const h = N.digest(code.map((t) => (t === name ? "\u0001" : t)).join("\u0000"));
  return { h, c: N.digest([rec.c, rec.c2 && rec.c2[0], ...said].filter(Boolean).map((t) => N.words(t).join(" ")).filter(Boolean).join("\u0000")), lines: held.size };
}

const browser = await launch(), page = await browser.newPage();
await page.goto("file://" + path.resolve(html));
await page.waitForFunction(() => window.table && window.table.prints);
const { prints, population } = await page.evaluate(() => ({ prints: window.table.prints(), population: window.table.population() })), lines = new Map(population.map((f) => [f.id, f.lines]));
await browser.close();
const all = [...M.functions, ...M.classes, ...M.typedefs, ...M.enums, ...M.variables], byId = new Map(prints.filter(Boolean).map((p) => [p.id, p]));
let judged = 0, failures = 0;
const fail = (rec, what) => { if (failures++ < 20) console.log("FAILED: " + M.files[rec.f] + ":" + rec.l + " " + rec.q + ": " + what); };
for (const rec of all) {
  const p = byId.get(rec.u);
  if (!p) continue;
  judged++;
  const is = printed(rec, rec.n || rec.q.split(".").pop());
  if (is.h !== p.h) fail(rec, "h, its lexemes");
  if (is.c !== p.c) fail(rec, "c, its comments");
  if (lines.has(rec.u) && lines.get(rec.u) !== is.lines) fail(rec, lines.get(rec.u) + " lines of code, " + is.lines + " here");
}
if (!judged) { console.log("FAILED: nothing judged"); failures++; }
console.log((failures ? failures + " failures, " : "ok: ") + judged + " texts of " + path.basename(path.resolve(project)) + ", " + population.length + " in a draw");
process.exit(failures ? 1 : 0);

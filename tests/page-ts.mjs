#!/usr/bin/env node
// The model of a TypeScript or JavaScript project, and the page that shows it alone: what tests/pile.js, prints.py and
// draw.py judge.
//
//   page-ts.mjs PROJECT OUT.json [OUT.html] [--settings ariane.json] [--from KEY]...
//
// PROJECT: a folder that git follows, or any other. The points of departure are those asked for, else the pages, else the
// modules that nothing imports.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ts from "../web/vendor/typescript.js";
import { read } from "../web/ts/read.js";
import { model } from "../web/cxx/model.js";
import { HERE, filesOf, libs } from "./projet.mjs";

const args = process.argv.slice(2), from = [];
let settings = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from") { from.push(args[i + 1]); args.splice(i--, 2); }
  else if (args[i] === "--settings") { settings = JSON.parse(fs.readFileSync(args[i + 1], "utf8")); args.splice(i--, 2); }
}
const [project, out, html] = args, files = filesOf(project);
const { index } = read(ts, libs, files, settings), pages = index.pages.map((p) => p.page);
const m = model(index, files, { entries: from.length ? from : pages.length ? pages : index.roots, source: { describe: path.basename(path.resolve(project)) } });
fs.writeFileSync(out, JSON.stringify(m));
if (html) execFileSync("python3", ["-c", "import json,sys; sys.path.insert(0,sys.argv[1]); from page import standalone_page as p; open(sys.argv[3],'w',encoding='utf-8').write(p(json.load(open(sys.argv[2],encoding='utf-8')),sys.argv[4]))",
  path.join(HERE, "../extract"), out, html, path.join(HERE, "../web/index.html")]);
console.log(path.basename(out) + ": " + m.source.functions + " fonctions et modules atteints, " + m.functions.length + " textes de fonctions, " + (fs.statSync(out).size / 1e6).toFixed(1) + " Mo");

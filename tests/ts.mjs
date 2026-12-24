#!/usr/bin/env node
// Judge of the TypeScript reader (web/ts/read.js) on a small project whose facts are known: its entities, their steps with
// the conditions of the text, what each reaches without a step, its data, its pages, and what every name means. They are in
// projet-ts.txt, read by a person; a rule that changes makes a difference there, to be read again.
//
//   ts.mjs [--write]
import fs from "node:fs";
import path from "node:path";
import ts from "../web/vendor/typescript.js";
import { read } from "../web/ts/read.js";
import { HERE, filesOf, libs } from "./projet.mjs";

const files = filesOf(path.join(HERE, "projet-ts")), { index, plan } = read(ts, libs, files, {}), out = [], say = (...x) => out.push(x.filter(Boolean).join("  "));
const one = (t) => t && "// " + t.replace(/\s+/g, " ");

say("# Les fonctions et les modules, avec leurs pas");
for (const [k, f] of Object.entries(index.functions)) {
  say("", k + " " + f.line + "-" + f.end, f.kind, f.class && "de " + f.class, f.folds && "replis " + f.folds.map((x) => x.join("-")).join(","), f.overrides && "redéfinit " + f.overrides.join(", "), one(f.comment));
  for (const s of f.steps) say("  ", s.line + ":" + s.col, s.name, s.reference && "(valeur)", s.virtual && "(redéfinie)", s.self && "(sur le même objet)", s.computed && "(calculé)", "→ " + (s.targets || [s.target]).join(" | "), s.guards && "[" + s.guards.join(" ; ") + "]");
  if (f.loads && f.loads.length) say("  ", "atteint " + f.loads.join(", "));
}
for (const [t, title] of [["classes", "Les classes et les interfaces"], ["typedefs", "Les types"], ["enums", "Les énumérations"], ["variables", "Les variables des modules"], ["properties", "Les propriétés sans classe"]]) {
  say("\n# " + title);
  for (const [k, r] of Object.entries(index[t])) {
    say("", k + " " + r.line + (r.end ? "-" + r.end : ""), r.kind, r.type && ": " + r.type, r.holder && "dans " + r.holder[1], r.bases && r.bases.length && "de " + r.bases.join(", "), one(r.comment));
    for (const x of r.fields || []) say("  ", "champ " + x.name, "l. " + x.line, x.type && ": " + x.type, x.class && "= " + x.class);
    if (r.methods && r.methods.length) say("  ", "méthodes " + r.methods.map((x) => x.name).join(", "));
    if (r.constants) say("  ", "constantes " + r.constants.map((x) => x.name).join(", "));
  }
}
say("\n# Les pages, les modules que rien n'importe, ce qui est écarté");
for (const p of index.pages) say("", p.page, p.scripts.join(", "));
say("", "racines", index.roots.join(", "));
say("", "écartés", JSON.stringify(plan.aside));
say("", "comptes", JSON.stringify(index.count));
say("\n# Les noms, ligne par ligne : le nom, = s'il est écrit, sa sorte et ce qu'il nomme");
for (const p of Object.keys(index.names)) {
  const lines = new TextDecoder().decode(files.get(p)).split("\n"), by = new Map();
  for (const [line, col, kind, key, w] of index.names[p]) {
    if (!by.has(line)) by.set(line, []);
    by.get(line).push((/["'`]/.test(lines[line - 1][col - 2]) ? /^[^"'`]+/ : /^[#\w$]+/).exec(lines[line - 1].slice(col - 1))[0] + (w ? "=" : "") + "→" + kind + ":" + (kind === "l" ? key : index.usrs[key].replace(p, "")));
  }
  say("\n" + p, "marques " + index.marks[p].map(([a, b, c, d, comment]) => (comment ? "c" : "t") + a + ":" + b + "-" + (c === a ? "" : c + ":") + d).join(" "));
  for (const [line, list] of by) say("  " + line + "| " + lines[line - 1].trim(), "\n     ", ...list);
}
const known = path.join(HERE, "projet-ts.txt"), text = out.map((l) => l.trimEnd()).join("\n") + "\n";
if (process.argv.includes("--write")) { fs.writeFileSync(known, text); process.exit(0); }
const was = fs.readFileSync(known, "utf8").split("\n"), is = text.split("\n"), gone = was.filter((l) => !is.includes(l)), come = is.filter((l) => !was.includes(l));
for (const l of gone.slice(0, 40)) console.log("- " + l);
for (const l of come.slice(0, 40)) console.log("+ " + l);
const same = was.join("\n") === text;
console.log(same ? "projet-ts : " + Object.keys(index.functions).length + " fonctions et modules, " + index.count.names + " noms, tels que relus" : "projet-ts : " + gone.length + " lignes en moins, " + come.length + " en plus");
process.exit(same ? 0 : 1);

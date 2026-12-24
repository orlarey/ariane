// Where the reading of a project starts, and what is said of it at the end: for the page (project.js) and for the
// tool that makes the models in advance (reader/ready.mjs).

import { counts } from "../language.js";

const MAIN = /^[ \t]*(?:extern[ \t]+"C"[ \t]+)?(?:int|auto|void)\s+(?:\w+\s+)?main\s*\(/m;

// The units that define a function main, by their text.
export const mainsOf = (units, text) => units.map((u) => u.file).filter((f) => /\bmain\b/.test(text(f)) && MAIN.test(text(f)));

// The keys of the functions that these names mean, among those read so far: a key, a qualified name, that
// name with its file before it (file#name), or the end of a name.
export function resolve(names, index) {
  const out = [], table = index.tables.functions;
  for (const name of names) {
    if (table.has(name)) { out.push(name); continue; }
    const cut = name.lastIndexOf("#"), file = cut > 0 ? name.slice(0, cut) : null, q = cut > 0 ? name.slice(cut + 1) : name;
    for (const [key, [, f]] of table) if ((file === null || f.file === file) && (f.qname === q || f.qname.endsWith("::" + q))) { out.push(key); break; }
  }
  return out;
}

// What the settings show of a reading: how many units, what is aside, missing, lost or read with errors, the options.
export const reportOf = (commands, files, run, settings) => ({
  language: "c++", counts: counts([...files.keys()], settings),
  units: commands.units.length, files: [...files.values()].filter(Boolean).length, aside: commands.aside, missing: commands.missing.slice(0, 200), macros: commands.macros.project,
  lost: run.lost, errors: [...run.index.units.values()].filter((u) => typeof u.errors === "number" && u.errors > 0).map((u) => ({ file: u.file, errors: u.errors, first: u.first_error || "" })),
  settings,
});

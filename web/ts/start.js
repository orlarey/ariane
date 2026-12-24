// Where the reading of a TypeScript or JavaScript project starts, and what is said of it at the end: for the page
// (../project.js) and for the tool that makes the models in advance (reader/ready.mjs).
import { counts } from "../language.js";

// The keys of the texts that these names mean: a key, a qualified name with its file or without it, or the end of one.
export function resolve(names, index) {
  const out = [], all = Object.entries(index.functions);
  for (const name of names) {
    if (Object.hasOwn(index.functions, name)) { out.push(name); continue; }
    const cut = name.lastIndexOf("#"), file = cut > 0 ? name.slice(0, cut) : null, q = cut > 0 ? name.slice(cut + 1) : name;
    const hit = all.find(([, f]) => (file === null || f.file === file) && (f.qname === q || f.qname.endsWith((f.module ? "/" : ".") + q)));
    if (hit) out.push(hit[0]);
  }
  return out;
}

// What can be entered, the pages first, then the modules that no other one loads, those that reach the most first:
// { name, q, file, reach: how many texts it reaches, page }.
export function starts(index) {
  const F = index.functions, to = (u) => [...F[u].steps.flatMap((s) => s.targets || [s.target]), ...(F[u].loads || [])].filter((t) => t && F[t]);
  const reach = (key) => { const seen = new Set([key]), todo = [key]; while (todo.length) for (const t of to(todo.pop())) if (!seen.has(t)) { seen.add(t); todo.push(t); } return seen.size; };
  const pages = index.pages.map((p) => ({ name: p.page, q: p.page, file: p.page, page: true, reach: reach(p.page) }));
  const roots = index.roots.map((k) => ({ name: k, q: k, file: F[k].file, page: false, reach: reach(k) })).sort((a, b) => b.reach - a.reach || (a.q < b.q ? -1 : 1));
  return [...pages, ...roots];
}
// The one to start from when nobody says it: the only page, or the only module that nothing loads; else [], it is to be chosen.
export function onlyStart(index) {
  const pages = index.pages.map((p) => p.page), list = pages.length ? pages : index.roots;
  return list.length === 1 ? list : [];
}

// What the settings show of a reading: see reportOf in ../cxx/start.js.
export const reportOf = (index, plan, paths, settings) => ({
  language: "typescript", counts: counts(paths, settings), units: plan.code.length, files: plan.code.length + plan.types.length + plan.pages.length,
  aside: [...plan.aside, ...plan.made.map((p) => p + " (fait par un outil)")].sort(), missing: index.missing.slice(0, 200), lost: index.lost, errors: index.errors,
  unknown: (index.unknown_imports || []).map(([file, line, , text]) => file + ", l. " + line + " : " + text), settings,
});

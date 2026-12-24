// The settings of a project, as the page and the tool that makes the models in advance (reader/ready.mjs) both
// take them: a project is read in the same way wherever it is read.

export const FIELDS = ["sources", "ecarter", "departs", "definitions", "infrastructure", "langage"];

// The settings written by someone, checked: lists of short texts, and nothing else.
export function checked(x, from) {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error(from + " n'est pas un objet JSON.");
  const out = {};
  for (const f of FIELDS) {
    if (x[f] === undefined) continue;
    if (!Array.isArray(x[f]) || x[f].length > 2000 || x[f].some((t) => typeof t !== "string" || t.length > 500)) throw new Error(from + " : le champ « " + f + " » doit être une liste de textes.");
    out[f] = x[f].filter(Boolean);
  }
  return out;
}

// What the settings are, for what was made with them: a field that is empty is one that is not there. The language came
// last: it is only there when it is said.
export const written = (settings) => FIELDS.map((f) => (settings[f] && settings[f].length ? settings[f] : null)).filter((x, i) => x || i < 5);

export const day = (date) => new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
export const short = (sha) => sha.slice(0, 10);
// What a model says of the project it was made from.
export const about = (source) => ({ project: source.name, version: source.version, ...(source.date ? { date: "commit du " + day(source.date) } : {}) });

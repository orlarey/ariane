// The language a project is read in: the one its settings name, else the one that most of its files are written in,
// once what is not read is set aside. The page and the tools take the same (reader/ready.mjs).
import * as cxx from "./cxx/commands.js";
import * as ts from "./ts/files.js";

export const LANGUAGES = { "c++": "C et C++", typescript: "TypeScript et JavaScript" };

// The files of a project that can be read, whatever their language: what an application asks for.
export const READ = /\.(c|cc|cpp|cxx|c\+\+|m|mm|h|hh|hpp|hxx|h\+\+|inl|inc|ipp|tpp|tcc|def|ih|[mc]?[jt]s|[jt]sx|html?)$|(^|\/)(ariane|package|tsconfig|jsconfig)\.json$/i;

// How many files each language has: { "c++": n, typescript: n }.
export function counts(paths, settings) {
  const c = cxx.scope({ ...settings, aside: settings.ecarter }), t = ts.scope(settings), of = (test, { inside, put }) => paths.filter((p) => test(p) && inside(p) && !put(p)).length;
  return { "c++": of((p) => cxx.SOURCE.test(p) || cxx.HEADER.test(p), c), typescript: of(ts.isCode, t) };
}

export function languageOf(paths, settings) {
  const [asked] = settings.langage || [], n = counts(paths, settings);
  if (asked && !LANGUAGES[asked]) throw new Error("Le langage « " + asked + " » n'est pas lu. Ceux qui le sont : " + Object.keys(LANGUAGES).join(", ") + ".");
  return asked || (n.typescript > n["c++"] ? "typescript" : "c++");
}

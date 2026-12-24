#!/usr/bin/env node
// Make the models that the application comes with: a project read in advance, by the reader of the page and with its
// rules, so that it opens at once.
//
//   ready.mjs --out FOLDER [--projects web/projets.json] [--work FOLDER] [--from URL] [--only owner/name] [--last 10]
//
// For each project of the list, the commit of its branch is asked for, by git; when there is a model of it already, made by
// the same reader with the same settings, nothing is done. Else the commit is fetched, read, and its model written in
// FOLDER, with the text of its licence, and FOLDER/index.json tells of it. The last ten of each project are kept. The names in
// FOLDER are flat: what is there can be kept as the files of a release.
//
// A model holds the text of a project: one without a licence is not written. One whose judges fail is not either, and
// the exit code says so (1) once the others are done; the models that were there stay. The judge of the links (tests/liens.py) is
// run when python3 has libclang; with --links it must be.
//
// Nothing of a project is run: git fetches it without its hooks, its submodules and its filters, and clang only reads it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync, spawnSync } from "node:child_process";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { rules } from "./version.mjs";
import { about, checked, short, written } from "../web/settings.js";
import { HEADER, SOURCE, guess } from "../web/cxx/commands.js";
import { inSystem, read } from "../web/cxx/read.js";
import { model } from "../web/cxx/model.js";
import { mainsOf, reportOf, resolve } from "../web/cxx/start.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(HERE, "../web");
const args = process.argv.slice(2);
const option = (name, otherwise) => { const i = args.lastIndexOf(name); return i < 0 ? otherwise : args[i + 1]; };
const plain = (name) => zlib.gunzipSync(fs.readFileSync(path.join(WEB, "cxx", name)));
const json = (file, otherwise) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code === "ENOENT" && otherwise !== undefined) return otherwise; throw e; } };

const OUT = path.resolve(option("--out")), LAST = Number(option("--last", 10)), FROM = option("--from", "https://github.com/");
const WORK = path.resolve(option("--work", fs.mkdtempSync(path.join(os.tmpdir(), "ariane-ready-"))));
const LICENCE = /^(licen[cs]e|copying|copyright)([.-].*)?$/i;
const NAME = /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*$/;

const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never", "-c", "protocol.https.allow=always", ...(FROM.startsWith("https:") ? [] : ["-c", "protocol.file.allow=always"]), ...a],
  { encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_LFS_SKIP_SMUDGE: "1" }, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

const assets = { wasm: await WebAssembly.compile(plain("reader.wasm.gz")), headers: JSON.parse(plain("headers.json.gz")), version: json(path.join(WEB, "cxx/version.json")).version };
const spawnWorker = () => {
  const w = new Worker(path.join(WEB, "cxx/worker.js"));
  return { post: (m) => w.postMessage(m), listen: (f, fail) => { w.on("message", f); w.on("error", fail); }, stop: () => w.terminate() };
};

// The files of a commit, as git has them: those that could be read, not received yet, and the paths of the others. A link
// is not followed.
function filesOf(folder, sha) {
  const files = new Map(), other = [];
  for (const row of git("-C", folder, "ls-tree", "-r", "-z", sha).split("\0").filter(Boolean)) {
    const [, mode, type, , p] = /^(\d+) (\w+) (\w+)\t([^]*)$/.exec(row);
    if (type !== "blob" || mode === "120000") continue;
    if (SOURCE.test(p) || HEADER.test(p)) files.set(p, null); else other.push(p);
  }
  return { files, other };
}

// The model of a project, as the page would make it (project.js); throws when it is not whole.
async function make(p, sha, date, folder) {
  const { files, other } = filesOf(folder, sha), t0 = performance.now();
  const licence = other.filter((x) => !x.includes("/") && LICENCE.test(x)).sort()[0];
  if (!licence) throw new Error("no licence at its root: its text cannot be given again");
  const own = other.includes("ariane.json") ? checked(json(path.join(folder, "ariane.json")), "ariane.json") : {};
  const settings = Object.keys(own).length ? own : checked(p.settings || {}, "projets.json"), asked = { ...settings, aside: settings.ecarter };
  const scans = new Map(), system = inSystem(assets.headers);
  let commands = guess(files, asked, system, scans);
  for (; commands.wanted.length; commands = guess(files, asked, system, scans)) for (const f of commands.wanted) files.set(f, new Uint8Array(fs.readFileSync(path.join(folder, f))));
  if (!commands.units.length) throw new Error("no C or C++ to read");
  const text = (f) => new TextDecoder("latin1").decode(files.get(f)), mains = mainsOf(commands.units, text);
  const departs = settings.departs?.length ? settings.departs : mains.length === 1 ? [mains[0] + "#main"] : [];
  if (!departs.length) throw new Error("where to start is not known (" + mains.length + " functions main): its settings must say it (departs)");
  const run = await read({ assets, spawn: spawnWorker, files, settings: asked, commands, kept: null, workers: Math.max(2, Math.min(8, os.availableParallelism())) });
  await run.done;
  if (run.lost.length) throw new Error(run.lost.length + " units lost, the first: " + run.lost[0].file + ": " + run.lost[0].why.slice(0, 200));
  const entries = resolve(departs, run.index);
  if (entries.length < departs.length) throw new Error("a function to start from is not there: " + departs.join(", "));
  const source = about({ name: p.repo, version: short(sha), date });
  const m = model(run.index.done(), files, { entries, infrastructure: settings.infrastructure || [], whole: true, source });
  m.report = reportOf(commands, files, run, settings);
  console.error(`  ${commands.units.length} units, ${m.functions.length} functions, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  return { m, own, licence, settings, commands };
}

// The judge of the links, on the model: false when it finds a gap; null when it cannot be run here.
function judged(m, commands, settings, folder, at) {
  const file = path.join(at, "model.json"), list = path.join(at, "compile_commands.json"), root = fs.realpathSync(folder);
  fs.writeFileSync(file, JSON.stringify(m));
  // The same commands, for a clang of this machine: the folders of the project at their place.
  fs.writeFileSync(list, JSON.stringify(commands.units.map((u) => ({ directory: root, file: path.join(root, u.file),
    arguments: ["clang++", ...u.args.map((a) => a.replace(/^(-I)?\/p(\/|$)/, (_, i) => (i || "") + root + "/")), "-c", path.join(root, u.file), "-o", "x.o"] }))));
  if (spawnSync("python3", ["-c", "import clang.cindex"], { cwd: HERE }).status !== 0) return null;
  const r = spawnSync("python3", [path.join(HERE, "../tests/liens.py"), "--model", file, "--compile-commands", list, "--root", root, ...(settings.sources?.length ? settings.sources : ["."]).flatMap((d) => ["--project", d.replace(/^\//, "")]), "--jobs", String(os.availableParallelism())], { encoding: "utf8", maxBuffer: 1 << 28 });
  const said = (r.stdout + (r.status === 0 || r.stdout ? "" : r.stderr)).split("\n").filter((x) => x.trim());
  console.error("  " + said.slice(r.status === 0 ? -1 : -12).join("\n  "));
  return r.status === 0;
}

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(WORK, { recursive: true });
let index = json(path.join(OUT, "index.json"), []), failures = 0;
for (const p of json(option("--projects", path.join(WEB, "projets.json")))) {
  if (option("--only") && option("--only") !== p.repo) continue;
  // The page reads TypeScript in a few seconds, and nothing is made in advance.
  if (p.settings?.langage?.[0] === "typescript") { console.error(p.repo + ": read by the page"); continue; }
  console.error(p.repo + ", " + p.ref);
  const at = fs.mkdtempSync(path.join(WORK, "p-")), folder = path.join(at, "files");
  try {
    if (!NAME.test(p.repo) || !/^[\w][\w./-]*$/.test(p.ref)) throw new Error("not the name of a repository and of a branch");
    const url = FROM + p.repo, sha = git("ls-remote", "--exit-code", url, "refs/heads/" + p.ref).split(/\s/)[0];
    const made = [assets.version, rules(), ...written(checked(p.settings || {}, "projets.json"))];
    if (index.some((r) => r.repo === p.repo && r.sha === sha && JSON.stringify(r.made) === JSON.stringify(made) && fs.existsSync(path.join(OUT, r.file)))) { console.error("  " + short(sha) + " is there already"); continue; }
    git("init", "-q", folder);
    git("-C", folder, "fetch", "-q", "--depth", "1", "--no-recurse-submodules", url, sha);
    git("-C", folder, "-c", "core.symlinks=false", "checkout", "-q", "--detach", sha);
    const date = git("-C", folder, "show", "-s", "--format=%cI", sha).trim(), { m, own, licence, settings, commands } = await make(p, sha, date, folder);
    const links = judged(m, commands, settings, folder, at);
    if (links === false) throw new Error("the judge of the links found a gap");
    if (links === null) { if (args.includes("--links")) throw new Error("the judge of the links cannot be run here"); console.error("  the links are not judged: python3 has no libclang here"); }
    const name = p.repo.replace("/", "-") + "-" + short(sha), file = name + ".json.gz", said = name + "-" + licence.replace(/[^\w.-]/g, "_").replace(/\.txt$/i, "") + ".txt";      // never served as a page
    fs.writeFileSync(path.join(OUT, file), zlib.gzipSync(JSON.stringify(m), { level: 9 }));
    fs.copyFileSync(path.join(folder, licence), path.join(OUT, said));
    index = [{ repo: p.repo, sha, date, file, licence: said, own, settings: JSON.stringify(written(settings)), made }, ...index.filter((r) => r.repo !== p.repo || r.sha !== sha)];
    // The last ones of the project, and nothing else of it.
    index = index.filter((r) => r.repo !== p.repo || index.filter((x) => x.repo === p.repo).indexOf(r) < LAST);
    fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index, null, 1) + "\n");
    console.error("  " + file + ", " + (fs.statSync(path.join(OUT, file)).size / 1e6).toFixed(1) + " MB");
  } catch (e) {
    failures++;
    console.error("  not made: " + String(e.stderr || e.message || e).trim().slice(0, 600));
  }
  fs.rmSync(at, { recursive: true, force: true });
}
// What no line of the index tells of is let go.
const told = new Set(["index.json", ...index.flatMap((r) => [r.file, r.licence])]);
for (const f of fs.readdirSync(OUT)) if (!told.has(f)) fs.rmSync(path.join(OUT, f));
if (!fs.existsSync(path.join(OUT, "index.json"))) fs.writeFileSync(path.join(OUT, "index.json"), "[]\n");
process.exit(failures ? 1 : 0);

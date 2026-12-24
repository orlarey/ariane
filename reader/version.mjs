#!/usr/bin/env node
// What a model depends on besides the project, its settings and the reader (web/cxx/version.json): the rules written in
// JavaScript and the version of TypeScript, by their print. A model kept is made again when they change.
//
//   version.mjs        what web/version.json holds once the application is published: { commit, date, rules }
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RULES = ["cxx/commands.js", "cxx/merge.js", "cxx/model.js", "cxx/read.js", "cxx/start.js", "language.js", "project.js", "settings.js", "ts/files.js", "ts/read.js", "ts/start.js", "vendor/version.json"];

export const rules = () => { const h = createHash("sha1"); for (const f of RULES) h.update(fs.readFileSync(path.join(HERE, "../web", f))); return h.digest("hex").slice(0, 12); };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [commit, date] = execFileSync("git", ["-C", HERE, "show", "-s", "--format=%H %cI", "HEAD"], { encoding: "utf8" }).trim().split(" ");
  console.log(JSON.stringify({ commit, date, rules: rules() }));
}

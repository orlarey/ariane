// The files of a project of the disk and the TypeScript compiler, for the judges of its reader and for its tool.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const libs = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(HERE, "../web/vendor/typescript-libs.json.gz"))));

// Map of path to bytes: the files that git knows, or all of them when git does not know the folder.
export function filesOf(root, wanted = /\.([mc]?[jt]sx?|html?)$|(^|\/)(package|tsconfig|jsconfig|ariane)\.json$/i) {
  let list = [];
  try { list = execFileSync("git", ["-C", root, "ls-files", "-co", "--exclude-standard", "-z", "."], { encoding: "utf8", maxBuffer: 1e9, stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean); } catch (e) { /* no git there */ }
  if (!list.length) list = fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(root, path.join(e.parentPath, e.name)));
  return new Map(list.filter((p) => wanted.test(p) && fs.existsSync(path.join(root, p)) && fs.statSync(path.join(root, p)).isFile()).sort().map((p) => [p, fs.readFileSync(path.join(root, p))]));
}

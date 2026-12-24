// The TypeScript compiler, as the page loads it: made from the package that npm gives, and from nothing else.
//
//   vendor.mjs PACKAGE.tgz       writes web/vendor/typescript.js, typescript-libs.json.gz, version.json, licences/
//   vendor.mjs --check           whether typescript.js is the file of the package, by its print
//
// The package: npm pack typescript@6.0.3. Its print is checked against the one npm published, written here. The
// file is the one of the package, but for its last line: it named a map, it exports the compiler; the libraries are the
// descriptions of the language and of the browser that a project is read with, those that lib.esnext.full.d.ts names.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../web/vendor");
export const VERSION = "6.0.3";
const PACKAGE = "sha512-y2TvuxSZPDyQakkFRPZHKFm+KKVqIisdg9/CZwm9ftvKXLP8NRWj38/ODjNbr43SsoXqNuAisEf1GdCxqWcdBw==";
const LAST_LINE = "\nexport default ts;\n", MAP = /\/\/# sourceMappingURL=typescript\.js\.map\s*$/;
const print = (x) => createHash("sha256").update(x).digest("hex");

// The files of a .tgz: Map of name to bytes.
function untar(bytes) {
  const tar = zlib.gunzipSync(bytes), out = new Map(), field = (at, n) => tar.toString("latin1", at, at + n).replace(/\0.*$/s, "");
  for (let at = 0; at + 512 <= tar.length && tar[at]; ) {
    const size = parseInt(field(at + 124, 12), 8), name = [field(at + 345, 155), field(at, 100)].filter(Boolean).join("/");
    if (field(at + 156, 1) === "0" || !tar[at + 156]) out.set(name.replace(/^package\//, ""), tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

if (process.argv.includes("--check")) {
  const { version, sha256 } = JSON.parse(fs.readFileSync(path.join(OUT, "version.json"), "utf8")), text = fs.readFileSync(path.join(OUT, "typescript.js"), "utf8");
  const same = version === VERSION && text.endsWith(LAST_LINE) && print(text.slice(0, -LAST_LINE.length)) === sha256;
  console.log(same ? "typescript.js : TypeScript " + version + ", inchangé" : "typescript.js n'est pas celui du paquet");
  process.exitCode = same ? 0 : 1;
} else {
  const bytes = fs.readFileSync(process.argv[2]);
  if ("sha512-" + createHash("sha512").update(bytes).digest("base64") !== PACKAGE) throw new Error("not the package typescript@" + VERSION + " that npm published");
  const files = untar(bytes), text = files.get("lib/typescript.js").toString("utf8").replace(MAP, "").trimEnd();
  const libs = {}, take = (name) => {
    const file = "lib." + name + ".d.ts";
    if (libs[file] !== undefined) return;
    libs[file] = files.get("lib/" + file).toString("utf8");
    for (const m of libs[file].matchAll(/^\/\/\/ <reference lib="([^"]+)" \/>/gm)) take(m[1]);
  };
  take("esnext.full");
  fs.mkdirSync(path.join(OUT, "licences"), { recursive: true });
  fs.writeFileSync(path.join(OUT, "typescript.js"), text + LAST_LINE);
  fs.writeFileSync(path.join(OUT, "typescript-libs.json.gz"), zlib.gzipSync(JSON.stringify(libs), { level: 9 }));
  fs.writeFileSync(path.join(OUT, "version.json"), JSON.stringify({ version: VERSION, sha256: print(text) }) + "\n");
  fs.writeFileSync(path.join(OUT, "licences/TypeScript.txt"), files.get("LICENSE.txt"));
  fs.writeFileSync(path.join(OUT, "licences/TypeScript-notices.txt"), files.get("ThirdPartyNoticeText.txt"));
  console.log(Object.keys(libs).length + " libraries, " + (text.length / 1e6).toFixed(1) + " MB, " + (zlib.gzipSync(text).length / 1e6).toFixed(1) + " MB compressed");
}

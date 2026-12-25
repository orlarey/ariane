// Judge of the application (web/), in Chromium, against the specification L-APPLICATION-WEB.md.
//
//   node tests/app.js [PART...]                all the parts, or those named
//   node tests/app.js reading FOLDER repo ref [&from=…]  the reading of a real project, timed
//
// GitHub is played by this file: the network is closed, every request is noted, and any that goes
// elsewhere than to the site, to api.github.com and to raw.githubusercontent.com is a failure.
//
//   scenario   the bare address shows the empty page; a branch becomes a commit in the address; Ouvrir leaves
//              the table in place; the page loaded again is the same, what the browser keeps erased or not
//   links      every unit has a name in the address that means it alone; random piles, opened by their
//              link in a new browser, are the same; what a link names and is not there is said
//   progress   the reader who walks during the reading keeps their table; the first card comes early
//   settings   those of ariane.json, those of the page, options that read again what they touch only; several
//              programs, or none; settings that are not
//   zoom       at 50, 100 and 200 %, a card follows the pointer and a link opens where it is clicked; the
//              keys; full screen
//   hostile    a project whose files, names, comments and settings hold HTML and scripts: shown as written
//   typescript a project of pages and modules: where to start, the model of the tool, its settings; a project of two
//              languages; the same from the disk; one that holds HTML and scripts
//   disk       the same files from GitHub and from the disk: the same model; a model in a file
//   annotate   C and a digit: two keys, and nothing moves; a French keyboard; notes, lines, the bar; kept, and
//              no request
//   review     the annotations of a version when the next one is open: what must be read again, what was
//              renamed, moved, taken away; the list, N; two tabs; the export, the backup, forgetting a project
//   since      changes planted between two versions, one of each kind: the page shows these and nothing else, from GitHub
//              and from the disk, in C++ and in TypeScript; N, the panel, the older text, what is suspended, marked as
//              seen, taken back; an older version, other settings, another tab, a project forgotten
//   lines      where the text of a function has changed: the lines marked and what is new in them, in the card, in a bubble, above the
//              card, in a declaration; A, E and N; a version seen whose text is not kept, then is; without the network; TypeScript
//   answers    the three batches given to a session and brought back: dropped, chosen, pasted; what this version
//              shows of « fait »; to read again, closed, opened again; the version that an answer names
//   draw       functions drawn: those that the seed gives, computed here; read with N, passed, closed; the time;
//              the balance, its line in another browser, another version, another population; the backup
//   before     the marks of the first pages; a browser that keeps nothing
//   private    a repository that wants a token, the limit of GitHub, a file cut
//   ready      a model made in advance by reader/ready.mjs: it opens at once, asks nothing to GitHub, is the one that the page
//              makes, and its settings read the project again; one that is not there, or not a model, is made
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { execFile, execFileSync } = require("child_process");
const { launch, name: BROWSER } = require("./browser.js");

const WEB = path.join(__dirname, "..", "web");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
// `other`: what is taken elsewhere than in web/, by the beginning of its path.
const serve = (other = {}) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const at = decodeURIComponent(q.url.split("?")[0]), from = Object.keys(other).find((x) => at.startsWith(x));
    let p = from ? path.join(other[from], at.slice(from.length)) : path.join(WEB, at);
    if (p.endsWith(path.sep)) p += "index.html";
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(r);
  }).listen(0, "127.0.0.1", () => ok([s, "http://127.0.0.1:" + s.address().port + "/"]));
});

// ---- the projects -------------------------------------------------------------------------------------
const blob = (b) => crypto.createHash("sha1").update("blob " + b.length + "\0").update(b).digest("hex");
const repository = (files, sha, refs, more = {}) => ({ sha, refs, ...more,
  files: new Map(Object.entries(files).map(([p, t]) => { const b = Buffer.from(t); return [p, { b, sha: blob(b) }]; })) });
const inFolder = (dir, base = "") => fs.readdirSync(path.join(dir, base), { withFileTypes: true })
  .flatMap((e) => (e.name === ".git" ? [] : e.isDirectory() ? inFolder(dir, base + e.name + "/") : e.isFile() ? [base + e.name] : []));

const SMALL = {
  "src/main.cpp": `#include "shape.hh"
#include "tools.hh"
#ifdef WITH_LOG
void log_it() {}
#endif
// Draws one shape and says how large it is.
static int run(const Shape& s) {
#ifdef WITH_LOG
  log_it();
#endif
  helper();
  return twice(s.area());
}
// The program: a square of side 3.
int main() {
  Square q(3);
  return run(q);
}
`,
  "src/shape.hh": `#pragma once
// What has an area.
struct Shape {
  virtual ~Shape() {}
  virtual int area() const = 0;   // in square units
};
struct Square : Shape {
  int side;
  explicit Square(int s) : side(s) {}
  int area() const override;
};
struct Disc : Shape {
  int radius = 1;
  int area() const override;
};
`,
  "src/shape.cpp": `#include "shape.hh"
#include "tools.hh"
static void helper2() {}
// The side by itself.
int Square::area() const { helper2(); return side * side; }
int Disc::area() const { return 3 * twice(radius) / 2; }
`,
  "src/tools.hh": `#pragma once
// Twice a number.
int twice(int x);
void helper();
`,
  "src/tools.cpp": `#include "tools.hh"
static int calls = 0;
static void helper2() { calls++; }
int twice(int x) { return x + x; }
void helper() { helper2(); }
int nobody_calls(int x) { return twice(x); }
`,
  "README.md": "not read",
};
// The same, a while later: what the annotations of the first are when it is open.
const NEXT = { ...SMALL,
  "src/main.cpp": SMALL["src/main.cpp"].replace("says how large it is", "says twice how large it is").replace("  Square q(3);", "  int unused = 0;\n  Square   q(3);").replace("  return run(q);", "  return run(q) + unused;"),
  "src/shape.hh": SMALL["src/shape.hh"].replace(/struct Disc[^]*?};\n/, ""),
  "src/shape.cpp": SMALL["src/shape.cpp"].replace(/int Disc.*\n/, "").replace("{ helper2(); return side * side; }", "{\n  helper2();\n  return side*side;\n}"),
  "src/tools.cpp": SMALL["src/tools.cpp"].replace("static void helper2()", "// Counts.\nstatic void count_it()").replace("{ helper2(); }", "{ count_it(); }") };
// Forty functions, reached one from the other; one is not, and one is infrastructure.
const MANY = {
  "src/main.cpp": "#include \"all.hh\"\n// The program.\nint main() {\n  return " + Array.from({ length: 8 }, (_, i) => "f" + i * 5 + "(1)").join(" + ") + ";\n}\nint alone(int x) { return f1(x); }\n",
  "src/all.hh": Array.from({ length: 40 }, (_, i) => "int f" + i + "(int x);\n").join("") + "int tool(int x);\n",
  "src/all.cpp": "#include \"all.hh\"\n" + Array.from({ length: 40 }, (_, i) => `// Number ${i}.\nint f${i}(int x)\n{\n${"  x += tool(x);   // once more\n\n".repeat(i % 7)}  return ${i % 5 < 4 ? "f" + (i + 1) + "(x)" : "x"};\n}\n`).join(""),
  "util/tool.cpp": "#include \"../src/all.hh\"\nint tool(int x) { return x; }\n",
  "ariane.json": JSON.stringify({ infrastructure: ["util/"] }),
};
// One change of each kind, planted: what the second version does to the first is said by the names.
const CHANGES = {
  "src/main.cpp": `#include "all.hh"
#define SAME 1
#define LIMIT 3
struct Box { int side; };
// The program.
int main() {
  Box box{LIMIT + SAME};
  return body(box.side) + both(1) + said(2) + old_name(3) + moved(4) + longer(5) + gone(6) + spaced(7) + kept(8);
}
`,
  "src/all.hh": `#pragma once
int body(int x);
int both(int x);
int said(int x);
int old_name(int x);
int moved(int x);
int longer(int x);
int gone(int x);
int spaced(int x);
int kept(int x);
`,
  "src/a.cpp": `#include "all.hh"
// Adds one.
int body(int x) { return x + 1; }
// Adds two.
int both(int x) { return x + 2; }
// Adds three.
int said(int x) { return x + 3; }
int old_name(int x) { return x + 4; }
int moved(int x) { return x + 5; }
int longer(int x) { return x + 6; }
int gone(int x) { return x + 7; }
// Spaces only.
int spaced(int x) { return x + 8; }
int kept(int x) { return body(x) + 9; }
`,
};
const CHANGED = {
  "src/main.cpp": `#include "all.hh"
// A line more: what is below is lower.
#define SAME 1
#define LIMIT 4
struct Box { int side; int depth; };
// The program.
int main() {
  Box box{LIMIT + SAME};
  return body(box.side) + both(1) + said(2) + new_name(3) + moved(4) + longer(5, 1) + spaced(7) + kept(8) + fresh(9);
}
`,
  "src/all.hh": CHANGES["src/all.hh"].replace("old_name", "new_name").replace("longer(int x)", "longer(int x, int y)").replace("gone", "fresh"),
  "src/a.cpp": `#include "all.hh"
int longer(int x, int y) { return x + 6 * y; }
// Adds one.
int body(int x) { return 1 + x; }
// Adds twenty.
int both(int x) { return x + 20; }
// Adds three, really.
int said(int x) { return x + 3; }
int new_name(int x) { return x + 4; }
int fresh(int x) { return x + 70; }
// Spaces   only.
int spaced(int x)
{
  return x+8;
}
int kept(int x) { return body(x) + 9; }
`,
  "src/b.cpp": `#include "all.hh"
int moved(int x) { return x + 5; }
`,
};
const LIBRARY = { "lib/a.cpp": "int one() { return 1; }\nint two() { return one() + one(); }\n", "lib/b.cpp": "int one();\nint three() { return one() + 2; }\n" };
const TWO = { ...LIBRARY, "apps/x.cpp": "int one();\nint main() { return one(); }\n", "apps/y.cpp": "int two();\nint main() { return two(); }\n" };
const EVIL = "<img src=x onerror=window.hacked=1></script><script>window.hacked=1</script>";
const HOSTILE = {
  ["src/" + EVIL.replace(/\//g, "") + ".cpp"]: `// ${EVIL}\nint evil() { return 0; }\n`,
  "src/main.cpp": `// ${EVIL} is a comment, with enough words\nint evil();\nstruct T { int f; /* ${EVIL} */ };\nconst char* text = "${EVIL}";\n#define M "${EVIL}"\nint main() {\n  T t; t.f = 1;  // ${EVIL}\n  const char* s = "${EVIL}"; (void)s; (void)text; (void)M;\n  return evil() + t.f;\n}\n`,
  "ariane.json": JSON.stringify({ definitions: [EVIL.replace(/\s/g, "")], infrastructure: [EVIL] }),
};
const HOSTILE_WEB = {
  ["src/" + EVIL.replace(/\//g, "") + ".ts"]: `// ${EVIL}\nexport function evil() { return 0; }\n`,
  "index.html": `<!-- ${EVIL} -->\n<script>\n// ${EVIL.replace(/\//g, "")}\nconst x = "${EVIL.replace(/\//g, "").replace(/"/g, "")}";\n</script>\n<script type="module" src="src/main.js"></script>\n`,
  "src/main.js": `// ${EVIL} is a comment, with enough words\nimport { evil } from ${JSON.stringify("./" + EVIL.replace(/\//g, "") + ".ts")};\nimport ${JSON.stringify("./" + EVIL + ".js")};\nconst text = \`${EVIL}\`, o = { ${JSON.stringify(EVIL)}: evil, f: (x = "${EVIL}") => evil() };\nclass T { ${JSON.stringify(EVIL)}() { return evil(); } }\no.f(text); new T()[${JSON.stringify(EVIL)}](); o[${JSON.stringify(EVIL)}]();\nimport(location.hash + "${EVIL}");\n`,
  "ariane.json": JSON.stringify({ infrastructure: [EVIL] }),
};
// tests/projet-ts, a while later: report has another name, a function and a module change with those that call it, a class one of
// its methods, and a comment is added.
// Two versions of functions of several lines, each changed in its own way.
const FAR = (last, said) => ["// Goes far.", ...Array.from({ length: 30 }, (_, i) => "// Step " + i + (i === 29 ? said : "") + " of the way, which is long to tell."), "int far(int x)", "{", ...Array.from({ length: 80 }, (_, i) => "  x += " + (i === 60 ? last : i) + ";"), "  return x;", "}"].join("\n");
const LINES = {
  "src/main.cpp": `#include "all.hh"
// The program.
int main()
{
  Pair pair{1, 2};
  return steps(pair.a) + first(2) + head(3) + bare(4) + far(5) + verse(6) + GONE(7) + added(8);
}
`,
  "src/all.hh": `#pragma once
struct Pair {
  int a;
  int b;
  int c;
};
#define GONE(x) (x) \\
  + 1 \\
  + 2
int steps(int x);
int first(int x);
int head(int x);
int bare(int x);
int far(int x);
int verse(int x);
int added(int x);
int more(int x);
`,
  "src/a.cpp": `#include "all.hh"
int steps(int x)
{
  int a = x;
  // One.
  a += 1;
  a += 2;
  a += 3;
  // Four.
  a += 4;
  return a;
}
int first(int x)
{
  x += 5;
  x += 6;
  return x;
}
// Says what
// it does.
int head(int x) { return x + 7; }
// Bare soon.
int bare(int x) { return x + 8; }
${FAR(60, "")}
int verse(int x)
{
  const char* t = R"(one
two
three)";
  return x + t[0];
}
int added(int x) { return x + 9; }
`,
};
const LINES_NEXT = {
  "src/main.cpp": LINES["src/main.cpp"],
  "src/all.hh": LINES["src/all.hh"].replace("  int b;\n", "").replace("  int c;", "  long c;").replace(" \\\n  + 2", ""),
  "src/a.cpp": LINES["src/a.cpp"].replace("// One.\n  a += 1;", "// One, or more.\n  a += 10;").replace("  a += 3;\n  // Four.\n", "  a += 3;\n  a += 33;\n\n  a += 34;\n").replace("  x += 5;\n", "")
    .replace("// Says what\n// it does.", "// Says what it\n// does not.").replace("// Bare soon.\n", "").replace(FAR(60, ""), FAR(600, ", the last,")).replace("\ntwo\n", "\n2\n\n").replace("{ return x + 9; }", "{ return more(x) + 9; }\nint more(int x) { return x; }"),
};
const PAGES = Object.fromEntries(inFolder(path.join(__dirname, "projet-ts")).map((f) => [f, fs.readFileSync(path.join(__dirname, "projet-ts", f), "utf8")]));
const WEB_NEXT = { files: { ...PAGES, "src/main.ts": PAGES["src/main.ts"].replace(/\breport\(/g, "tell("), "src/store.ts": PAGES["src/store.ts"].replace("this.value + 1", "this.value + 2").replace("export const clear", "// Forgets all.\nexport const clear") },
  want: "Counter changée, clear recommentée, closeAll changée, openView changée !, src/main.ts changée !, src/store.ts recommentée, tell renommée < report, tell.close renommée < report.close" };
const SHA = (c) => c.repeat(40).slice(0, 40);
const REPOS = {
  "some/small": repository(SMALL, SHA("12ab34"), ["trunk", "v1.0", "a/branch"], { later: repository(NEXT, SHA("34cd56"), ["next"]) }),
  "some/later": repository({ ...SMALL, "src/tools.cpp": SMALL["src/tools.cpp"].replace("x + x", "2 * x") }, SHA("c0de45"), ["trunk"]),
  "some/changes": repository(CHANGES, SHA("0a1b2c"), ["trunk"], { later: repository(CHANGED, SHA("3d4e5f"), ["next"], { date: "2026-12-18T10:00:00Z" }) }),
  "some/lines": repository(LINES, SHA("11aa22"), ["trunk"], { later: repository(LINES_NEXT, SHA("33bb44"), ["next"], { date: "2026-12-18T10:00:00Z" }) }),
  "some/library": repository(LIBRARY, SHA("5ab1e6"), ["trunk"]),
  "some/two": repository(TWO, SHA("77aa88"), ["trunk"]),
  "some/set": repository({ ...TWO, "ariane.json": JSON.stringify({ sources: ["lib/", "apps/"], departs: ["apps/y.cpp#main"], ecarter: ["lib/b.cpp"] }) }, SHA("99bb00"), ["trunk"]),
  "some/many": repository(MANY, SHA("4d616e79004d616e7900"), ["trunk"], { later: repository({ ...MANY, "src/main.cpp": MANY["src/main.cpp"].replace("f0(1)", "f0(2)") }, SHA("4d616e7901"), ["next"]) }),
  "some/broken": repository({ ...SMALL, "ariane.json": JSON.stringify({ sources: "src" }) }, SHA("bad0ba"), ["trunk"]),
  "some/hostile": repository(HOSTILE, SHA("6e6f70"), ["trunk"], { later: repository(Object.fromEntries(Object.entries(HOSTILE).map(([f, t]) => [f, t.replace("return 0;", "return 1;")])), SHA("6e6f7a"), ["next"], { date: "2026-12-18T10:00:00Z" }) }),
  "some/scripts": repository({ "a.py": "print(1)", "b.txt": "let x = 1;" }, SHA("abcd12"), ["trunk"]),
  "some/web": repository(PAGES, SHA("7e57ab"), ["trunk"], { later: repository(WEB_NEXT.files, SHA("7e58cd"), ["next"], { date: "2026-12-18T10:00:00Z" }) }),
  "some/mixed": repository({ ...SMALL, "web/a.js": 'import { two } from "./b.js";\n// The start.\nfunction start() { return two(); }\nstart();\n', "web/b.js": "export const two = () => 2;\n" }, SHA("3a3a3a"), ["trunk"]),
  "some/hostile-web": repository(HOSTILE_WEB, SHA("6e6f71"), ["trunk"]),
  "some/private": repository(SMALL, SHA("feed12"), ["trunk"], { token: "secret-token" }),
  "some/limited": repository(SMALL, SHA("1111aa"), ["trunk"], { limited: true }),
  "some/cut": repository(SMALL, SHA("2222bb"), ["trunk"], { cuts: 2 }),
};

// GitHub, as much of it as the page may ask.
async function github(ctx, seen) {
  const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "x-ratelimit-remaining, x-ratelimit-reset, retry-after", "access-control-allow-headers": "authorization, accept" };
  const json = (r, x, status = 200, more = {}) => r.fulfill({ status, contentType: "application/json", headers: { ...cors, ...more }, body: JSON.stringify(x) });
  await ctx.route((u) => u.hostname !== "127.0.0.1" && /^https?:$/.test(u.protocol), async (r) => {
    const q = r.request(), u = new URL(q.url()), auth = q.headers().authorization || "";
    seen.push({ host: u.host, path: u.pathname, auth });
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const parts = u.pathname.split("/").map(decodeURIComponent);
    const api = u.host === "api.github.com", [owner, name, ...rest] = parts.slice(api ? 2 : 1), at = rest[api ? (rest[0] === "commits" ? 1 : 2) : 0] || "", known = REPOS[owner + "/" + name];
    const p = known && known.later && (known.later.refs.includes(at) || (at.length > 6 && known.later.sha.startsWith(at)) || [...known.later.files.values()].some((f) => f.sha === at)) ? known.later : known;      // the version asked for
    if (!p || (p.token && auth !== "Bearer " + p.token)) return json(r, {}, 404);
    if (p.limited) return json(r, {}, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) });
    if (api && rest[0] === "commits") {
      const ref = rest.slice(1).join("/");
      return ref === "HEAD" || p.refs.includes(ref) || (ref.length > 6 && p.sha.startsWith(ref)) ? json(r, { sha: p.sha, commit: { committer: { date: p.date || "2026-12-16T10:00:00Z" } } }) : json(r, {}, 422);
    }
    if (api && rest[0] === "git" && rest[1] === "trees") return json(r, { tree: [...p.files].map(([path, f]) => ({ path, type: "blob", sha: f.sha })) });
    const f = api ? [...p.files.values()].find((x) => x.sha === rest[2]) : p.files.get(rest.slice(1).join("/"));
    if (p.cuts && f && (f.cuts = (f.cuts || 0) + 1) <= p.cuts) return f.cuts % 2 ? r.abort() : r.fulfill({ status: 429, headers: cors });
    return f ? r.fulfill({ status: 200, headers: cors, contentType: "text/plain", body: f.b }) : r.fulfill({ status: 404, headers: cors });
  });
}

// ---- what the parts use ----------------------------------------------------------------------------------
let failures = 0;
async function part(name, browser, url, work) {
  const t0 = Date.now(), seen = [], contexts = [];
  const check = (ok, what) => { if (!ok) { failures++; console.error("FAILED [" + name + "]:", what); } };
  const errors = [];
  // A new browser: nothing kept, the network noted.
  const fresh = async (options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 850 }, ...options });
    contexts.push(ctx);
    await github(ctx, seen);
    await ctx.addInitScript(() => { window.refused = []; document.addEventListener("securitypolicyviolation", (e) => window.refused.push(e.blockedURI + " " + e.violatedDirective)); });
    // Firefox counts a request cut (some/cut) among the errors of the page.
    ctx.on("page", (p) => { p.on("pageerror", (e) => { if (BROWSER !== "firefox" || !/Same Origin Policy.*CORS request did not succeed/.test(e.message)) errors.push(e.message); }); });
    return ctx;
  };
  const open = async (where = "", ctx = null) => { const p = await (ctx || await fresh()).newPage(); await p.goto(url + where); return p; };
  const read = (p, timeout = 60000) => p.waitForFunction(() => window.table && !document.querySelector("#settings").hidden, null, { timeout });
  // The address is written a little after the last move; and the cards are in their places.
  const rest = async (p) => { await p.waitForTimeout(400); await p.waitForFunction(() => document.getAnimations().length === 0, null, { timeout: 10000 }); };
  const stack = (p) => p.evaluate(() => window.table.stack());
  try { await work({ check, fresh, open, read, rest, stack, seen, url }); } catch (e) { check(false, e.stack || e); }
  for (const ctx of contexts) for (const p of ctx.pages()) check((await p.evaluate(() => window.refused.length).catch(() => 0)) === 0, "the content policy refused nothing");
  check(errors.length === 0, "no page error (" + errors.slice(0, 3) + ")");
  const elsewhere = seen.filter((x) => !["api.github.com", "raw.githubusercontent.com"].includes(x.host));
  check(elsewhere.length === 0, "no request elsewhere (" + elsewhere.slice(0, 3).map((x) => x.host) + ")");
  check(seen.every((x) => !x.auth || x.host === "api.github.com"), "a token is sent to api.github.com only");
  for (const ctx of contexts) await ctx.close();
  console.log(name + ": " + ((Date.now() - t0) / 1000).toFixed(1) + " s, " + seen.length + " requests to GitHub");
}
// A text in the clipboard, as if copied elsewhere.
const copy = (p, text) => (p.copy ? p.copy(text) : p.evaluate((t) => navigator.clipboard.writeText(t), text));
// A field of a form, its value replaced by the keys.
const type = async (p, field, text) => { await p.focus(field); await p.keyboard.press("Control+a"); await p.keyboard.type(text); };
// A folder chosen. Only the driver of Chromium can do it as the user does; in the others, the page is given the files
// that the browser would find in it.
const chooseFolder = (p, dir) => (BROWSER === "chromium" ? p.setInputFiles("#folder", dir) : p.evaluate(([base, list]) => {
  const input = document.querySelector("#folder"), files = list.map(([at, text]) => Object.defineProperty(new File([text], at.split("/").pop()), "webkitRelativePath", { value: base + "/" + at }));
  Object.defineProperty(input, "files", { configurable: true, value: files });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}, [path.basename(dir), inFolder(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")])]));
// What the browser keeps, erased, as Safari does after a while.
const erase = (p) => p.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) await new Promise((ok) => { const r = indexedDB.deleteDatabase(d.name); r.onsuccess = r.onerror = r.onblocked = ok; }); });
// The model kept, once it is: the page shows it a little before.
const model = (p) => p.evaluate(async () => {
  const s = await import("./store.js");
  let m = null;
  for (let i = 0; i < 100 && !m; i++) { await s.each("models", (k, r) => { m = r; }); if (!m) await new Promise((ok) => setTimeout(ok, 100)); }
  return m && s.unpack(m.gz);
});
// The model that the tool makes of a project of TypeScript, in Node (page-ts.mjs).
async function inTool(repo, settings) {
  const files = new Map([...REPOS[repo].files].map(([p, f]) => [p, new Uint8Array(f.b)])), at = (f) => import(path.join(WEB, f));
  const [{ default: ts }, { read }, { model: make }, start, { libs }] = [await at("vendor/typescript.js"), await at("ts/read.js"), await at("cxx/model.js"), await at("ts/start.js"), await import(path.join(__dirname, "projet.mjs"))];
  const { index } = read(ts, libs, files, settings);
  return JSON.parse(JSON.stringify(make(index, files, { entries: start.resolve(settings.departs, index), infrastructure: [], whole: true, source: {} })));
}
// The first place where two models are not the same, for the one who reads the failure.
const differs = (a, b, at = "") => {
  if (JSON.stringify(a) === JSON.stringify(b)) return "";
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return " " + at + ": " + JSON.stringify(a)?.slice(0, 80) + " / " + JSON.stringify(b)?.slice(0, 80);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differs(a[k], b[k], at + "/" + k); if (d) return d; }
  return "";
};
// The version open compared with the one seen: { read, moved, data, gone, goneData }, or null as long as it is not.
const compared = (p) => p.waitForFunction(() => window.table && window.table.since(), null, { timeout: 15000 }).then((h) => h.jsonValue());
// The lines of the card at the front that are marked, or that were there, and what is on the pale ground; its band, the line read.
const marksOf = (p) => p.evaluate(async () => {
  await window.table.places();
  const c = document.querySelector("#pile .card.top"), pale = (e) => { const x = e.cloneNode(true); for (const f of x.querySelectorAll(".fresh")) f.textContent = "\u0001" + f.textContent + "\u0002"; const l = [...x.textContent.replace(/\u0002\u0001/g, "").matchAll(/\u0001([^\u0002]*)\u0002/g)].map((m) => m[1]); return l.length ? " [" + l.join("|") + "]" : ""; };
  const lines = [...c.querySelectorAll("pre .ln, pre .was")].map((e) => (e.className === "was" ? "-" + e.querySelector(".tx").textContent.trim() + pale(e) : ((m) => (m.length ? e.dataset.i + ":" + m.join("+") + pale(e) : ""))(["new", "cut", "cut-after", "new-said"].filter((k) => e.classList.contains(k))))).filter(Boolean).join(", ");
  const note = c.querySelector(".postit"), cur = c.querySelector("pre .ln.cur"), chip = c.querySelector(".chip.since"), pre = c.querySelector("pre"), sees = cur && cur.offsetTop >= pre.scrollTop && cur.offsetTop + cur.offsetHeight <= pre.scrollTop + pre.clientHeight;
  return { lines, chip: chip && chip.textContent, at: cur ? Number(cur.dataset.i) : -1, sees, note: note && (note.classList.contains("new") ? "new" : "") + pale(note), more: note && note.querySelector(".more").textContent };
});
const random = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const PARTS = {
  async scenario({ check, fresh, open, read, rest, stack, seen, url }) {
    const ctx = await fresh({ permissions: ["clipboard-read", "clipboard-write"] });
    let p = await open("", ctx);
    await p.waitForSelector("#repo");
    check(await p.evaluate(() => !window.table && document.querySelector("main").hidden && document.querySelector("#open").hidden), "the bare address: the empty page, and no table");
    check(seen.length === 0, "the empty page asks nothing to anyone");
    await p.fill("#repo", "https://github.com/some/small/tree/trunk");
    await p.keyboard.press("Enter");
    await read(p);
    await rest(p);
    const at = REPOS["some/small"].sha.slice(0, 10);
    check(p.url() === url + "?repo=some/small&ref=" + at + "&at=main", "the branch is a commit in the address (" + p.url() + ")");
    check(seen.filter((x) => x.host === "api.github.com").length === 2, "two requests to the API");
    check(seen.filter((x) => x.host !== "api.github.com").length === 5, "each file asked for once, and no other");
    check((await p.title()).startsWith("some/small · " + at), "the title names the project and its version");
    // Two cards further, with the second pile and the scale of the reader.
    await p.keyboard.press("Enter");
    await p.keyboard.press("ArrowDown");
    await rest(p);
    const before = await p.evaluate(() => [window.table.signature(), window.table.stack()]), address = p.url();
    check(before[1].join() === "main,Square::Square" && address.endsWith("&at=main&at=Square::Square"), "the address follows the pile (" + address + ")");
    // Another project: in another tab, the table in place.
    const [other] = await Promise.all([ctx.waitForEvent("page"), p.click("#open")]);
    await other.waitForSelector("#recents");
    check(other.url() === url && (await p.evaluate(() => window.table.signature())) === before[0], "Ouvrir: an empty page in another tab, the table in place");
    const links = await other.evaluate(() => [...document.querySelectorAll("#recents a")].map((a) => a.getAttribute("href")));
    check(links.length === 2 && url + links[0] === address && links[1] === "?repo=some/small&ref=trunk", "the project is in the recent ones, where it was left, and at its last version (" + links + ")");
    await other.close();
    // Loaded again.
    let n = seen.length;
    await p.reload();
    await p.waitForFunction(() => window.table);
    await rest(p);
    check((await p.evaluate(() => window.table.signature())) === before[0] && p.url() === address, "loaded again: the same table");
    check(seen.length === n, "without the network");
    await erase(p);
    await p.goto(address);
    await read(p);
    await rest(p);
    check((await stack(p)).join() === before[1].join() && p.url() === address, "what the browser kept erased: the same pile (" + (await stack(p)) + ")");
    // Shared: the address, in the clipboard.
    await p.click("#share");
    check((await p.evaluate(() => navigator.clipboard.readText())) === p.url(), "Partager copies the address");
    // The button Back of the browser leaves the project.
    p = await open("", ctx);
    // The driver of Firefox waits for ever for a page taken back from memory: with this, it is loaded again.
    if (BROWSER === "firefox") await p.evaluate(() => addEventListener("unload", () => {}));
    await p.click("#recents a");
    await p.waitForFunction(() => window.table);
    await p.keyboard.press("Enter");
    await rest(p);
    await p.goBack();
    await p.waitForSelector("#repo");
    check(p.url() === url, "Back leaves the project");
    // Forgotten.
    await p.click("#recents .forget");
    await p.waitForFunction(() => !document.querySelector("#recents"));
    const left = await p.evaluate(async () => { const s = await import("./store.js"); return [Object.keys(localStorage).join(), (await Promise.all(["blobs", "pieces", "units", "models"].map(s.keys))).flat().length]; });
    check(!/small/.test(left[0]) && left[1] === 0, "forgotten: nothing of it is left (" + left + ")");
    // Names that are not.
    for (const [q, says] of [["?repo=no/where", "n'existe pas"], ["?repo=some/small&ref=nowhere", "pas de version"], ["?repo=nonsense", "n'est pas un dépôt"], ["?repo=some/scripts", "Aucun fichier C"]]) {
      await p.goto(url + q);
      await p.waitForFunction((t) => { const m = document.querySelector("#message"); return m && m.textContent.includes(t); }, says, { timeout: 10000 }).then(() => {}, () => check(false, q + " says « " + says + " »"));
    }
  },

  async links({ check, fresh, open, read, rest, stack, url }) {
    const ctx = await fresh(), p = await open("?repo=some/small", ctx);
    await read(p);
    const wrong = await p.evaluate(() => { const t = window.table; return t.ids().map((_, u) => [u, t.nameOf(u), t.named(t.nameOf(u))]).filter(([u, , us]) => us.length !== 1 || us[0] !== u).map((x) => x[1]); });
    check(wrong.length === 0, "the name of each unit in an address means it alone (" + wrong + ")");
    const names = await p.evaluate(() => window.table.ids().map((_, u) => window.table.nameOf(u)));
    check(names.includes("src/tools.cpp#helper2") && names.includes("src/shape.cpp#helper2") && names.includes("main"), "a name that several have is told with its file (" + names.filter((n) => /helper2/.test(n)) + ")");
    // Random walks; the address of each, opened in a browser that has seen nothing of it.
    const some = random(7), links = [];
    for (let k = 0; k < 6; k++) {
      await p.evaluate(() => { while (window.table.time().now) window.table.back(); });
      for (let i = 0; i < 3 + k; i++) {
        await p.evaluate(([a, b]) => {
          const t = window.table, ns = t.names().map((x, j) => [x, j]).filter(([x]) => x[6] && x[4] !== "local");
          if (a < 0.4 && t.enter()) return;
          if (t.choosing()) { t.choose(Math.floor(b * t.choosing().length)); return; }
          if (ns.length) t.follow(ns[Math.floor(b * ns.length)][1]);
          if (a > 0.9) t.focus(0);
        }, [some(), some()]);
      }
      await rest(p);
      links.push([p.url(), await stack(p)]);
    }
    check(new Set(links.map((l) => l[0])).size > 3, "several piles (" + links.map((l) => l[1].join(">")) + ")");
    await Promise.all(links.map(async ([link, want]) => {
      const q = await open(link.slice(url.length));
      await read(q);
      await rest(q);
      const got = await stack(q);
      check(got.join() === want.join() && q.url() === link, "the pile of a link, in a new browser: " + want + " (" + got + ", " + q.url() + ")");
    }));
    // Links written by hand.
    const by = async (tail, want, what) => { const q = await open("?repo=some/small" + tail, ctx); await read(q); await rest(q); const got = (await stack(q)).join(); check(got === want, what + " (" + got + ")"); return q; };
    await by("&at=twice", "main,run,twice", "one name alone: by its shortest way");
    await by("&at=main&at=twice", "main,twice", "a card that the one before does not lead to is laid on it");
    await by("&at=main&at=run&at=area", "main,run,Square::area", "a name that several have: the one that the card before leads to");
    await by("&at=nobody_calls", "nobody_calls", "what no way reaches opens alone");
    let q = await by("&at=main&at=run&at=gone&at=twice", "main,run", "a name that is not there: the pile until it");
    check((await q.textContent("#reading")).includes("« gone »"), "and it is said");
    q = await by("&at=helper2", "main", "a name that several have, alone: nothing opened");
    check(await q.evaluate(() => { const s = window.table.search(); return s && s.found.length === 2; }), "the search opened with it");
  },

  async progress({ check, fresh, open, read, rest, stack }) {
    // Enough units for the reading to last.
    const files = { ...SMALL };
    for (let i = 0; i < 24; i++) files["src/more" + i + ".cpp"] = `#include <map>\n#include <string>\n#include <regex>\nint more${i}(int x) { std::map<std::string, int> m; m["a"] = x; return m["a"]; }\n`;
    files["src/main.cpp"] = files["src/main.cpp"].replace("return run(q);", "return run(q) + more23(1);").replace("// The program", "int more23(int);\n// The program");
    REPOS["some/long"] = repository(files, SHA("3333cc"), ["trunk"]);
    const p = await open("?repo=some/long");
    // What the header says is taken in the page, at the moment the table is there: a busy machine would be late.
    const early = await (await p.waitForFunction(() => window.table && [document.querySelector("#settings").hidden, document.querySelector("#reading").textContent], null, { timeout: 60000 })).jsonValue();
    check(early[0] && /sur 27/.test(early[1]), "the first card is there before the end, and the header says how far the reading is (" + early + ")");
    await p.keyboard.press("Enter");
    const went = await stack(p);
    const drew = await p.evaluate(async () => { const soon = document.querySelector("#settings").hidden, d = await window.table.draw({ of: "fonctions", n: 2 }), said = document.querySelector("#panel").textContent; return [soon, d, said]; });
    check(!drew[0] || (drew[1] === null && drew[2].includes("quand tout le projet est lu")), "no draw before all is read (" + drew + ")");
    await p.keyboard.press("Escape");
    await read(p);
    await rest(p);
    check((await stack(p)).join() === went.join() && went.length === 2, "the walk begun during the reading goes on (" + went + ")");
    check(await p.evaluate(() => window.table.time().now) === 1, "with its time line");
    // The names of a link are read first.
    // What is read is shown every three seconds at most: a dozen units more, for the second card to come well before the
    // end. What the header said when it came is noted by the page itself: this file could look too late.
    for (let i = 24; i < 36; i++) files["src/more" + i + ".cpp"] = files["src/more1.cpp"].replace("more1(", `more${i}(`);
    REPOS["some/longer"] = repository(files, SHA("3333dd"), ["trunk"]);
    const ctx = await fresh();
    await ctx.addInitScript(() => addEventListener("DOMContentLoaded", () => new MutationObserver((l, o) => { if (window.table && window.table.stack().length === 2) { window.came = document.querySelector("#reading").textContent; o.disconnect(); } }).observe(document.body, { childList: true, subtree: true })));
    const q = await open("?repo=some/longer&at=main&at=more23", ctx);
    const [done] = await (await q.waitForFunction(() => window.came !== undefined && [window.came], null, { timeout: 60000 })).jsonValue();
    await read(q);
    await rest(q);
    check((await stack(q)).join() === "main,more23", "the pile of a link, after the reading (" + (await stack(q)) + ")");
    check(done !== "", "shown before the end of it (" + done + ")");
    if (process.env.TELL) console.log("the second card came at: " + done);
  },

  async settings({ check, fresh, open, read, rest, stack, url }) {
    // An option ticked: only what it touches is read again, and the address says it.
    const ctx = await fresh();
    let p = await open("?repo=some/small", ctx);
    await read(p);
    const without = await p.evaluate(() => window.table.model().functions);
    // A branch of #if that is not kept: its lines grey, without a link, and the option it depends on, one click away.
    const branch = () => p.evaluate(() => { const c = document.querySelector("#pile .card.top"), off = [...c.querySelectorAll(".ln.off")];
      return [off.map((x) => x.querySelector(".tx").textContent.trim() + " | " + x.title + " | " + x.querySelectorAll("a").length).join(), [...c.querySelectorAll(".why-off")].map((x) => x.closest(".ln").querySelector(".tx").textContent + " | " + x.firstChild.textContent + " | " + [...x.querySelectorAll("button")].map((b) => b.textContent)).join()]; });
    await p.click('#pile .card.top a:has-text("run")');
    await rest(p);
    let shown = await branch();
    check(shown[0] === "log_it(); | non compilé : #ifdef WITH_LOG | 0" && shown[1] === "#ifdef WITH_LOG | non compilé | WITH_LOG", "a branch that is not kept is grey, and says why (" + shown.join(" / ") + ")");
    await p.click("#pile .card.top .why-off button");
    check(await p.evaluate(() => document.activeElement.value === "WITH_LOG" && !document.activeElement.checked && !!document.querySelector("#dialog .asked")), "its button leads to the option");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await rest(p);
    await p.click("#settings");
    const boxes = await p.evaluate(() => [...document.querySelectorAll("#dialog input[type=checkbox]")].map((b) => b.value));
    check(boxes.includes("WITH_LOG"), "the options that the code tests are listed (" + boxes + ")");
    await p.check("#dialog input[value=WITH_LOG]");
    await p.evaluate(() => { window.said = []; new MutationObserver(() => window.said.push(document.querySelector("#reading").textContent + document.querySelector("#waiting").textContent)).observe(document.body, { subtree: true, childList: true, characterData: true }); });
    await p.click("#dialog button.main");
    await read(p);
    await rest(p);
    check((await p.evaluate(() => window.table.model().functions)) === without + 1, "the option ticked: one function more");
    check(p.url().includes("&def=WITH_LOG&at=main"), "the option is in the address (" + p.url() + ")");
    check((await p.evaluate(() => window.said)).some((t) => /3 fichiers sur 3, dont 2 déjà connus/.test(t)), "only the file it touches was read again");
    await p.reload();
    await p.waitForFunction(() => window.table);
    check((await p.evaluate(() => window.table.model().functions)) === without + 1, "loaded again: with it");
    await rest(p);
    await p.click('#pile .card.top a:has-text("run")');
    await rest(p);
    shown = await branch();
    check(shown.join("") === "", "the option ticked, the branch is kept: nothing grey (" + shown.join(" / ") + ")");
    // The project's own settings are not in the address; the reader's are, even empty.
    p = await open("?repo=some/set", ctx);
    await read(p);
    await rest(p);
    check(p.url().endsWith(REPOS["some/set"].sha.slice(0, 10) + "&at=apps/y.cpp%23main") && (await p.evaluate(() => window.table.names().map((x) => x[3]))).includes("two"), "ariane.json is followed: its program, and nothing in the address (" + p.url() + ")");
    check(await p.evaluate(() => !window.table.ids().some((x) => /three/.test(x))), "and the file it sets aside is not read");
    p = await open("?repo=some/set&not=", ctx);
    await read(p);
    await rest(p);
    check(p.url().includes("&not=&") && await p.evaluate(() => window.table.ids().some((x) => /three/.test(x))), "a field of the address, even empty, takes the place of its own (" + p.url() + ")");
    // Several programs: the reader chooses, and the address keeps it.
    p = await open("?repo=some/two", ctx);
    await p.waitForSelector("#dialog[data-name=choose] li");
    check((await p.evaluate(() => [...document.querySelectorAll("#dialog li .why")].map((x) => x.textContent))).join() === "apps/x.cpp,apps/y.cpp", "two programs: which one?");
    await p.click("#dialog li:nth-child(2)");
    await read(p);
    await rest(p);
    check(p.url().includes("&from=apps/y.cpp%23main&at=") && (await p.evaluate(() => window.table.names().map((x) => x[3]))).includes("two"), "the one chosen, in the address (" + p.url() + ")");
    const again = p.url(), was = await stack(p);
    p = await open(again.slice(url.length));
    await read(p);
    check((await stack(p)).join() === was.join(), "the same in a new browser (" + (await stack(p)) + ")");
    // A library: what no other calls, the function that leads to the most first.
    p = await open("?repo=some/library", ctx);
    await p.waitForSelector("#dialog[data-name=choose] li");
    check((await p.evaluate(() => [...document.querySelectorAll("#dialog li b")].map((x) => x.textContent))).join() === "three,two", "a library: the functions that no other calls");
    await p.click("#dialog li:first-child");
    await p.waitForFunction(() => window.table);
    check((await stack(p)).join() === "three", "the one chosen opens");
    p = await open("?repo=some/library&from=nothing", ctx);
    await p.waitForSelector("#dialog[data-name=choose] li");
    check((await p.textContent("#dialog .note")).includes("« nothing »"), "a start that is not there: said, and the others offered");
    // Settings that are not.
    p = await open("?repo=some/broken", ctx);
    await p.waitForFunction(() => /sources/.test((document.querySelector("#message") || { textContent: "" }).textContent), null, { timeout: 10000 }).catch(() => check(false, "an ariane.json that is wrong is said"));
  },

  async zoom({ check, fresh, open, read, rest }) {
    // Wide enough for a card twice as large to move.
    const p = await open("?repo=some/small&at=main&at=run", await fresh({ viewport: { width: 2900, height: 1100 } }));
    await read(p);
    await rest(p);
    const mod = "Control+";
    for (const [keys, want] of [["0", 1], ["-", 0.5], ["=", 2]]) {
      for (let k = 0; k < 12 && (await p.evaluate(() => window.table.zoom())) !== want; k++) await p.keyboard.press(mod + keys);
      const z = await p.evaluate(() => window.table.zoom());
      check(z === want && (await p.textContent("#zoom")) === 100 * want + " %", "Ctrl " + keys + ": " + 100 * want + " % (" + z + ")");
      await rest(p);
      const size = await p.evaluate(() => [parseFloat(getComputedStyle(document.querySelector("#pile .card.top pre")).fontSize), document.querySelector("header").offsetHeight]);
      check(Math.abs(size[0] - 12 * want) < 0.1 && size[1] < 60, "the lines are " + 12 * want + " px, the header does not change (" + size + ")");
      // A link clicked, by its place on the screen.
      for (const name of ["helper", "twice"]) {
        const at = await p.evaluate((name) => { const r = [...document.querySelectorAll("#pile .card.top pre a")].find((a) => a.textContent === name).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
        await p.mouse.click(at[0], at[1]);
        const got = await p.evaluate(() => window.table.stack().join());
        check(got === "main,run," + name, "at " + 100 * want + " %, a link opens where it is clicked (" + got + ")");
        await p.keyboard.press("Escape");
        await rest(p);
      }
      // A card dragged by its band, out of its pile: it stays under the pointer.
      const band = await p.evaluate(() => { const r = document.querySelector("#pile .card.top .title").getBoundingClientRect(); return [r.left, r.top]; });
      await p.mouse.move(band[0] + 40, band[1] + 8);
      await p.mouse.down();
      await p.mouse.move(band[0] + 80, band[1] + 60, { steps: 4 });
      await p.mouse.move(band[0] + 160, band[1] + 128, { steps: 4 });
      const to = await p.evaluate(() => { const r = document.querySelector("#pile .card.top .title").getBoundingClientRect(); return [r.left, r.top]; });
      await p.mouse.up();
      check((await p.evaluate(() => String(getSelection()))) === "", "at " + 100 * want + " %, no text is selected on the way");
      check(Math.abs(to[0] - band[0] - 120) < 2 && Math.abs(to[1] - band[1] - 120) < 2, "at " + 100 * want + " %, a card follows the pointer (" + [to[0] - band[0], to[1] - band[1]].map(Math.round) + " for 120,120)");
      await p.keyboard.press("r");
      await rest(p);
    }
    // Kept, the same for another project; plus and minus alone keep their role.
    await p.keyboard.press("-");
    check((await p.evaluate(() => window.table.zoom())) === 2, "minus alone does not change the scale");
    const other = await open("?repo=some/later", p.context());
    await read(other);
    check((await other.evaluate(() => window.table.zoom())) === 2, "the scale is the same for the other projects");
    await other.click("#zoom");
    check((await other.evaluate(() => window.table.zoom())) === 1, "a click on the scale: the usual size");
    // Full screen, and Backspace.
    await other.keyboard.press("Enter");
    await other.keyboard.press("f");
    await other.waitForFunction(() => document.fullscreenElement, null, { timeout: 5000 }).catch(() => check(false, "F: full screen"));
    const depth = await other.evaluate(() => window.table.stack().length);
    await other.keyboard.press("Backspace");
    check(depth === 2 && (await other.evaluate(() => window.table.stack().length)) === 1, "Backspace closes the card at the front");
    await other.keyboard.press("f");
    await other.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 }).catch(() => check(false, "F again: out of it"));
  },

  async hostile({ check, open, read, rest }) {
    const p = await open("?repo=some/hostile");
    const count = () => p.evaluate(() => [document.querySelectorAll("img, iframe, object").length, document.scripts.length].join());
    await read(p);
    const before = await count();
    await rest(p);
    // Everything opened: the cards, the search, the annotations, the settings.
    const names = await p.evaluate(() => window.table.findable().length);
    for (let i = 0; i < names; i++) await p.evaluate((i) => window.table.goTo(i), i);
    await p.keyboard.press("b");
    await p.keyboard.press("/");
    await p.keyboard.type("evil");
    await p.keyboard.press("Escape");
    await p.keyboard.press("v");
    await p.keyboard.press("c");
    await p.keyboard.type(EVIL);
    await p.keyboard.press("Enter");
    check((await p.textContent(".notebar")).includes(EVIL), "the note is shown as written, in the bar");
    await p.keyboard.press("Digit3");
    // A backup made by someone else: every text of it is HTML, on this card and on one that is not there.
    const bad = await p.evaluate(async (evil) => {
      await window.table.noted();
      const N = ArianeNotes, project = "github:some/hostile", [note] = await N.store.load(project), { on } = note.events[0], out = [];
      for (const [id, h] of [[on.id, on.h], [evil, "00000000000000"]]) for (const lines of [null, { at: 0, text: [evil] }]) {
        const n = N.lay(project, { says: "désaccord", on: { ...on, id, h, q: evil, file: evil, commit: evil }, lines, path: [evil], text: evil });
        out.push(N.after(n, N.event("repondre", { kind: "refusé", text: evil })));
      }
      return N.backup(out);
    }, EVIL);
    await p.keyboard.press("l");
    await p.setInputFiles("#panel input[type=file]", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(bad) });
    await p.waitForSelector("#panel .message");
    check((await p.textContent("#panel .message")).includes("4 annotations lues") && (await p.textContent("#panel")).split(EVIL).length > 12, "and in the list, with those of a file (" + (await p.textContent("#panel")).split(EVIL).join("@") + ")");
    await p.keyboard.press("Escape");
    for (let i = 0; i < 4; i++) { await p.keyboard.press("n"); await p.waitForTimeout(250); }
    await p.waitForSelector("#said:not([hidden])");
    check((await p.textContent("#said")).includes("Réponse : refusé — " + EVIL) && (await p.textContent("#pile .card.top .quoted")).includes(EVIL), "beside the card, and at its head");
    await p.keyboard.press("c");
    await p.keyboard.press("ArrowUp");
    await p.keyboard.press("Escape");
    // A draw made by someone else, and a line that has HTML for a project.
    const drawn = await p.evaluate(async (evil) => {
      await window.table.draw({ of: "fonctions", n: 2 });
      await window.table.noted();
      const N = ArianeNotes, [d] = await N.store.load("github:some/hostile", "draws"), e = d.events[0], id = "0123456789abcdef";
      return N.backup([], [{ uid: id, project: d.project, events: [{ ...e, id, at: "2026-12-01T00:00:00.000Z", commit: evil, from: [evil], page: "javascript:window.hacked=1", drawn: e.drawn.map((f) => ({ ...f, q: evil, file: evil })) }] }]);
    }, EVIL);
    await p.keyboard.press("l");
    await p.setInputFiles("#panel input[type=file]", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(drawn) });
    await p.waitForFunction(() => document.querySelector("#panel .message")?.textContent.includes("1 tirage lu"));
    await p.keyboard.press("Escape"); await p.keyboard.press("t");
    await p.click("#panel .balances tr[data-draw]");
    check((await p.textContent("#panel .balance")).split(EVIL).length > 3 && !(await p.$('#panel a')), "a draw is shown as written, and its address is not followed (" + (await p.textContent("#panel .balance")) + ")");
    await p.click("#panel details summary");
    await p.fill('#panel input[type="text"]', "ariane-tirage/1 projet=" + encodeURIComponent(EVIL) + " commit=" + encodeURIComponent(EVIL) + " de=fonctions n=1 graine=0123456789abcdef population=2 condensat=0123456789abcdef page=" + encodeURIComponent("javascript:window.hacked=1"));
    await p.click('#panel button:has-text("Rejouer")');
    check((await p.textContent("#panel .message")).includes(EVIL) && !(await p.$('#panel a')), "and so is a line");
    await p.keyboard.press("Escape");
    await p.click("#settings");
    check((await p.inputValue("#dialog input[type=text]")).includes("<img"), "the settings are shown as written");
    await p.keyboard.press("Escape");
    await rest(p);
    check((await p.evaluate(() => [...document.querySelectorAll("#pile .ln")].some((l) => l.textContent.includes("<img src=x")))), "the text is shown as written");
    // What has changed since: a file and a function named so; then a version seen that has HTML everywhere.
    const later = await open("?repo=some/hostile&ref=next", p.context());
    await read(later); await compared(later); await later.keyboard.press("d");
    check((await later.textContent("#panel ol.read")).includes("<img src=x"), "what has changed is shown as written (" + (await later.textContent("#panel ol.read")) + ")");
    await later.evaluate(async (evil) => {
      const s = ArianeNotes.store, [r] = await s.load("github:some/hostile", "seen");
      await s.see({ ...r, commit: evil, reader: evil, at: new Date().toISOString(), files: r.files.map(() => evil), units: r.units.map(([, , sort, , line, h, c], i) => [evil + i, evil, i ? sort : evil, 0, line, i % 2 ? h : evil, c]) });
    }, EVIL);
    await later.reload(); await read(later); await compared(later); await later.keyboard.press("d");
    await later.evaluate(() => { for (const d of document.querySelectorAll("#panel details")) d.open = true; });
    check((await later.textContent("#panel")).split(EVIL).length > 5 && (await later.evaluate(() => [...document.querySelectorAll("#panel a")].every((a) => /^https?:$/.test(a.protocol)))), "a version seen is shown as written");
    await later.keyboard.press("Escape"); await later.keyboard.press("n"); await later.waitForTimeout(400);
    // An older text that is HTML, and an older comment, those that were compared: shown, and nothing of them runs.
    await later.evaluate(async (evil) => {
      const s = ArianeNotes.store, [r] = await s.load("github:some/hostile", "seen"), all = window.table.prints().filter(Boolean), lines = ["int f() { " + evil + " }", "// " + evil];
      const p = ArianeNotes.fingerprints(lines, evil, ["// " + evil], null);
      await s.see({ ...r, at: new Date().toISOString(), files: ["a.cpp"], units: all.map(({ id }) => [id, evil, "fonction", 0, 1, p.h, p.c]) }, { texts: all.map(({ id }) => [id, evil, lines.join("\n"), ["// " + evil], null]) });
    }, EVIL);
    await later.reload(); await read(later); await compared(later); await later.keyboard.press("n"); await later.waitForTimeout(400);
    await later.evaluate(() => window.table.places()); await later.keyboard.press("a"); await later.waitForTimeout(100);
    check((await later.evaluate((evil) => [...document.querySelectorAll("#pile .was .tx, #pile .postit .before")].filter((x) => x.textContent.includes(evil)).length, EVIL)) >= 2, "an older text is shown as written (" + (await later.evaluate(() => [...document.querySelectorAll("#pile .was .tx, #pile .postit .before")].map((x) => x.textContent).join(" | "))) + ")");
    check(!(await later.evaluate(() => window.hacked)), "and nothing of it runs");
    check((await count()) === before && before === "0,6" && !(await p.evaluate(() => window.hacked)), "no element made of it, nothing run (" + (await count()) + ")");
    for (const q of ["?repo=" + encodeURIComponent(EVIL), "?repo=some/small&ref=" + encodeURIComponent(EVIL), "?repo=some/small&at=" + encodeURIComponent(EVIL)]) {
      const r = await open(q, p.context());
      await r.waitForFunction(() => window.table && !document.querySelector("#settings").hidden || document.querySelector("#message.failed"), null, { timeout: 30000 });
      check(await r.evaluate(() => !window.hacked && !document.querySelector("img")), "a link that holds HTML runs nothing");
    }
  },

  async typescript({ check, fresh, open, read, rest, stack, seen, url }) {
    // A project of two pages: they are offered, with what no other module loads; the model is the one of the tool.
    const ctx = await fresh(), p = await open("?repo=some/web", ctx);
    await p.waitForSelector('#dialog[data-name="choose"] li', { timeout: 60000 });
    const among = await p.evaluate(() => [...document.querySelectorAll("#dialog li b")].map((b) => b.textContent));
    check(among[0] === "index.html" && among[1] === "other.html" && among.length === 2 && (await p.textContent("#dialog")).includes("plusieurs pages"), "where to start: the pages (" + among + ")");
    check(!seen.some((x) => /vendor|\.test\./.test(x.path)), "what is set aside is not asked for");
    await p.click("#dialog li");
    await read(p);
    await rest(p);
    check(p.url().endsWith("&from=index.html&at=index.html") && (await stack(p)).join() === "index.html", "the page that was chosen, in the address (" + p.url() + ")");
    const made = await model(p), tool = await inTool("some/web", { departs: ["index.html"] });
    const plain = ({ source: { language, functions, modules, pages, lines }, ...m }) => ({ ...m, said: { language, functions, modules, pages, lines } });
    check(!differs(plain(made), plain(tool)) && made.source.language === "typescript", "the model is the one that the tool makes" + differs(plain(made), plain(tool)));
    // From the page to a function, by the keys; the link opens the same pile elsewhere.
    for (const name of ["/src/main.ts", "openView", "report"]) { await p.click(`#pile .card.top a:has-text(${JSON.stringify(name)})`); await rest(p); }
    const pile = await stack(p);
    check(pile.length > 2 && pile[0] === "index.html" && /report$/.test(pile.at(-1)), "a way into the project (" + pile + ")");
    const q = await open(p.url().slice(url.length));
    await read(q);
    await rest(q);
    check((await stack(q)).join() === pile.join() && q.url() === p.url(), "the pile of the link, in a new browser (" + (await stack(q)) + ")");
    // Again: without the network, nor the parser.
    const n = seen.length, asked = [];
    p.on("request", (r) => asked.push(r.url()));
    await p.reload();
    await p.waitForFunction(() => window.table);
    check(seen.length === n && !asked.some((u) => /typescript/.test(u)), "loaded again: kept (" + asked.filter((u) => /typescript/.test(u)) + ")");
    // The settings of this language, and what was not read.
    await p.click("#settings");
    const says = await p.textContent("#dialog");
    check(/fichiers analysés/.test(says) && /fichiers? écartés?/.test(says) && !/Options du projet|en-têtes/.test(says), "the settings: what was read, set aside, and nothing of C++ (" + says.slice(0, 300) + ")");
    check((await p.inputValue('#dialog [aria-label="departs"]')) === "index.html" && (await p.inputValue("#dialog select")) === "typescript", "the start and the language are there");
    await p.fill('#dialog [aria-label="departs"]', "src/main.ts\nno/where.ts");
    await p.click("#dialog button.main");
    await read(p);
    await rest(p);
    check((await p.evaluate(() => window.table.nameOf(0))) !== "" && p.url().includes("&from=src/main.ts&from=no/where.ts"), "another start (" + p.url() + ")");
    const nowhere = await open("?repo=some/web&from=no/where.ts");
    await nowhere.waitForSelector('#dialog[data-name="choose"] li', { timeout: 60000 });
    check((await nowhere.textContent("#dialog")).includes("« no/where.ts »"), "a start that is not there is said");
    // Two languages: the one that has more files, unless the settings say it.
    const m = await open("?repo=some/mixed");
    await read(m);
    await rest(m);
    check((await stack(m)).join() === "main" && (await m.evaluate(() => window.table.model().language === "c++")), "a project of two languages is read in the first (" + (await stack(m)) + ", " + (await m.evaluate(() => window.table.model().language)) + ")");
    await m.click("#settings");
    check((await m.evaluate(() => [...document.querySelectorAll("#dialog select option")].map((o) => o.textContent).join())) === "C et C++, 4 fichiers,TypeScript et JavaScript, 2 fichiers".replace("4", String(Object.keys(SMALL).filter((f) => /\.(cpp|hh)$/.test(f)).length)), "the settings say how many files each has (" + (await m.evaluate(() => [...document.querySelectorAll("#dialog select option")].map((o) => o.textContent).join())) + ")");
    await m.selectOption("#dialog select", "typescript");
    await m.click("#dialog button.main");
    await read(m);
    await rest(m);
    check((await stack(m)).join() === "web/a.js" && m.url().includes("&lang=typescript"), "the other one, when it is asked for (" + (await stack(m)) + ", " + m.url() + ")");
    const bad = await open("?repo=some/mixed&lang=cobol");
    await bad.waitForSelector("#message.failed");
    check((await bad.textContent("#message")).includes("« cobol »"), "a language that is not read: said");
    // A folder of the disk.
    const d = await open("");
    await d.waitForSelector("#repo");
    await chooseFolder(d, path.join(__dirname, "projet-ts"));
    await d.waitForSelector('#dialog[data-name="choose"] li', { timeout: 60000 });
    await d.click("#dialog li");
    await read(d);
    check(!differs(plain(await model(d)), plain(made)), "the same files from the disk: the same model");
    // A project that holds HTML everywhere.
    const h = await open("?repo=some/hostile-web"), count = () => h.evaluate(() => [document.querySelectorAll("img, iframe, object").length, document.scripts.length].join());
    await read(h);
    const before = await count(), names = await h.evaluate(() => window.table.findable().length);
    check(names >= 6, "its texts are there (" + names + ")");
    for (let i = 0; i < names; i++) await h.evaluate((i) => window.table.goTo(i), i);
    await h.keyboard.press("b");
    await h.keyboard.press("/");
    await h.keyboard.type("img");
    await rest(h);
    check((await h.textContent("body")).includes(EVIL.replace(/\//g, "") + ".ts"), "its names are shown as written");
    await h.keyboard.press("Escape");
    await h.click("#settings");
    check((await h.textContent("#dialog")).includes("onerror"), "and what it lacks, in the settings");
    await h.keyboard.press("Escape");
    check((await count()) === before && before === "0,6" && !(await h.evaluate(() => window.hacked)), "no element made of it, nothing run (" + (await count()) + ")");
  },
  async disk({ check, fresh, open, read, stack, url }) {
    const p = await open("?repo=some/small");
    await read(p);
    const online = await model(p);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-")), here = path.join(dir, "small");
    try {
      for (const [f, t] of Object.entries(SMALL)) { fs.mkdirSync(path.dirname(path.join(here, f)), { recursive: true }); fs.writeFileSync(path.join(here, f), t); }
      const q = await open("");
      await q.waitForSelector("#repo");
      await chooseFolder(q, here);
      await read(q);
      const local = await model(q), plain = (m) => JSON.stringify({ ...m, source: { ...m.source, project: 0, version: 0, date: 0 } });
      check(plain(local) === plain(online), "the same files, from GitHub and from the disk: the same model");
      check(q.url() === url, "a folder of the disk has no address (" + q.url() + ")");
      await q.click("#share");
      check((await q.textContent("#reading")).includes("pas d'adresse"), "and Partager says it");
      // A model in a file, compressed or not.
      for (const [name, bytes] of [["m.json", Buffer.from(JSON.stringify(online))], ["m.json.gz", require("zlib").gzipSync(JSON.stringify(online))]]) {
        fs.writeFileSync(path.join(dir, name), bytes);
        await q.goto(url);
        await q.waitForSelector("#repo");
        await q.setInputFiles("#file", path.join(dir, name));
        await q.waitForFunction(() => window.table);
        check((await stack(q)).join() === "main", name + " opens");
      }
      fs.writeFileSync(path.join(dir, "x.json"), '{"a": 1}');
      await q.goto(url);
      await q.waitForSelector("#repo");
      await q.setInputFiles("#file", path.join(dir, "x.json"));
      await q.waitForSelector("#message.failed");
      check((await q.textContent("#message")).includes("pas un modèle"), "a file that is not a model: said");
    } finally { fs.rmSync(dir, { recursive: true }); }
  },

  async annotate({ check, open, read, rest, stack, seen }) {
    const p = await open("?repo=some/small&at=main&at=run");
    await read(p);
    await p.waitForTimeout(800);
    await rest(p);
    await p.evaluate(() => window.table.noted());
    const asked = seen.length, notes = () => p.evaluate(() => window.table.notes().sort((a, b) => (a.uid < b.uid ? -1 : 1))), bar = () => p.evaluate(() => window.table.bar());
    const said = () => p.evaluate(() => [...document.querySelectorAll("#pile .card.top .said-of .chip")].map((x) => x.textContent).join("|"));
    // All that must not move: the cards and where they are, the line read, what is scrolled, the time, the address.
    const place = () => p.evaluate(() => JSON.stringify([window.table.signature(), window.table.reading(), window.table.time(), scrollX, scrollY, location.href,
      [...document.querySelectorAll("#pile .card")].map((c) => { const r = c.getBoundingClientRect(), pre = c.querySelector("pre"), l = pre.querySelector(".ln.cur").getBoundingClientRect(); return [r.x, r.y, r.width, r.height, pre.scrollTop, pre.scrollLeft, pre.clientHeight, l.y]; })]));
    const still = async (what, work) => { const before = await place(); await work(); await rest(p); const after = await place(); check(before === after, what + ": nothing moves\n" + before + "\n" + after); };
    // Two keys.
    await still("C and a digit", async () => { await p.keyboard.press("c"); check((await bar()).mode === "say", "C opens the bar"); await p.keyboard.press("Digit1"); });
    let all = await notes();
    check(all.length === 1 && all[0].says === "commentaire" && all[0].on === "run" && all[0].state === "ouverte" && !all[0].review && !(await bar()), "C and 1: a remark on the comment of the card at the front, and that is all");
    check((await said()) === "commentaire", "the band says it (" + (await said()) + ")");
    // The keys of a French keyboard: the digits without Shift write & é " ' (, with Shift the digits.
    const french = (code, key, shift) => p.evaluate(([code, key, shiftKey]) => document.body.dispatchEvent(new KeyboardEvent("keydown", { code, key, shiftKey, bubbles: true, cancelable: true })), [code, key, shift]);
    for (const [code, key, shift, says] of [["Digit2", "é", false, "code"], ["Digit3", '"', false, "désaccord"], ["Digit5", "5", true, "pas compris"], ["Digit4", "'", false, "compris"]]) {
      await still("C and " + key, async () => { await p.keyboard.press("c"); await french(code, key, shift); });
      all = await notes();
      check(all.some((x) => x.says === says && x.state === "ouverte"), key + " by its place: " + says);
    }
    // One verdict: the last.
    check(all.length === 5 && all.find((x) => x.says === "pas compris").state === "fermée", "understood closes not understood");
    check((await said()) === "✓ compris|commentaire|code|désaccord", "the band: the verdict, then the remarks (" + (await said()) + ")");
    await p.keyboard.press("c"); await p.keyboard.press("Digit5");
    all = await notes();
    check(all.filter((x) => x.says.endsWith("compris") && x.state === "ouverte").map((x) => x.says).join() === "pas compris", "and the other way round");
    // A note: digits and letters are text; Enter ends it, then the digit.
    await still("C, a note, Enter and a digit", async () => {
      await p.keyboard.press("c");
      await p.keyboard.type("why 2? n r b l v");
      check((await bar()).text === "why 2? n r b l v", "what is typed is the note, from its first letter (" + (await bar()).text + ")");
      await p.keyboard.press("Enter");
      check((await bar()).mode === "say", "Enter ends the note and lays nothing yet");
      await p.keyboard.press("2");
    });
    check((await notes()).some((x) => x.says === "code" && x.texts.join() === "why 2? n r b l v"), "the note is with it");
    await p.keyboard.press("c"); await p.keyboard.press("Enter"); await p.keyboard.type("3 times"); await p.keyboard.press("Enter"); await p.keyboard.press("3");
    check((await notes()).some((x) => x.texts.join() === "3 times"), "Enter first: a note that begins with a digit");
    let n = (await notes()).length;
    await p.keyboard.press("c"); await p.keyboard.type("never mind"); await p.keyboard.press("Escape"); await p.keyboard.press("Escape");
    check(!(await bar()) && (await notes()).length === n && (await stack(p)).length === 2, "Escape gives up the note, then the bar, and closes no card");
    // A press elsewhere: the note begun is there again.
    await p.keyboard.press("c"); await p.keyboard.type("half a"); await p.mouse.click(1290, 840);
    check(!(await bar()), "a press elsewhere closes the bar");
    await p.keyboard.press("c");
    check((await bar()).text === "half a", "and the note begun is not lost");
    await p.keyboard.press("Escape");
    // One that is there already: a note more, closed, open again, withdrawn.
    const last = async () => (await notes()).find((x) => x.texts[0] === "3 times");
    const choose = async (what) => {
      await p.keyboard.press("c");
      for (let i = 0; i < 12; i++) { await p.keyboard.press("ArrowUp"); if ((await p.textContent(".notebar .there .selected")).includes("3 times")) break; }
      await p.keyboard.press("Enter");
      const i = await p.evaluate((w) => [...document.querySelectorAll(".notebar .kinds button")].findIndex((b) => b.textContent.endsWith(" " + w)), what);
      check(i >= 0, "« " + what + " » is offered");
      await p.keyboard.press("Digit" + (i + 1));
    };
    await choose("ajouter une note"); await p.keyboard.type("or 4"); await p.keyboard.press("Enter");
    check((await last()).texts.join() === "3 times,or 4", "a note added");
    await choose("fermer");
    check((await last()).state === "fermée", "closed, from its card");
    await choose("rouvrir"); await p.keyboard.type("not so"); await p.keyboard.press("Enter");
    check((await last()).state === "ouverte" && (await last()).texts.length === 3, "open again, with a note");
    await choose("retirer");
    check(!(await last()), "withdrawn");
    // Lines: V, the arrows, C; and with the mouse.
    const reading = await p.evaluate(() => window.table.reading().line), text = SMALL["src/main.cpp"].split("\n");
    const placeOf = await p.evaluate(() => Number(document.querySelector("#pile .card.top .ln.cur").dataset.i));
    await p.keyboard.press("v"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowUp");
    check((await p.evaluate(() => window.table.picked())).join() === placeOf + "," + (placeOf + 1) && (await p.locator("#pile .ln.picked").count()) === 2, "V, then the arrows: two lines");
    await p.keyboard.press("c"); await p.keyboard.press("Digit2");
    let x = (await notes()).find((y) => y.lines);
    check(x.lines.text.length === 2 && x.lines.text[0] === text[6 + placeOf] && x.at === placeOf && !(await p.evaluate(() => window.table.picked())), "the lines quoted are those chosen (" + JSON.stringify(x.lines) + ")");
    check((await p.locator("#pile .card.top .ln.told").count()) === 2, "a stroke beside them");
    check((await p.evaluate(() => window.table.reading().line)) === reading, "the line read is the same");
    await p.keyboard.press("v"); await p.keyboard.press("Escape");
    check(!(await p.evaluate(() => window.table.picked())) && (await stack(p)).length === 2, "Escape gives up the lines");
    const no = p.locator("#pile .card.top .ln .no"), a = await no.nth(1).boundingBox(), b = await no.nth(4).boundingBox();
    await p.mouse.move(a.x + 12, a.y + 5); await p.mouse.down(); await p.mouse.move(b.x + 14, b.y + 5, { steps: 5 }); await p.mouse.up();
    check((await p.evaluate(() => window.table.picked())).join() === "1,4" && (await p.evaluate(() => String(getSelection()))) === "", "the pointer in the margin: the lines from one to the other");
    await p.keyboard.press("c"); await p.keyboard.press("Digit4");
    check((await notes()).filter((y) => y.says === "compris" && y.state === "ouverte").every((y) => !y.lines), "understood: the whole card");
    await p.mouse.move(a.x + 12, await no.nth(placeOf).boundingBox().then((r) => r.y + 5));
    check((await p.textContent("#said")).includes("code") && (await p.isVisible("#said")), "in the margin, the pointer shows what is said");
    // In bubbles, the lines of comment are not there: no fewer annotations.
    await p.keyboard.press("b"); await p.keyboard.press("b");
    check((await p.locator("#pile .card.top .ln.told").count()) === 2, "drawn again: the strokes are there");
    // The chooser of a method, by the place of the digits.
    await p.keyboard.press("n");
    await p.evaluate(() => { while (window.table.reading().link?.name !== "area" && window.table.step(1)); });
    await p.keyboard.press("Enter");
    if (await p.isVisible("#chooser")) { await french("Digit1", "&", false); check(!(await p.isVisible("#chooser")) && (await stack(p)).length === 3, "the methods of a virtual call too: 1 without Shift"); }
    else check(false, "the call of area is virtual: a choice");
    // Kept, in this browser and nowhere else.
    await p.evaluate(() => window.table.noted());
    n = JSON.stringify(await notes());
    if (process.env.SHOT) { await p.keyboard.press("c"); await p.screenshot({ path: process.env.SHOT + "/bar.png" }); await p.keyboard.press("Escape"); await p.keyboard.press("l"); await p.screenshot({ path: process.env.SHOT + "/list.png" }); await p.keyboard.press("l"); }
    check(seen.length === asked, "not one request while annotating");
    await p.reload();
    await read(p);
    await p.evaluate(() => window.table.noted());
    check(JSON.stringify(await notes()) === n, "the page loaded again: the same annotations");
    check(!p.url().includes("why") && !/note/.test(p.url()), "the address says nothing of them");
  },

  async review({ check, fresh, open, read, rest, stack }) {
    const ctx = await fresh({ acceptDownloads: true }), p = await open("?repo=some/small&ref=trunk", ctx);
    await read(p);
    const notes = (q) => q.evaluate(async () => { await window.table.noted(); return window.table.notes(); });
    const show = async (q, name, sort) => {
      const ok = await q.evaluate(([n, s]) => { const i = window.table.findable().findIndex((x) => x.name === n && (!s || x.sort === s)); return i >= 0 && window.table.goTo(i); }, [name, sort]);
      await q.waitForTimeout(750);                                   // the card is in its place
      check(ok, "a card of " + name);
    };
    const digit = async (q, ...d) => { for (const x of d) { await q.keyboard.press("c"); await q.keyboard.press("Digit" + x); } };
    const line = async (q, i) => { let r = null; for (let k = 0; k < 100 && !r; k++) { r = await q.locator("#pile .card.top .ln .no").nth(i).boundingBox(); if (!r) await q.waitForTimeout(100); } await q.mouse.click(r.x + 10, r.y + 5); };
    await show(p, "run"); await digit(p, 1, 2, 3, 4);                                              // its comment will change, and nothing else
    await show(p, "helper"); await digit(p, 1, 2, 3, 5);                                           // its body
    await show(p, "Square::area"); await digit(p, 1, 2, 3, 4);                                     // its spaces
    await show(p, "main"); await line(p, 1); await digit(p, 2); await line(p, 2); await digit(p, 3);      // a line will go down, the other will not be there
    await show(p, "Disc::area"); await line(p, 0); await digit(p, 5); await digit(p, 1);           // taken away
    // The helper2 of tools.cpp, which helper calls.
    await show(p, "helper"); await p.keyboard.press("Enter"); await p.waitForTimeout(750);
    check((await p.textContent("#pile .card.top .title")).includes("tools.cpp"), "the helper2 of tools.cpp"); await digit(p, 4, 2, 1);      // renamed, with a comment
    let all = await notes(p);
    check(all.length === 19 && all.every((x) => !x.review && x.on), "in the version they were laid in, nothing to read again (" + all.length + ")");

    // The next version.
    const q = await open("?repo=some/small&ref=next", ctx);
    await read(q);
    check((await compared(q)).following, "N follows the changes, as long as no annotation is chosen in its list");
    all = await notes(q);
    const of = (name) => all.filter((x) => x.on === name).map((x) => x.says + (x.review ? " !" : "")).sort().join();
    check(all.length === 19, "they are all there");
    check(of("run") === "code,commentaire !,compris,désaccord !", "the comment has changed: " + of("run"));
    check(of("helper") === "code !,commentaire !,désaccord !,pas compris !", "the body has changed: " + of("helper"));
    check(of("Square::area") === "code,commentaire,compris,désaccord", "the spaces have changed: " + of("Square::area"));
    const m = all.filter((x) => x.on === "main");
    check(m.length === 2 && m.find((x) => x.says === "code").at === 2 && m.find((x) => x.says === "désaccord").at === null, "a line that went down is found, a line changed is not (" + m.map((x) => x.at) + ")");
    check(of("count_it") === "code,commentaire !,compris" && all.filter((x) => x.on === "count_it").every((x) => x.moved), "a function renamed keeps what was said of it: " + of("count_it"));
    const gone = all.filter((x) => x.on === null);
    check(gone.length === 2 && gone.every((x) => x.id.includes("Disc")), "what was said of a function taken away is there still");
    await show(q, "main");
    check((await q.textContent("#pile .card.top .quoted")).includes("return run(q);"), "the lines that are not there, at the head of the card");
    // The list, by state; the arrows and Enter; N goes through what waits, in the same order, and round again.
    await q.keyboard.press("l");
    const list = () => q.evaluate(() => [...document.querySelectorAll("#panel section:not(.batches) h3, #panel summary")].map((x) => x.textContent).join("|"));
    check((await list()) === "À revoir (9)|Ouvertes (5)|Sans objet (2)|Comprises (3)", "the list, by state (" + (await list()) + ")");
    check((await q.textContent("#panel")).includes("3 fonctions comprises sur 8 atteintes"), "how many functions are understood");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/later.png" });
    const order = await q.evaluate(() => [...document.querySelectorAll("#panel section li:not(.gone) .name")].map((x) => x.textContent)), walk = [];
    await q.keyboard.press("ArrowDown"); await q.keyboard.press("Enter");
    for (let i = 1; i <= order.length; i++) { walk.push((await stack(q)).at(-1)); await q.keyboard.press("n"); }
    check(walk.join() === [...order.slice(1), order[0]].join(), "N goes from one to the next, in the order of the list (" + walk + ")");
    for (let i = 0; i < 2; i++) await q.keyboard.press("Shift+N");
    check((await stack(q)).at(-1) === order.at(-1), "Shift N goes back, round to the last");
    await q.waitForSelector("#said:not([hidden])", { timeout: 5000 }).catch(() => {});
    check((await q.isVisible("#said")) && /désaccord/.test(await q.textContent("#said")), "what it says is shown beside it");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/n.png" });
    // At the line quoted, where it is now.
    await show(q, "run"); await q.keyboard.press("l"); await q.keyboard.press("ArrowDown"); await q.keyboard.press("Enter"); await q.waitForTimeout(200);
    check((await q.evaluate(() => document.querySelector("#pile .card.top .ln.cur").dataset.i)) === "2", "the line read is the one that was quoted");

    // Still true, understood again, closed: nothing of these waits any more.
    const chosen = async (says, what) => {
      await q.keyboard.press("c");
      for (let i = 0; i < 9; i++) { await q.keyboard.press("ArrowUp"); if ((await q.textContent(".notebar .there .selected")).startsWith(says)) break; }
      await q.keyboard.press("Enter");
      await q.click(`.notebar .kinds button:has-text("${what}")`);
    };
    await show(q, "run"); await chosen("commentaire", "toujours vrai");
    all = await notes(q);
    check(!all.find((x) => x.on === "run" && x.says === "commentaire").review, "said to be still true: no longer to read again");
    await show(q, "helper"); await digit(q, 4);
    all = await notes(q);
    check(all.filter((x) => x.on === "helper" && x.says.endsWith("compris")).map((x) => x.says + " " + x.state + " " + x.review).sort().join() === "compris ouverte false,pas compris fermée true", "understood now: the older verdict is closed");
    await q.keyboard.press("l"); await q.click("#panel li.gone button");
    check((await list()).includes("Sans objet (1)") && (await list()).includes("Fermées (2)"), "what has no card any more is closed from the list (" + (await list()) + ")");
    await q.keyboard.press("Escape");
    // In the first version, open all this time: the same, told by the other tab.
    await rest(p);
    const mine = (x) => [x.uid, x.says, x.state].join(" ");
    check((await notes(p)).map(mine).sort().join() === (await notes(q)).map(mine).sort().join(), "the two tabs have the same annotations");
    // Both at the same time.
    await show(p, "main"); await show(q, "main");
    await Promise.all([p, q].flatMap((t) => [digit(t, 1, 2, 3, 5, 4)]));
    await rest(p);
    const [here, there] = [await notes(p), await notes(q)];
    check(here.length === 30 && here.map(mine).sort().join() === there.map(mine).sort().join(), "annotated in two tabs at the same time: all are there, in both (" + here.length + ", " + there.length + ")");
    check(here.filter((x) => x.on === "main" && x.says.endsWith("compris") && x.state === "ouverte").length <= 2, "at most one verdict from each");

    // The comments asked for, in a file; then they are not withdrawn.
    await q.keyboard.press("l");
    const [md] = await Promise.all([q.waitForEvent("download"), q.click('#panel [data-batch="commentaires"] button:has-text("Exporter")')]), text = fs.readFileSync(await md.path(), "utf8");
    const asked = there.filter((x) => x.says === "commentaire" && x.state === "ouverte" && x.on);
    check(asked.every((x) => x.uid && text.includes("## A-" + x.uid.slice(0, 4))) && (text.match(/^## /gm) || []).length === asked.length, "the file has every comment asked for (" + asked.length + ")");
    for (const x of ["— commentaire — run", "- emplacement : src/main.cpp:7", "- commit : " + REPOS["some/small"].later.sha.slice(0, 10), "- chemin : main › run", "  > Draws one shape and says twice how large it is.", "- à revoir : le code a changé depuis"]) check(text.includes(x), "the file holds « " + x + " »\n" + text);
    check((await notes(q)).filter((x) => x.exported).length === asked.length, "they are known to be exported");
    await q.keyboard.press("Escape"); await show(q, "run"); await q.keyboard.press("c");
    for (let i = 0; i < 9; i++) { await q.keyboard.press("ArrowUp"); if ((await q.textContent(".notebar .there .selected")).startsWith("commentaire")) break; }
    await q.keyboard.press("Enter");
    check(!(await q.textContent(".notebar .kinds")).includes("retirer"), "exported: no longer withdrawn");
    await q.keyboard.press("Escape"); await q.keyboard.press("Escape");

    // A backup, read in another browser, twice; and the count since.
    await q.keyboard.press("l");
    const [json] = await Promise.all([q.waitForEvent("download"), q.click('#panel button:has-text("Sauvegarder")')]), file = path.join(os.tmpdir(), "ariane-" + process.pid + ".json");
    fs.copyFileSync(await json.path(), file);
    check((await q.textContent("#panel")).includes("Tout est sauvegardé"), "the list says that all is saved");
    await q.keyboard.press("l"); await show(q, "run"); await digit(q, 2); await q.keyboard.press("l");
    check((await q.textContent("#panel")).includes("1 annotation posée ou modifiée depuis la sauvegarde"), "then how many since");
    const r = await open("?repo=some/small&ref=next");
    await read(r);
    await digit(r, 1);
    for (const [n, says] of [[1, "30 annotations lues, dont 30 nouvelles"], [2, "30 annotations lues, dont 0 nouvelle"]]) {
      if (!(await r.isVisible("#panel"))) await r.keyboard.press("l");
      await r.setInputFiles("#panel input[type=file]", file);
      await r.waitForFunction((t) => document.querySelector("#panel .message")?.textContent.includes(t), says, { timeout: 5000 }).catch(async () => check(false, "read " + n + ": " + (await r.textContent("#panel .message"))));
    }
    check((await notes(r)).length === 31 && (await notes(r)).filter((x) => there.some((y) => mine(x) === mine(y))).length === 30, "in another browser: those of the file, and its own");
    fs.writeFileSync(file, '{"a": 1}');
    await r.setInputFiles("#panel input[type=file]", file);
    await r.waitForFunction(() => document.querySelector("#panel .message")?.textContent.includes("pas une sauvegarde"), null, { timeout: 5000 }).catch(() => check(false, "a file that is not a backup: said"));
    fs.unlinkSync(file);

    // Forgetting the project would forget them: asked twice, and saved if one wants.
    const e = await open("", ctx);
    await e.click("#recents .forget");
    await e.waitForSelector('#recents .forget:has-text("31 annotations")', { timeout: 5000 }).catch(async () => check(false, "forgetting a project says the annotations that go with it (" + (await e.textContent("#recents")) + ")"));
    const [again] = await Promise.all([e.waitForEvent("download"), e.click('#recents .forget:has-text("les sauvegarder")')]);
    check(JSON.parse(fs.readFileSync(await again.path(), "utf8")).notes.length === 31, "saved from there");
    await e.click('#recents .forget:has-text("31 annotations")');
    await e.waitForFunction(() => !document.querySelector("#recents"), null, { timeout: 5000 });
    check((await e.evaluate(() => ArianeNotes.store.count("github:some/small"))) === 0, "then forgotten");
  },

  async since({ check, fresh, open, read, rest, stack, seen, url }) {
    const ctx = await fresh(), p = await open("?repo=some/changes&ref=trunk", ctx);
    await read(p);
    let now = await compared(p);
    check(now.same && !now.following && now.seen.units > 10, "the first version read is the one seen");
    check(!(await p.isVisible("#since")), "and the header says nothing of it");
    await p.keyboard.press("d");
    check((await p.textContent("#panel")).includes("C'est la version ouverte"), "the panel says so");
    await p.keyboard.press("d");
    check(!(await p.isVisible("#panel")), "D closes it");

    // The next version: what was planted, and nothing else.
    const asked = seen.length, q = await open("?repo=some/changes&ref=next", ctx);
    await read(q);
    now = await compared(q);
    const told = (x) => x.q + " " + x.state + (x.review ? " !" : "") + (x.was && x.was !== x.q ? " < " + x.was : ""), sorted = (l) => l.map(told).sort().join(", ");
    const exactly = (x, where) => {
      check(x.read.map(told).join(", ") === "main changée !, body changée !, both changée, said recommentée, longer changée, fresh nouvelle", where + ", to be read, in the order of the walk: " + x.read.map(told).join(", "));
      check(sorted(x.moved) === "moved déplacée, new_name renommée < old_name", where + ", another name or another place: " + sorted(x.moved));
      check(sorted(x.data) === "Box changée, LIMIT changée", where + ", the declarations: " + sorted(x.data));
      check(x.gone.map((f) => f.q).join() === "gone" && !x.goneData.length, where + ", taken away: " + x.gone.map((f) => f.q));
      check(x.following && !x.older && !x.same, where + ", N follows them");
    };
    exactly(now, "planted");
    check(seen.slice(asked).every((x) => !/a1b2c0/.test(x.path)), "nothing of the first version is asked again");
    check(/^6 changements depuis le \d+/.test(await q.textContent("#since")), "the header says how many (" + (await q.textContent("#since")) + ")");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/since-open.png" });

    // N, in this order, from main, which is at the front; the band and the bubble say what has changed; round again.
    const chip = (t) => t.textContent("#pile .card.top .title .chip.since"), walk = [], header = () => q.textContent("#since");
    check((await chip(q)) === "changée · commentaire à revoir · 1 endroit", "the card at the front says its state");
    for (let i = 0; i < 6; i++) { await q.keyboard.press("n"); await q.waitForTimeout(60); walk.push((await stack(q)).at(-1)); }
    check(walk.join() === "body,both,said,longer,fresh,main", "N goes from one to the next, and round (" + walk + ")");
    check((await header()) === "Changement 1 sur 6", "the header says where it is (" + (await header()) + ")");
    await q.keyboard.press("Shift+N"); await rest(q);
    check((await stack(q)).join() === "main,fresh" && (await chip(q)) === "nouvelle", "Shift N goes back, by the shortest way (" + (await stack(q)) + ")");
    await q.waitForSelector("#said:not([hidden])", { timeout: 5000 }).catch(() => {});
    check((await q.isVisible("#said")) && (await q.textContent("#said")).includes("n'était pas dans la version vue"), "what is new is said beside it");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/since-n.png" });

    // The page loaded again goes on from there.
    await q.reload(); await read(q); exactly(await compared(q), "loaded again");
    check((await header()) === "Changement 6 sur 6", "and goes on from there (" + (await header()) + ")");

    // The panel: the same list, then what is folded; its rows and the arrows lead to the cards.
    await q.click("#since");
    const names = () => q.evaluate(() => [...document.querySelectorAll("#panel ol.read li")].map((li) => li.querySelector(".state").textContent + " " + li.querySelector(".name").textContent + (li.classList.contains("selected") ? " *" : "")).join());
    check((await names()) === "changée main,changée body,changée both,recommentée said,changée longer,nouvelle fresh *", "the panel has the list, and where the reader is (" + (await names()) + ")");
    const folds = await q.evaluate(() => [...document.querySelectorAll("#panel summary")].map((x) => x.textContent).join("|"));
    check(folds === "Fonctions retirées, ou plus atteintes (1)|Fonctions renommées ou déplacées, au même texte (2)|Déclarations (2)", "and what is folded (" + folds + ")");
    check((await q.textContent("#panel")).includes("3 changées (2 commentaires à revoir), 1 nouvelle, 1 recommentée".replace("3", "4")), "how many of each (" + (await q.textContent("#panel")).slice(0, 300) + ")");
    check((await q.getAttribute('#panel a:has-text("comparer")', "href")) === "https://github.com/some/changes/compare/" + REPOS["some/changes"].sha.slice(0, 10) + "..." + REPOS["some/changes"].later.sha.slice(0, 10), "the link to the comparison of GitHub");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/since-panel.png" });
    await q.click("#panel summary >> nth=2"); await q.click('#panel li:has-text("LIMIT")'); await rest(q);
    check((await stack(q)).at(-1) === "LIMIT" && (await chip(q)) === "changée · 1 endroit", "a declaration opens from there, with its state");
    await q.keyboard.press("n");
    check((await stack(q)).at(-1) === "main", "N goes on from the last function that it has shown");

    // The older text: the same function, in the version seen, in another tab.
    await q.keyboard.press("d");
    const [old] = await Promise.all([ctx.waitForEvent("page"), q.click('#panel li:has-text("longer") a')]);
    await read(old); await rest(old);
    check((await stack(old)).at(-1) === "longer" && (await old.textContent("#pile .card.top pre")).includes("x + 6; }"), "the older text opens in another tab (" + (await stack(old)) + ")");
    check((await compared(old)).same, "which is the version seen");
    await q.click("#panel summary >> nth=0");
    const [lost] = await Promise.all([ctx.waitForEvent("page"), q.click('#panel li.gone:has-text("gone") a')]);
    await read(lost); await rest(lost);
    check((await stack(lost)).at(-1) === "gone", "and what was taken away opens there (" + (await stack(lost)) + ")");
    await old.close(); await lost.close();

    // Suspended, N goes to the annotations, and so it does when one is chosen in its list; a draw comes before both.
    await q.click('#panel button:has-text("Suspendre")'); await q.keyboard.press("Escape");
    await q.evaluate(() => { const i = window.table.findable().findIndex((x) => x.name === "kept"); window.table.goTo(i); }); await rest(q);
    await q.keyboard.press("c"); await q.keyboard.press("Digit2"); await q.evaluate(() => window.table.noted());
    await q.keyboard.press("Escape"); await rest(q);
    await q.keyboard.press("n"); await rest(q);
    check((await stack(q)).at(-1) === "kept" && /^6 changements/.test(await header()), "suspended: N goes to the annotations (" + (await stack(q)) + ")");
    await q.keyboard.press("d"); await q.click('#panel button:has-text("Reprendre")'); await q.keyboard.press("n"); await rest(q);
    check((await stack(q)).at(-1) === "body", "taken up again, from where it was (" + (await stack(q)) + ")");
    await q.keyboard.press("l"); await q.click('#panel li:has-text("kept")'); await rest(q); await q.keyboard.press("n"); await rest(q);
    check((await stack(q)).at(-1) === "kept" && !(await compared(q)).following, "an annotation chosen in its list: N stays with them (" + (await stack(q)) + ")");
    await q.keyboard.press("d"); await q.click('#panel ol.read li:has-text("both")'); await rest(q); await q.keyboard.press("n"); await rest(q);
    check((await stack(q)).at(-1) === "said" && (await compared(q)).following, "a change chosen in its own: N goes on from there (" + (await stack(q)) + ")");
    const drawn = await q.evaluate(async () => { await window.table.draw({ of: "fonctions", n: 9 }); await window.table.noted(); return window.table.draws().list[0].drawn.map((r) => r.q); });
    await q.keyboard.press("Escape"); await q.keyboard.press("n"); await rest(q);
    check((await stack(q)).at(-1) === drawn[0] && !(await compared(q)).following, "a draw is followed first (" + (await stack(q)) + ", " + drawn[0] + ")");
    await q.evaluate(() => { localStorage.setItem("ariane.draw:github:some/changes", "none"); });

    // Seen: nothing is left; the other tab is told, and its version is now an older one; taken back.
    await q.keyboard.press("d"); await q.click('#panel button:has-text("Tout marquer comme vu")');
    await q.waitForSelector('#panel button:has-text("Annuler")');
    check((await compared(q)).same && !(await q.isVisible("#since")) && (await q.locator("#pile .chip.since").count()) === 0, "all marked as seen: nothing to read any more");
    await p.waitForFunction(() => window.table.since().older, null, { timeout: 5000 }).catch(() => check(false, "the other tab knows that its version is older"));
    check(!(await p.isVisible("#since")), "an older version is not compared");
    await q.click('#panel button:has-text("Annuler")');
    await q.waitForFunction(() => !window.table.since().same, null, { timeout: 5000 }).catch(() => check(false, "taken back"));
    exactly({ ...(await compared(q)), following: true }, "taken back");
    await p.waitForFunction(() => window.table.since().same, null, { timeout: 5000 }).catch(() => check(false, "and the other tab knows it"));
    await q.click('#panel button:has-text("Tout marquer comme vu")'); await q.waitForSelector('#panel button:has-text("Annuler")');
    await p.waitForFunction(() => window.table.since().older, null, { timeout: 5000 });
    await p.keyboard.press("d");
    check((await p.textContent("#panel")).includes("plus ancienne que la version vue"), "the panel says why it is not compared");
    await p.click('#panel button:has-text("Marquer celle-ci")');
    await p.waitForFunction(() => window.table.since().same, null, { timeout: 5000 }).catch(() => check(false, "an older version may be taken as the one seen"));

    // Other settings are another reading: they have their own version seen.
    const r = await open("?repo=some/changes&ref=next&from=kept", ctx);
    await read(r);
    check((await compared(r)).same, "from another function, the first version read is the one seen");
    await r.close();
    // Forgotten with the project.
    const e = await open("", ctx);
    check((await e.evaluate(() => ArianeNotes.store.load("github:some/changes", "seen"))).length === 2, "one version seen for each settings");
    await e.evaluate(() => ArianeNotes.store.forget("github:some/changes"));
    check((await e.evaluate(() => ArianeNotes.store.load("github:some/changes", "seen"))).length === 0, "forgotten with the project");

    // From the disk: the same folder, changed meanwhile. There is no older text to open.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-")), here = path.join(dir, "changes"), lay = (files) => { fs.rmSync(here, { recursive: true, force: true }); for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(here, f)), { recursive: true }); fs.writeFileSync(path.join(here, f), t); } };
    try {
      const d = await open("", await fresh());
      for (const [files, last] of [[CHANGES, false], [CHANGED, true]]) {
        lay(files);
        await d.goto(url); await d.waitForSelector("#repo"); await chooseFolder(d, here); await read(d);
        const x = await compared(d);
        if (last) exactly(x, "from the disk"); else check(x.same, "a folder, read once");
      }
      await d.keyboard.press("d");
      check((await d.locator("#panel a").count()) === 0 && (await d.locator("#panel ol.read li").count()) === 6, "the list, and no link to GitHub");
    } finally { fs.rmSync(dir, { recursive: true }); }

    // TypeScript: a function renamed, one changed, one commented, and a module that runs something more.
    const web = await fresh(), w = await open("?repo=some/web&ref=trunk&from=index.html", web);
    await read(w); await compared(w);
    const x = await open("?repo=some/web&ref=next&from=index.html", web);
    await read(x);
    now = await compared(x);
    check(sorted([...now.read, ...now.moved, ...now.data]) === WEB_NEXT.want && !now.gone.length && !now.goneData.length, "in TypeScript, what was planted: " + sorted([...now.read, ...now.moved, ...now.data]) + "; taken away: " + now.gone.concat(now.goneData).map((f) => f.q));
  },
  async lines({ check, fresh, open, read, rest, stack, url }) {
    const ctx = await fresh(), p = await open("?repo=some/lines&ref=trunk", ctx);
    await read(p); await compared(p);
    const q = await open("?repo=some/lines&ref=next", ctx), face = async (want, what) => { const got = await marksOf(q); for (const [k, v] of Object.entries(want)) check(got[k] === v, what + ", " + k + ": " + JSON.stringify(got[k]) + " and not " + JSON.stringify(v)); };
    const press = async (...keys) => { for (const k of keys) { await q.keyboard.press(k); await q.waitForTimeout(40); } await rest(q); }, says = () => q.waitForSelector("#said:not([hidden])", { timeout: 5000 }).then(() => q.textContent("#said"), () => "nothing");
    await read(q); await compared(q);
    check((await q.evaluate(() => window.table.places())).kept, "the text of the version seen is kept");
    await face({ lines: "", chip: null }, "main, which has not changed");

    // N: the first place of a function, in sight. A comment changed is in its bubble, and its line is a place.
    await press("n");
    check((await stack(q)).at(-1) === "steps", "the first function changed (" + (await stack(q)) + ")");
    await face({ lines: "4:new+new-said [10], 7:new [a += 33;], 9:new [a += 34;], 10:cut", chip: "changée · endroit 1 sur 2", at: 4, sees: true }, "steps");
    await q.waitForSelector(".bubble .fresh", { timeout: 5000 }).catch(() => {});
    check((await q.evaluate(() => [...document.querySelectorAll(".bubble .fresh")].map((x) => x.textContent).join("|"))) === "One, or more.", "what is new in the bubble (" + (await q.evaluate(() => document.querySelector(".bubble") && document.querySelector(".bubble").innerHTML)) + ")");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/lines-n.png" });
    // A: the older lines, above each place; they have no number, the arrows pass over them, the line read stays where it is.
    const high = () => q.evaluate(() => { const c = document.querySelector("#pile .card.top"), pre = c.querySelector("pre"); return c.querySelector(".ln.cur").offsetTop - pre.scrollTop; }), before = await high();
    await press("a");
    await face({ lines: "-// One. [One.], -a += 1; [1], 4:new+new-said [10], 7:new [a += 33;], 9:new [a += 34;], -// Four. [Four.], 10:cut", at: 4 }, "steps, with its older lines");
    check((await q.evaluate(() => [...document.querySelectorAll("#pile .card.top .was .no")].every((x) => x.textContent === "−" && !document.querySelector("#pile .card.top .was a")))), "with no number and no link");
    check((await high()) - before <= 60, "the line read goes no lower than what comes above it (" + before + ", " + (await high()) + ")");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/lines-a.png" });
    // E: the next place, then no more; Shift E: back. The band says where.
    await press("e"); await face({ at: 7, chip: "changée · endroit 2 sur 2", sees: true }, "E");
    await press("e"); await face({ at: 7 }, "E, at the last place");
    check(/dernier endroit de cette carte. N mène au changement suivant/.test(await says()), "it is said, and what N does (" + (await says()) + ")");
    await press("Shift+E"); await face({ at: 4 }, "Shift E");
    await press("Shift+E"); check(/premier endroit/.test(await says()), "nothing before (" + (await says()) + ")");
    // The comments in the text: the same places, the comment on its own lines.
    await press("b"); await face({ lines: "-// One. [One.], -a += 1; [1], 3:new [One, or more.], 4:new [10], 7:new [a += 33;], 9:new [a += 34;], -// Four. [Four.], 10:cut" }, "steps, its comments in the text");
    await press("b", "a"); await face({ lines: "4:new+new-said [10], 7:new [a += 33;], 9:new [a += 34;], 10:cut" }, "A again: the older lines are hidden");

    // The other functions: a line gone, a comment above changed or gone, a place far down, a text of several lines.
    const goes = [];
    for (const [name, want, older] of [
      ["first", { lines: "2:cut", chip: "changée · 1 endroit", at: 2, sees: true }, { lines: "-x += 5; [x += 5;], 2:cut" }],
      ["head", { lines: "", chip: "recommentée", note: "new [does not.]" }, { note: "new [does not.|does.]" }],
      ["bare", { lines: "", chip: "recommentée", note: "new" }, { note: "new [Bare soon.]" }],
      ["far", { lines: "62:new [600]", chip: "changée · 1 endroit", at: 62, sees: true, note: "new [29, the last,]", more: "▾ tout le commentaire, changé plus bas" }, { lines: "-x += 60; [60], 62:new [600]", at: 62, sees: true }],
      ["verse", { lines: "3:new [2], 4:new", chip: "changée · 1 endroit", at: 3 }, { lines: "-two [two], 3:new [2], 4:new" }],
      ["added", { lines: "0:new [more(|)]", chip: "changée · 1 endroit" }, {}],
    ]) {
      await press("n"); goes.push((await stack(q)).at(-1));
      await face(want, name);
      if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/lines-" + name + ".png" });
      const was = await high(); await press("a"); await face(older, name + ", with what was there");
      if (name === "far") check(Math.abs((await high()) - was) < 1, "the line read stays at its height (" + was + ", " + (await high()) + ")");
      await press("a");
    }
    check(goes.join() === "first,head,bare,far,verse,added", "in the order of the walk (" + goes + ")");
    await press("n"); check((await stack(q)).at(-1) === "more", "then the new one");
    await face({ lines: "", chip: "nouvelle" }, "a new function: no line is marked");
    await press("a"); check(/n'était pas dans la version vue/.test(await says()), "nor has any older one (" + (await says()) + ")");
    await q.evaluate(() => { const i = window.table.findable().findIndex((x) => x.name === "head"); window.table.goTo(i); }); await rest(q);
    await press("e"); check(/Seul son commentaire de tête a changé/.test(await says()), "E, where only the comment above has changed (" + (await says()) + ")");
    // The declarations: the same rules.
    for (const [name, want] of [["Pair", { lines: "2:new [long]", chip: "changée · 1 endroit", at: 2 }], ["GONE", { lines: "1:cut-after", chip: "changée · 1 endroit", at: 1 }]]) {
      await press("d"); await q.evaluate((n) => { for (const d of document.querySelectorAll("#panel details")) d.open = true; [...document.querySelectorAll("#panel li")].find((li) => li.querySelector(".name") && li.querySelector(".name").textContent === n).click(); }, name); await rest(q);
      check((await stack(q)).at(-1) === name, name + " opened (" + (await stack(q)) + ")"); await face(want, name);
      await press("a"); await face({ lines: name === "Pair" ? "-int b; [int b;], -int c; [int], 2:new [long]" : "1:cut-after, -+ 2 [+ 2]" }, name + ", with what was there"); await press("a");
    }
    // A card opened by a call opens at its own line, as usual.
    await q.evaluate(() => window.table.goTo(window.table.findable().findIndex((x) => x.name === "far"))); await rest(q);
    check((await marksOf(q)).at !== 62, "opened by its name, far is at its beginning");

    // A version seen that has no text: its functions are said changed, their lines are not marked, and it is said.
    await p.close();
    await q.evaluate(async () => { const s = ArianeNotes.store, [{ text, ...r }] = await s.load("github:some/lines", "seen"); await s.see({ ...r, at: new Date().toISOString() }); });
    await q.reload(); await read(q); await compared(q); await press("n");
    const bare = await marksOf(q);
    check(bare.lines === "" && /^changée$|^recommentée$/.test(bare.chip), "no text kept: no line marked (" + JSON.stringify(bare) + ")");
    await press("e"); check(/L'ancien texte n'est pas gardé/.test(await says()), "E says why (" + (await says()) + ")");
    await press("d"); check((await q.textContent("#panel")).includes("Rouvrir la version vue le complète"), "and so does the panel"); await press("d");
    // That version open again completes it, and the other tab knows it.
    const at = (await q.evaluate(() => ArianeNotes.store.load("github:some/lines", "seen")))[0].at;
    const again = await open("?repo=some/lines&ref=trunk", ctx); await read(again); check((await compared(again)).same, "the version seen, open again");
    await q.waitForFunction(async () => (await window.table.places()).kept, null, { timeout: 5000 }).catch(() => check(false, "its text is kept again"));
    check((await q.evaluate(() => ArianeNotes.store.load("github:some/lines", "seen")))[0].at === at, "and it is still the same version seen");
    check((await marksOf(q)).chip.includes("endroit"), "the lines are marked in the other tab (" + JSON.stringify(await marksOf(q)) + ")");
    // Marked as seen, then taken back: with its text.
    await press("d"); await q.click('#panel button:has-text("Tout marquer comme vu")'); await q.waitForSelector('#panel button:has-text("Annuler")');
    check((await q.locator("#pile .ln.new, #pile .ln.cut, #pile .was").count()) === 0, "all marked as seen: no line is marked any more");
    await q.click('#panel button:has-text("Annuler")'); await q.waitForFunction(() => !window.table.since().same, null, { timeout: 5000 }); await press("Escape");
    check((await marksOf(q)).chip.includes("endroit") && (await q.evaluate(() => window.table.places())).kept, "taken back, with its text (" + JSON.stringify(await marksOf(q)) + ")");
    // A text that is not the one that was compared is not shown.
    await q.evaluate(async () => { const s = ArianeNotes.store, [r] = await s.load("github:some/lines", "seen"), t = await s.texts(r); for (const x of t) x[2] += "\nint wrong;"; await s.see({ ...r, at: new Date().toISOString() }, { texts: t }); });
    await q.reload(); await read(q); await compared(q); await press("n"); await press("a");
    check((await q.locator("#pile .ln.new, #pile .ln.cut, #pile .was").count()) === 0, "another text than the one compared marks nothing");
    await q.evaluate(() => ArianeNotes.store.forget("github:some/lines"));
    check((await q.evaluate(async () => { const s = ArianeNotes.store; return new Promise((ok) => { const r = indexedDB.open("ariane-notes"); r.onsuccess = () => { const n = r.result.transaction("texts").objectStore("texts").count(); n.onsuccess = () => { r.result.close(); ok(n.result); }; }; }); })) === 0, "forgotten with the project");

    // From the disk, where there is no older text to ask for.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-")), here = path.join(dir, "lines");
    try {
      const d = await open("", await fresh());
      for (const files of [LINES, LINES_NEXT]) {
        fs.rmSync(here, { recursive: true, force: true });
        for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(here, f)), { recursive: true }); fs.writeFileSync(path.join(here, f), t); }
        await d.goto(url); await d.waitForSelector("#repo"); await chooseFolder(d, here); await read(d); await compared(d);
      }
      await d.keyboard.press("n"); await rest(d); await d.keyboard.press("a");
      check((await marksOf(d)).lines === "-// One. [One.], -a += 1; [1], 4:new+new-said [10], 7:new [a += 33;], 9:new [a += 34;], -// Four. [Four.], 10:cut", "from the disk: the same (" + JSON.stringify(await marksOf(d)) + ")");
    } finally { fs.rmSync(dir, { recursive: true }); }

    // TypeScript.
    const web = await fresh(), w = await open("?repo=some/web&ref=trunk&from=index.html", web);
    await read(w); await compared(w);
    const x = await open("?repo=some/web&ref=next&from=index.html", web);
    await read(x); await compared(x);
    const seenIn = {}, there = { "src/main.ts": "-function report(s: Shape) { [report], 33:new [tell], -report(listener); [report], 53:new [tell]", openView: "-for (const s of shapes) report(s); [report], 7:new [tell]",
      closeAll: "-const { close, line: said } = report(shapes[0]); [report], 1:new [tell]", clear: "", "src/store.ts": "12:new-said" };
    for (const { q: name } of (await compared(x)).read) { await x.evaluate((n) => window.table.goTo(window.table.findable().findIndex((f) => f.name === n)), name); await rest(x); await x.keyboard.press("a"); seenIn[name] = (await marksOf(x)).lines; await x.keyboard.press("a"); }
    check(JSON.stringify(seenIn) === JSON.stringify(there), "in TypeScript, what was planted: " + JSON.stringify(seenIn, null, 1));
  },
  async answers({ check, fresh, open, read, rest, seen }) {
    const ctx = await fresh({ acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] }), p = await open("?repo=some/small&ref=trunk", ctx);
    await read(p);
    const notes = (q) => q.evaluate(async () => { await window.table.noted(); return window.table.notes(); });
    const show = async (q, name) => { check(await q.evaluate((n) => { const i = window.table.findable().findIndex((x) => x.name === n); return i >= 0 && window.table.goTo(i); }, name), "a card of " + name); await q.waitForTimeout(750); };
    const say = async (q, k, text = "") => { await q.keyboard.press("c"); if (text) { await q.keyboard.type(text); await q.keyboard.press("Enter"); } await q.keyboard.press("Digit" + k); };
    const list = async (q) => { if (!(await q.isVisible("#panel"))) await q.keyboard.press("l"); return q.textContent("#panel"); };
    const message = async (q, want, what) => { await q.waitForFunction((t) => document.querySelector("#panel .message")?.textContent.includes(t), want, { timeout: 5000 }).catch(async () => check(false, what + ": " + (await q.textContent("#panel")).slice(0, 500))); return q.textContent("#panel .message"); };
    await show(p, "run"); await say(p, 1, "twice or once?"); await say(p, 3);
    await show(p, "helper"); await say(p, 1); await say(p, 2);
    await show(p, "Square::area"); await say(p, 1); await say(p, 2);
    await show(p, "main"); await say(p, 5, "why 3?"); await show(p, "twice"); await say(p, 1); await say(p, 4);
    const asked = seen.length;

    // The three files.
    let said = await list(p);
    check(["Commentaires : 4 demandes", "Code à clarifier : 2 demandes", "À instruire : 2 demandes"].every((x) => said.includes(x)), "what there is to give to a session, batch by batch (" + said + ")");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/batches.png" });
    const files = {}, NAMES = { "commentaires": "commentaires-some-small-", "code": "code-some-small-", "à instruire": "a-instruire-some-small-" };
    for (const [batch, name] of Object.entries(NAMES)) {
      const [file] = await Promise.all([p.waitForEvent("download"), p.click(`#panel [data-batch="${batch}"] button:has-text("Exporter")`)]);
      check(file.suggestedFilename().startsWith(name) && file.suggestedFilename().endsWith(".md"), "the name of the file (" + file.suggestedFilename() + ")");
      files[batch] = fs.readFileSync(await file.path(), "utf8");
      await p.waitForFunction((b) => !document.querySelector(`#panel [data-batch="${b}"]`), batch, { timeout: 5000 });
    }
    const heads = (text) => (text.match(/^## A-[0-9a-f]{4} — .*$/gm) || []).map((l) => l.slice(12)).sort().join();
    check(heads(files.commentaires) === "commentaire — Square::area,commentaire — helper,commentaire — run,commentaire — twice" && heads(files.code) === "code — Square::area,code — helper" && heads(files["à instruire"]) === "désaccord — run,pas compris — main", "each demand in its batch, « compris » in none (" + Object.values(files).map(heads) + ")");
    check(files["à instruire"].includes("aucun commit") && files["à instruire"].includes("- réponse : conclu, aucun des deux — <pourquoi>") && !files["à instruire"].includes("fait, <") && files.code.includes("sans changer ce qu'il fait") && files.commentaires.includes("les lexèmes des fichiers touchés restent les mêmes"), "each file begins with what is asked");
    said = await list(p);
    check(said.includes("Commentaires : 4 demandes exportées, sans réponse") && !(await p.isVisible("#panel .batches button")), "given already: not given twice (" + said + ")");
    await p.check("#panel .batches input");
    check((await list(p)).includes("Commentaires : 4 demandes "), "unless one asks for it");
    await p.click('#panel [data-batch="à instruire"] button:has-text("Copier")');
    await message(p, "À instruire : 2 demandes copiées", "copied");
    check((await p.evaluate(() => navigator.clipboard.readText())) === files["à instruire"], "the text copied is the one of the file");
    await p.uncheck("#panel .batches input");
    await p.keyboard.press("Escape");

    // Answered, and brought back on the page of the next version: dropped, chosen, pasted.
    const later = REPOS["some/small"].later.sha.slice(0, 10), answer = (text, how) => text.split(/(?=^## )/m).map((s) => { const k = Object.keys(how).find((k) => s.startsWith("## ") && s.split("\n")[0].endsWith("— " + k)); return k ? s.replace(/^- réponse :$/m, "- réponse : " + how[k]) : s; }).join("");
    const q = await open("?repo=some/small&ref=next", ctx);
    await read(q);
    await notes(q);
    const drop = async (t, name, text) => { const data = await t.evaluateHandle(([n, x]) => { const d = new DataTransfer(); d.items.add(new File([x], n)); return d; }, [name, text]); await t.dispatchEvent("#pile", "drop", { dataTransfer: data }); };
    const comments = answer(files.commentaires, { "run": "fait, " + later, "helper": "fait, " + later + " — « helper » dit ce qu'il fait", "Square::area": "fait, `" + later + "`" });
    await drop(q, "x.md", comments);
    said = await message(q, "3 réponses à relire", "the answers of a file dropped on the page");
    check(/Sans réponse : A-[0-9a-f]{4}\./.test(said), "the demand that has none is named (" + said + ")");
    await drop(q, "x.md", comments);
    check((await message(q, "3 réponses déjà lues", "read again")).includes("Aucune réponse nouvelle"), "the same file again: nothing new");
    await q.setInputFiles("#panel input[type=file]", { name: "code.md", mimeType: "text/markdown", buffer: Buffer.from(answer(files.code, { "helper": "fait, " + later, "Square::area": "plus tard" }) + "\n## A-ffffffffff\n- réponse : fait\n") });
    said = await message(q, "1 réponse à relire", "the answers of a file chosen");
    check(/Réponse illisible, A-[0-9a-f]{4} : « plus tard »/.test(said) && said.includes("Clé inconnue ici : A-ffffffffff"), "what cannot be read is named (" + said + ")");
    await copy(q, answer(files["à instruire"], { "main": "conclu, aucun des deux — " + EVIL, "run": "question — once a call, or once a program?" }));
    await q.keyboard.press("Control+v");
    await message(q, "2 réponses à relire", "the answers pasted");
    await copy(q, "something else");
    await q.keyboard.press("Control+v");
    await message(q, "Rien à lire", "a text that is none of this");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/answers.png" });

    // What waits is first in the list, with what this version shows of it.
    check((await q.evaluate(() => document.querySelector("#panel section:not(.batches) h3").textContent)) === "À relire (6)", "six answers to read again, first");
    const rows = await q.evaluate(() => Object.fromEntries([...document.querySelectorAll("#panel section:not(.batches)")][0].querySelectorAll("li").values().map((li) => [li.querySelector("b").textContent + " " + li.querySelector(".name").textContent, li.querySelector(".answer").textContent])));
    for (const [k, want] of Object.entries({ "commentaire run": "Dans cette version, le commentaire a changé, et pas le code.", "commentaire helper": "Dans cette version, le code a changé, et pas le commentaire.", "commentaire Square::area": "Dans cette version, rien n'a changé.", "code helper": "Dans cette version, le code a changé.", "pas compris main": "Réponse : conclu, aucun des deux — " + EVIL, "désaccord run": "Réponse : question — once a call" }))
      check((rows[k] || "").includes(want), k + ": « " + want + " » (" + rows[k] + ")");
    check(!(await q.$("#panel li a")), "the version that the answers name is the one open: no link");
    check(!(await q.evaluate(() => window.hacked)) && !(await q.$("#panel img")), "an answer is a text");
    await q.keyboard.press("Escape");
    check(/à relire/.test(await q.evaluate(() => { window.table.goTo(window.table.findable().findIndex((x) => x.name === "run")); return document.querySelector("#pile .card.top .title").textContent; })), "the card says that there is an answer");

    // N leads to each; closed from its card, or opened again with a note, which goes with the next file.
    const act = async (t, what) => { await t.keyboard.press("c"); await t.keyboard.press("ArrowUp"); await t.keyboard.press("Enter"); await t.click(`.notebar .kinds button:has-text("${what}")`); };
    const waiting = async () => (await notes(q)).filter((x) => x.state === "répondue").length;
    const met = [];
    for (let i = 0; i < 5; i++) {
      await q.keyboard.press("n"); await q.waitForFunction(() => !document.querySelector("#said").hidden, null, { timeout: 5000 }).catch(() => {}); await rest(q);
      const tip = await q.textContent("#said");
      check(/, à relire/.test(tip) && tip.includes("Réponse : "), "N shows the answer beside its card (" + tip + ")");
      if (process.env.SHOT && i === 0) await q.screenshot({ path: process.env.SHOT + "/back.png" });
      const before = (await notes(q)).filter((x) => x.state === "répondue").map((x) => x.uid), again = tip.includes("once a call");
      met.push(tip.slice(0, 11));
      if (again) { await act(q, "rouvrir"); await q.keyboard.type("once a call"); await q.keyboard.press("Enter"); } else await act(q, "fermer");
      const now = (await notes(q)).filter((x) => x.state === "répondue").map((x) => x.uid), done = before.filter((u) => !now.includes(u));
      check(done.length === 1 && (await notes(q)).find((x) => x.uid === done[0]).state === (again ? "ouverte" : "fermée"), "the one that N led to is the one acted on (" + met + ")");
    }
    check((await waiting()) === 1, "one is left");
    said = await list(q);
    check(said.includes("À instruire : 1 demande ") && said.includes("À relire (1)"), "opened again: to be given again (" + said + ")");
    const [second] = await Promise.all([q.waitForEvent("download"), q.click('#panel [data-batch="à instruire"] button:has-text("Exporter")')]), text = fs.readFileSync(await second.path(), "utf8");
    check(/^## A-[0-9a-f]{4}-2 — désaccord — run$/m.test(text) && text.includes("- réponse précédente : question — once a call, or once a program?\n- note : once a call\n- réponse :\n") && (text.match(/^## /gm) || []).length === 1, "the second time, with what was said (" + text + ")");
    await drop(q, "x.md", answer(files["à instruire"], { "run": "refusé — no" }));
    await message(q, "Donnée avant la réouverture", "an answer to the first file is not taken");
    await drop(q, "x.md", answer(text, { "run": "conclu, le commentaire — il date" }));
    await message(q, "1 réponse à relire", "an answer to the second is");
    await q.keyboard.press("Escape");

    // The fault is in the code: the reader has it repaired, in a batch of its own.
    const doubt = async () => (await notes(q)).find((x) => x.says === "désaccord"), wanted = async () => { for (let i = 0; i < 2; i++) { await q.keyboard.press("n"); await q.waitForTimeout(900); if ((await q.textContent("#said")).startsWith("désaccord")) return; } check(false, "N leads to the disagreement"); };
    await wanted(); await q.keyboard.press("c"); await q.keyboard.press("ArrowUp"); await q.keyboard.press("Enter");
    check(!(await q.textContent(".notebar .kinds")).includes("faire corriger"), "a comment at fault: nothing to repair in the code");
    await q.keyboard.press("Escape"); await q.keyboard.press("Escape");
    await drop(q, "x.md", answer(text, { "run": "conclu, le code — `run` counts twice" }));
    await message(q, "1 réponse à relire", "the last answer counts");
    await q.keyboard.press("Escape");
    await wanted(); await act(q, "faire corriger"); await q.keyboard.type("yes, once"); await q.keyboard.press("Enter");
    check((await doubt()).fix && (await doubt()).state === "ouverte", "to be repaired");
    said = await list(q);
    check(said.includes("À corriger : 1 demande ") && !said.includes("À instruire") && said.includes("· à corriger"), "in a batch of its own (" + said + ")");
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT + "/fix.png" });
    const [third] = await Promise.all([q.waitForEvent("download"), q.click('#panel [data-batch="à corriger"] button:has-text("Exporter")')]), fix = fs.readFileSync(await third.path(), "utf8");
    check(third.suggestedFilename().startsWith("a-corriger-some-small-") && fix.includes("un test qui échoue") && /^## A-[0-9a-f]{4}-3 — à corriger — run$/m.test(fix) && fix.includes("- réponse précédente : conclu, le code — `run` counts twice\n- note : yes, once\n- réponse :\n"), "its file says what was found (" + fix + ")");
    await drop(q, "x.md", answer(fix, { "run": "fait, " + later + " — tests/run.cpp" }));
    await message(q, "1 réponse à relire", "the answer to it");
    check((await list(q)).includes("Dans cette version, le code de cette fonction n'a pas changé."), "what this version shows of it");
    await q.keyboard.press("Escape");

    // An answer too long for the space beside the card: it is said, and the list has all of it.
    await q.evaluate(async () => { const N = ArianeNotes, [n] = (await N.store.load("github:some/small")).filter((x) => N.view(x).says === "désaccord"); await N.store.add([N.after(n, N.event("repondre", { kind: "question", text: "word ".repeat(1500) + "end" }))]); });
    await q.reload(); await read(q); await notes(q);
    await q.keyboard.press("n"); await q.waitForTimeout(900);
    for (let i = 0; i < 3 && !(await q.textContent("#said")).includes("word"); i++) { await q.keyboard.press("n"); await q.waitForTimeout(900); }
    check(await q.evaluate(() => document.querySelector("#said").classList.contains("cut")), "an answer cut is said to be");
    check((await list(q)).includes("word end"), "and it is whole in the list");
    await q.keyboard.press("Escape");

    // On the page of the first version: the same, told by the other; the version of an answer is one key away.
    await notes(p); await rest(p);
    said = await list(p);
    check(said.includes("À relire (2)") && said.includes("ouvrir " + later), "the other tab has the answers, and a link to the version they name (" + said + ")");
    check((await p.getAttribute('#panel li a', "href")).startsWith("?repo=some/small&ref=" + later + "&at="), "the link (" + (await p.getAttribute('#panel li a', "href")) + ")");
    check(seen.filter((x) => x.host).length - asked <= 8, "nothing asked to GitHub but the second version (" + (seen.length - asked) + ")");
    const [, , ...rest2] = (await notes(p)).filter((x) => x.state === "répondue" && x.answer.commit);
    check(rest2.length === 0, "one answer « fait » is left");
    await p.click("#panel li a");
    await p.waitForFunction((v) => window.table && location.search.includes("ref=" + v), later, { timeout: 30000 }).catch(() => check(false, "the version opened (" + p.url() + ")"));
    await read(p);
    check((await notes(p)).length === 9, "with all the annotations");
  },

  // What the first pages kept, and a browser that keeps nothing.
  async draw({ check, fresh, open, read, rest, stack, seen, url }) {
    const ctx = await fresh({ acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    // A browser that kept annotations before there were draws.
    const first = await open("", ctx);
    await first.evaluate(() => new Promise((ok, no) => {
      const r = indexedDB.open("ariane-notes", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("notes", { keyPath: "uid" }).createIndex("project", "project"); r.result.createObjectStore("saved"); };
      r.onerror = no;
      r.onsuccess = () => { const t = r.result.transaction(["notes", "saved"], "readwrite"), n = ArianeNotes.lay("github:some/many", { says: "code", on: { id: "c:@F@alone#I#", q: "alone", file: "src/main.cpp", line: 6, commit: "x", h: null, c: null }, lines: null, path: [], text: "kept" }); t.objectStore("notes").put(n); t.objectStore("saved").put("2026-12-01T00:00:00.000Z", "github:some/many"); t.oncomplete = () => { r.result.close(); ok(); }; };
    }));
    const p = await open("?repo=some/many&at=main&at=f5", ctx);
    await read(p);
    await rest(p);
    const draws = (q) => q.evaluate(async () => { await window.table.noted(); return window.table.draws(); }), last = async (q) => (await draws(q)).list.at(-1);
    const notes = (q) => q.evaluate(async () => { await window.table.noted(); return window.table.notes(); });
    const header = (q) => q.evaluate(() => (document.querySelector("#draw").hidden ? "" : document.querySelector("#draw").textContent)), panel = async (q) => { if (!(await q.isVisible("#panel"))) await q.keyboard.press("t"); return q.textContent("#panel"); };
    const message = async (q, want, what) => { await q.waitForFunction((t) => document.querySelector("#panel .message")?.textContent.includes(t), want, { timeout: 5000 }).catch(async () => check(false, what + ": " + (await q.textContent("#panel")).slice(0, 500))); };
    const say = async (q, ...digits) => { for (const k of digits) { await q.keyboard.press("c"); await q.keyboard.press("Digit" + k); } };
    check((await notes(p)).length === 1 && (await notes(p))[0].texts[0] === "kept", "the annotations kept before there were draws are there");

    // Drawn: from the functions reached, by the seed; nothing moves, nothing is asked.
    const asked = seen.length, was = [await stack(p), p.url()].join(), said = await panel(p);
    check(said.includes("41 fonctions atteintes depuis main") && !(await header(p)), "what is drawn from: neither what is not reached nor the infrastructure (" + said + ")");
    await type(p, '#panel input[type="number"]', "0");
    await p.evaluate(() => document.querySelector("#panel form").requestSubmit());
    check((await draws(p)).list.length === 0, "not less than one");
    await type(p, '#panel input[type="number"]', "42");
    await p.click('#panel button:has-text("Tirer")');
    await message(p, "entre 1 et 41", "not more than there are");
    await type(p, '#panel input[type="number"]', "6");
    await p.click('#panel button:has-text("Tirer")');
    await message(p, "Tiré : 6 fonctions à lire", "drawn");
    let d = await last(p);
    const ids = await p.evaluate(() => window.table.ids()), sha = (t) => crypto.createHash("sha256").update(t).digest("hex"), pop = ids.filter((x) => /@F@(f\d+#I#|main)/.test(x));
    const want = (seed) => pop.map((id) => [sha(seed + "4d616e7900" + id), id]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 6).map((x) => x[1]).join();
    check(pop.length === 41 && d.commit === "4d616e7900" && d.drawn.map((f) => f.id).join() === want(d.seed) && /^[0-9a-f]{16}$/.test(d.seed), "the six that the seed gives, in its order (" + [pop.length, d.commit, d.seed] + d.drawn.map((f) => f.id) + ", not " + want(d.seed) + ")");
    check([await stack(p), p.url()].join() === was && (await header(p)) === "Tirage : 1 sur 6", "nothing moves; the header says it (" + (await header(p)) + ")");
    const shown = async (q) => (await q.$$eval("#panel .balance li .name", (l) => l.map((x) => x.textContent))).join();
    check((await shown(p)) === d.drawn[0].q && (await panel(p)).includes("5 autres à venir"), "those to come are not named (" + (await shown(p)) + ")");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/drawn.png" });

    // Read: N goes to the first, a verdict or « passer » lets it go on; the time is what was spent there.
    await p.keyboard.press("n");
    const front = async (q) => (await stack(q)).at(-1);
    check(!(await p.isVisible("#panel")) && (await front(p)) === d.drawn[0].q, "N: the first one (" + (await front(p)) + ")");
    check((await p.textContent("#pile .card.top .chip.drawn")) === "tirage 1 · à lire", "its band says it");
    const from = Date.now();
    for (let i = 0; i < 8; i++) { await p.mouse.move(600 + i, 500); await p.waitForTimeout(150); }
    await p.keyboard.press("n");
    await p.waitForSelector("#said:not([hidden])");
    check((await p.textContent("#said")).includes("attend un verdict") && (await front(p)) === d.drawn[0].q, "N again: it waits for a verdict");
    // Hidden, the page counts no time.
    const hide = (v) => p.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); }, v);
    await hide(true); const gone = Date.now(); await p.waitForTimeout(1500); await hide(false); const away = Date.now() - gone;
    await p.waitForTimeout(1100);
    await say(p, 1, 3, 4);
    const spent = Date.now() - from;
    d = await last(p);
    let r = d.drawn[0];
    check(r.state === "lue" && r.says === "compris" && JSON.stringify(r.marks) === '{"commentaire":1,"code":0,"conforme":1,"défaut":null}', "read, with its two remarks (" + JSON.stringify(r) + ")");
    check(r.ms > 1500 && r.ms <= spent - away + 300 && (await draws(p)).timed === null, "the time spent, the page hidden not counted (" + [r.ms, spent, away] + ")");
    check((await header(p)) === "Tirage : 2 sur 6" && (await p.textContent("#pile .card.top .chip.drawn")) === "tirage 1 · lue", "and the header goes on");
    await p.keyboard.press("n");
    check((await front(p)) === d.drawn[1].q, "N: the second");
    await p.keyboard.press("c");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/pass.png" });
    check((await p.textContent(".notebar .kinds")).includes("6 passer"), "C offers to pass it");
    await p.keyboard.press("Digit6");
    check((await last(p)).drawn[1].state === "passée" && (await header(p)) === "Tirage : 3 sur 6", "passed");
    await say(p, 6);
    check(!!(await p.evaluate(() => window.table.bar())), "once: C no longer offers it");
    await p.keyboard.press("Escape"); await p.keyboard.press("Escape");
    await p.keyboard.press("n"); await p.keyboard.press("Shift+N");
    check((await front(p)) === d.drawn[1].q && (await header(p)) === "Tirage : 2 sur 6", "Shift N: back to the one that was passed (" + (await header(p)) + ")");
    await say(p, 5);
    check((await last(p)).drawn[1].says === "pas compris", "which can still be read");

    // A card opened from it: its verdict is for that card; and the time goes on.
    await p.keyboard.press("n");
    const third = d.drawn[2];
    check((await draws(p)).timed === third.id, "the time of the third runs");
    await p.evaluate(() => window.table.goTo(window.table.findable().findIndex((x) => x.name === "main")));
    check((await draws(p)).timed === (d.drawn[2].q === "main" ? third.id : (await draws(p)).timed), "wherever one goes");
    check(seen.length === asked, "no request while one draws and reads (" + (seen.length - asked) + ")");
    // The page loaded again, and another tab, are at the same place.
    await rest(p); await p.reload(); await read(p); await draws(p);
    check((await header(p)) === "Tirage : 3 sur 6" && (await last(p)).drawn[0].ms >= 1500, "loaded again: the same place (" + (await header(p)) + ")");
    const other = await open("?repo=some/many", ctx);
    await read(other); await draws(other);
    await other.keyboard.press("n"); await say(other, 4); await draws(other);
    await p.waitForFunction(() => document.querySelector("#draw").textContent === "Tirage : 4 sur 6", null, { timeout: 5000 }).catch(async () => check(false, "read in another tab, it is here too (" + (await header(p)) + ")"));
    await other.close();

    // The panel: a time corrected, suspended, taken again, closed.
    await panel(p);
    await p.click("#panel .balance li .time");
    // Firefox lets a letter in such a field, Chromium does not: a letter there is never a command.
    await p.keyboard.type("t"); await p.keyboard.press("Control+a"); await p.keyboard.type("7"); await p.keyboard.press("Enter");
    r = (await last(p)).drawn[0];
    check(r.said && r.ms === 420000 && (await panel(p)).includes("7 min (corrigé)") && (await panel(p)).includes("7 min, dont 1 temps corrigé"), "the time can be corrected, and it is said (" + JSON.stringify(r) + (await panel(p)).slice(0, 300) + ")");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/reading.png" });
    await p.click('#panel button:has-text("Suspendre")');
    await p.keyboard.press("Escape");
    check(!(await header(p)) && (await p.evaluate(() => window.table.draws().followed)) === null, "suspended");
    await p.keyboard.press("n");
    await p.waitForSelector("#said:not([hidden])");
    check((await front(p)) !== (await last(p)).drawn[3].q || (await p.textContent("#said")).length > 0, "N goes to the annotations again");
    await rest(p); await p.reload(); await read(p); await draws(p);
    check(!(await header(p)), "still suspended when the page is loaded again");
    await panel(p);
    await p.click("#panel .balances tr[data-draw]");
    await p.click('#panel button:has-text("Reprendre")');
    check((await header(p)) === "Tirage : 4 sur 6", "taken again");
    const [file] = await Promise.all([p.waitForEvent("download"), p.click('#panel button:has-text("Exporter le bilan")')]), text = fs.readFileSync(await file.path(), "utf8");
    check(file.suggestedFilename().startsWith("tirage-some-many-") && ["# Tirage du ", ", le premier sur ce commit", "some/many 4d616e7900, depuis main", "6 fonctions sur 41, graine " + d.seed, "3 lues, 0 passée, 3 à lire", "commentaire pas clair   1 sur 6, 3 inconnues", "code non conforme       1 sur 6, 4 inconnues", "ariane-tirage/1 projet=github%3Asome%2Fmany commit=4d616e7900 de=fonctions n=6 graine=" + d.seed].every((x) => text.includes(x)), "the balance in a file (" + text + ")");
    await p.click('#panel button:has-text("Copier la ligne")');
    await p.waitForSelector('#panel button:has-text("Copiée")');
    const line = await p.evaluate(() => navigator.clipboard.readText());
    check(text.includes("\n" + line + "\n"), "and its line, copied");
    await p.click('#panel button:has-text("Clore")');
    check(!(await last(p)).closed, "closing says first how many will be passed");
    await p.click('#panel button:has-text("les 3 qui restent seront passées")');
    d = await last(p);
    check(d.closed && d.drawn.map((f) => f.state).join() === "lue,lue,lue,passée,passée,passée" && !(await header(p)) && (await panel(p)).includes("3 lues, 3 passées"), "closed: the rest is passed (" + d.drawn.map((f) => f.state) + ")");
    check((await shown(p)).split(",").length === 6, "and all are named");
    await p.keyboard.press("Escape");

    // Lines, another kind of draw; the balances of both, apart.
    await panel(p);
    await p.selectOption("#panel select", "lignes");
    await type(p, '#panel input[type="number"]', "20");
    await p.click('#panel button:has-text("Tirer")');
    await message(p, "Tiré : ", "lines drawn");
    d = await last(p);
    check(d.of === "lignes" && d.rank === 2 && d.drawn.reduce((s, f) => s + f.times, 0) === 20 && d.drawn.length < 20, "twenty lines, in fewer functions (" + d.drawn.length + ")");
    const again = d.drawn.find((f) => f.older);
    check((await panel(p)).includes("20 lignes sur ") && (await p.$$eval("#panel .balances", (l) => l.map((x) => x.querySelector("h3").textContent + x.querySelectorAll("tr[data-draw]").length))).join() === "Tirages de fonctions1,Tirages de lignes1", "the two kinds are apart");
    check(!again || again.state === "à lire", "a verdict given before does not count");
    if (process.env.SHOT) { await p.evaluate(() => { document.querySelector("#panel").scrollTop = 1e6; }); await p.screenshot({ path: process.env.SHOT + "/balances.png" }); }
    await p.keyboard.press("Escape");

    // The backup, in another browser; there, the line makes the same draw.
    await p.keyboard.press("t"); await p.keyboard.press("l");
    check((await p.textContent("#panel")).includes(" et 2 tirages depuis la sauvegarde du 1 décembre 2026"), "the list counts the draws not saved (" + (await p.textContent("#panel .note")) + ")");
    const [json] = await Promise.all([p.waitForEvent("download"), p.click('#panel button:has-text("Sauvegarder")')]), saved = path.join(os.tmpdir(), "ariane-draw-" + process.pid + ".json");
    fs.copyFileSync(await json.path(), saved);
    const mine = JSON.stringify((await draws(p)).list);
    const q = await open("?repo=some/many");
    await read(q); await draws(q);
    const requests = seen.length;
    await panel(q);
    const paste = async (s, t) => { await panel(s); if (!(await s.isVisible('#panel input[type="text"]'))) await s.click("#panel details summary"); await s.fill('#panel input[type="text"]', t); await s.click('#panel button:has-text("Rejouer")'); };
    await paste(q, "f1, f2");
    await message(q, "Ce n'est pas la ligne d'un tirage", "a line that is not one");
    await paste(q, line.replace("some%2Fmany", "some%2Fsmall"));
    await message(q, "celui d'un autre projet, some/small", "another project");
    await paste(q, line);
    await message(q, "Tiré : 6 fonctions", "done again");
    const redone = await last(q), original = JSON.parse(mine)[0];
    check(redone.replayed && !redone.other && redone.drawn.map((f) => f.id).join() === original.drawn.map((f) => f.id).join() && (await panel(q)).includes(", rejoué"), "the same functions, and it is said to be done again");
    await q.keyboard.press("Escape"); await q.keyboard.press("l");
    for (const [n, says] of [[1, "2 tirages lus, dont 2 nouveaux"], [2, "2 tirages lus, dont 0 nouveau"]]) {
      if (!(await q.isVisible("#panel"))) await q.keyboard.press("l");
      await q.setInputFiles("#panel input[type=file]", saved);
      await message(q, says, "the backup, read " + n);
    }
    fs.unlinkSync(saved);
    const both = (await draws(q)).list;
    check(both.length === 3 && both.filter((x) => mine.includes(x.uid)).every((x) => JSON.stringify(x.drawn) === JSON.stringify(JSON.parse(mine).find((y) => y.uid === x.uid).drawn)), "the same draws, with what was found");
    check(seen.length === requests, "no request while one draws, reads a balance, saves");

    // Other settings: another population, and it is said. Another version: the line says which.
    const s = await open("?repo=some/many&from=f5");
    await read(s); await draws(s);
    await paste(s, line.replace("n=6", "n=3"));
    await message(s, "la population n'est pas celle du tirage d'origine (5 fonctions ici, 41 là-bas)", "another population");
    check((await last(s)).other && (await last(s)).drawn.every((f) => /^f[5-9]$/.test(f.q)) && (await last(s)).page.includes("&from=f5"), "drawn all the same, from what is there");
    const t = await open("?repo=some/many&ref=next", ctx);
    await read(t); await draws(t);
    check(!(await header(t)) && (await draws(t)).list.every((x) => !x.here), "a draw is of one version: not followed in the next one");
    await panel(t);
    await t.click("#panel .balances tr[data-draw] >> nth=1");
    check(!(await panel(t)).includes("Reprendre") && (await t.getAttribute('#panel .balance a:has-text("ouvrir cette version")', "href")) === "?repo=some/many&ref=4d616e7900", "but shown, with the address of its version");
    await paste(t, line);
    await message(t, "celui d'une autre version, 4d616e7900", "the line of another version");
    await t.click('#panel .message a:has-text("Ouvrir cette version")');
    await read(t);
    check(t.url().startsWith(url + "?repo=some/many&ref=4d616e7900"), "and the way to it (" + t.url() + ")");

    // Forgetting the project forgets them.
    const e = await open("", ctx);
    await e.click("#recents .forget");
    await e.waitForSelector('#recents .forget:has-text("et ses 2 tirages")', { timeout: 5000 }).catch(async () => check(false, "forgetting a project says the draws that go with it (" + (await e.textContent("#recents")) + ")"));
    const [copy] = await Promise.all([e.waitForEvent("download"), e.click('#recents .forget:has-text("les sauvegarder")')]);
    check(JSON.parse(fs.readFileSync(await copy.path(), "utf8")).draws.length === 2, "saved from there");
    await e.click('#recents .forget:has-text("et ses 2 tirages")');
    await e.waitForFunction(() => !document.querySelector("#recents"), null, { timeout: 5000 });
    check((await e.evaluate(async () => (await ArianeNotes.store.load("github:some/many", "draws")).length)) === 0, "then forgotten");
  },

  async before({ check, fresh, open, read }) {
    const ctx = await fresh(), p = await open("?repo=some/small", ctx);
    await read(p);
    const run = await p.evaluate(() => window.table.ids().find((x) => /@F@run#/.test(x)));
    await p.evaluate(([k]) => localStorage.setItem("ariane.marks:github:some/small", JSON.stringify({ [k]: { q: "run", file: "src/main.cpp", line: 7, note: "Why twice?", present: true, comment: "", path: ["main", "run"], version: "12ab3412ab", at: "2026-12-20" } })), [run]);
    for (let i = 0; i < 2; i++) {
      await p.reload();
      await read(p);
      const all = await p.evaluate(async () => { await window.table.noted(); return window.table.notes(); });
      check(all.length === 1 && all[0].on === "run" && all[0].says === "commentaire" && all[0].review && all[0].texts[0] === "Why twice?", "a mark of the first pages is a remark, to read again (" + JSON.stringify(all) + ")");
    }
    const none = await fresh();
    await none.addInitScript(() => { Object.defineProperty(window, "indexedDB", { get: () => { throw new Error("no"); } }); });
    const q = await open("?repo=some/small", none);
    await q.waitForFunction(() => window.table, null, { timeout: 60000 });
    await q.keyboard.press("c"); await q.keyboard.press("Digit2");
    await q.evaluate(() => window.table.noted());
    await q.keyboard.press("l");
    check((await q.textContent("#panel")).includes("ne garde rien ici") && (await q.evaluate(() => window.table.notes().length)) === 1, "a browser that keeps nothing: one annotates all the same, and it is said");
    await q.evaluate(() => window.table.draw({ of: "fonctions", n: 3 }));
    check((await q.evaluate(async () => { await window.table.noted(); return window.table.draws().list.length; })) === 1 && (await q.textContent("#draw")) === "Tirage : 1 sur 3", "and one draws");
  },

  async private({ check, open, read, stack, seen }) {
    let p = await open("?repo=some/private");
    await p.waitForSelector("#message.failed");
    check((await p.inputValue("#repo")) === "some/private", "a private repository, without a token: said, its name ready to try again");
    await p.click("#empty summary");
    await p.fill("#token", "secret-token");
    await p.keyboard.press("Enter");
    await read(p);
    check((await stack(p)).join() === "main", "with its token: read");
    check(!p.url().includes("secret"), "the token is not in the address");
    p = await open("?repo=some/limited");
    await p.waitForSelector("#message.failed");
    check(/reprennent à \d\d:\d\d/.test(await p.textContent("#message")), "the limit of GitHub: until when (" + (await p.textContent("#message")) + ")");
    p = await open("?repo=some/cut");
    await read(p);
    check((await stack(p)).join() === "main", "files cut, or refused for a while, are asked for again");
  },

  async ready({ check, fresh, read, rest, stack, seen }) {
    // A repository of git, with a licence, and the tool.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-ready-")), repo = path.join(dir, "from/some/ready"), out = path.join(dir, "modeles");
    const files = { ...SMALL, LICENSE: "Do what you want.\n" };
    for (const [p, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, p)), { recursive: true }); fs.writeFileSync(path.join(repo, p), t); }
    const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=x", "-c", "user.email=x@x", ...a], { encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: "2026-12-16T10:00:00Z", GIT_COMMITTER_DATE: "2026-12-16T10:00:00Z" } }).trim();
    git("init", "-q", "-b", "trunk"); git("add", "."); git("commit", "-q", "--no-gpg-sign", "-m", "x");
    const sha = git("rev-parse", "HEAD"), projects = path.join(dir, "projets.json");
    fs.writeFileSync(projects, JSON.stringify([{ repo: "some/ready", ref: "trunk", name: "Un exemple", settings: { definitions: ["WITH_LOG"] } }, { repo: "some/small", ref: "trunk", name: "Un autre" }]));
    await new Promise((ok) => execFile("node", [path.join(__dirname, "../reader/ready.mjs"), "--projects", projects, "--only", "some/ready", "--from", "file://" + dir + "/from/", "--out", out, "--work", path.join(dir, "work")], { timeout: 60000 }, (e, so, se) => { check(!e, "the tool makes the model\n" + se); ok(); }));
    REPOS["some/ready"] = repository(files, sha, ["trunk"]);
    fs.writeFileSync(path.join(dir, "version.json"), JSON.stringify({ commit: "abcdef0123456789", date: "2026-12-23T20:00:00Z" }));
    const [server, url] = await serve({ "/modeles/": out, "/projets.json": projects, "/version.json": path.join(dir, "version.json") }), short = sha.slice(0, 10);
    const go = async (where, ctx) => { const p = await (ctx || await fresh()).newPage(); await p.goto(url + where); return p; };
    // The empty page offers it at the version that is ready, and the last one.
    let p = await go("");
    await p.waitForSelector("#ready li");
    const rows = await p.evaluate(() => [...document.querySelectorAll("#ready li")].map((x) => x.textContent + " " + [...x.querySelectorAll("a")].map((a) => a.getAttribute("href")).join(" ")));
    check(rows[0] === `Un exempleversion du 16 décembre 2026, déjà luedernière version ?repo=some/ready&ref=${short} ?repo=some/ready&ref=trunk` && rows[1] === "Un autresome/small ?repo=some/small&ref=trunk", "the examples, those that are ready first at hand (" + rows.join(" / ") + ")");
    const licence = () => p.evaluate(() => [...document.querySelectorAll("#licence")].filter((x) => x.getClientRects().length).map((x) => [...x.querySelectorAll("a")].map((a) => a.href).join(" ")).join(" / "));
    const free = "https://www.gnu.org/licenses/agpl-3.0.html https://github.com/orlarey/ariane";
    check((await licence()) === free, "the empty page says the licence, with a link to the source");
    await p.click("#ready li:first-child a:first-child");
    await read(p);
    check((await stack(p)).join() === "main" && seen.length === 0, "it opens, and nothing is asked to GitHub (" + seen.map((x) => x.path) + ")");
    check((await p.evaluate(() => window.table.ids().filter((x) => /log_it/.test(x)).length)) === 1, "with its settings");
    await p.keyboard.press("?");
    check((await p.textContent("#version")) === "Ariane, version abcdef0123 du 23 décembre 2026.", "the help says the version of the application");
    check((await licence()) === free, "and the licence, once");
    await p.keyboard.press("?");
    // The same model as the one the page makes.
    const other = await fresh(), q = await other.newPage(), [plain, at] = await serve({ "/projets.json": projects });
    await q.goto(at + "?repo=some/ready&ref=trunk");
    await read(q);
    await rest(q);
    const index = JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8")), { report, ...m } = JSON.parse(require("zlib").gunzipSync(fs.readFileSync(path.join(out, index[0].file)))), page = await model(q);
    check(JSON.stringify(m) === JSON.stringify(page), "the model of the tool is the one of the page");
    check(report.units === 3 && report.macros.some((x) => x.name === "WITH_LOG"), "it says how it was read");
    check(fs.readFileSync(path.join(out, index[0].licence), "utf8") === files.LICENSE, "the licence of the project is beside it");
    // Its settings are those of a reading: an option taken away, the project is read, here.
    await p.click("#settings");
    check((await p.evaluate(async () => (await fetch(document.querySelector("#dialog .note a").href)).text())) === files.LICENSE, "the settings lead to the licence of the project");
    await p.uncheck("#dialog input[value=WITH_LOG]");
    await p.click("#dialog button.main");
    await p.waitForFunction(() => window.table && !document.querySelector("#settings").hidden && !window.table.ids().some((x) => /log_it/.test(x)), null, { timeout: 60000 }).catch(() => check(false, "read again with other settings"));
    check(seen.length > 0, "other settings: read from GitHub");
    // A model that is not there, then one that is not a model: the project is read.
    for (const what of ["is not there", "is not a model"]) {
      if (what === "is not there") fs.rmSync(path.join(out, index[0].file)); else fs.writeFileSync(path.join(out, index[0].file), "{}");
      p = await go("?repo=some/ready&ref=" + short);
      await read(p);
      check((await stack(p)).join() === "main", "a model that " + what + ": the project is read");
    }
    // Read here and kept: taken again as it is, until the rules that make a model change.
    const ctx = await fresh(), models = (x) => x.evaluate(async () => { const s = await import("./store.js"); let n = 0; await s.each("models", () => { n++; }); return n; });
    const counts = [];
    for (const [rules, n] of [["one", 1], ["one", 1], ["two", 2]]) {
      fs.writeFileSync(path.join(dir, "version.json"), JSON.stringify({ commit: "abcdef0123456789", date: "2026-12-23T20:00:00Z", rules }));
      p = await go("?repo=some/ready&ref=" + short, ctx);
      await read(p);
      for (let i = 0; i < 100 && (await models(p)) < n; i++) await p.waitForTimeout(100);
      counts.push(await models(p));
    }
    check(counts.join() === "1,1,2", "a model kept is made again when the rules change (" + counts + ")");
    server.close();
    plain.close();
    fs.rmSync(dir, { recursive: true, force: true });
  },
};

(async () => {
  const [server, url] = await serve(), browser = await launch();
  const args = process.argv.slice(2);
  if (args[0] === "reading") {
    const [, dir, repo, ref, more = ""] = args, sha = blob(Buffer.from(repo + ref));
    REPOS[repo] = { sha, refs: [ref], files: new Map(inFolder(dir).map((p) => { const b = fs.readFileSync(path.join(dir, p)); return [p, { b, sha: blob(b) }]; })) };
    await part("reading", browser, url, async ({ check, open, read, stack }) => {
      const t0 = Date.now(), since = () => (Date.now() - t0) / 1000;
      const p = await open("?repo=" + repo + "&ref=" + ref + more);
      await p.waitForFunction(() => window.table, null, { timeout: 60000 });
      const first = since();
      await read(p, 600000);
      const last = since(), m = await p.evaluate(() => window.table.model());
      await p.waitForTimeout(500);
      const t1 = Date.now();
      await p.reload();
      await p.waitForFunction(() => window.table, null, { timeout: 60000 });
      const again = (Date.now() - t1) / 1000;
      check(first < 15, "the first card in less than 15 s (" + first + ")");
      check(again < 3, "read already: shown in less than 3 s (" + again + ")");
      console.log(`${repo}: first card ${first.toFixed(1)} s, all ${last.toFixed(1)} s, opened again ${again.toFixed(1)} s; ${m.functions} functions, ${m.classes} classes, in ${m.language}; ${await stack(p)}`);
    });
  } else {
    const names = args.length ? args : Object.keys(PARTS), jobs = names.slice();
    // Two at a time: each reads with workers of its own.
    await Promise.all([0, 1].map(async () => { while (jobs.length) { const n = jobs.shift(); await part(n, browser, url, PARTS[n]); } }));
  }
  await browser.close();
  server.close();
  console.log(failures ? failures + " failures" : "ok");
  process.exit(failures ? 1 : 0);
})();

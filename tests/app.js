// Judge of the application (web/), in Chromium, against the specification L-APPLICATION-WEB.md.
//
//   node tests/app.js [PART...]                all the parts, or those named
//   node tests/app.js reading FOLDER repo ref  the reading of a real project, timed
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
//   disk       the same files from GitHub and from the disk: the same model; a model in a file
//   marks      a card marked, with a note, the list and its export
//   private    a repository that wants a token, the limit of GitHub, a file cut
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { chromium } = require("playwright");

const WEB = path.join(__dirname, "..", "web");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const serve = () => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let p = path.join(WEB, decodeURIComponent(q.url.split("?")[0]));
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
const LIBRARY = { "lib/a.cpp": "int one() { return 1; }\nint two() { return one() + one(); }\n", "lib/b.cpp": "int one();\nint three() { return one() + 2; }\n" };
const TWO = { ...LIBRARY, "apps/x.cpp": "int one();\nint main() { return one(); }\n", "apps/y.cpp": "int two();\nint main() { return two(); }\n" };
const EVIL = "<img src=x onerror=window.hacked=1></script><script>window.hacked=1</script>";
const HOSTILE = {
  ["src/" + EVIL.replace(/\//g, "") + ".cpp"]: `// ${EVIL}\nint evil() { return 0; }\n`,
  "src/main.cpp": `// ${EVIL} is a comment, with enough words\nint evil();\nstruct T { int f; /* ${EVIL} */ };\nconst char* text = "${EVIL}";\n#define M "${EVIL}"\nint main() {\n  T t; t.f = 1;  // ${EVIL}\n  const char* s = "${EVIL}"; (void)s; (void)text; (void)M;\n  return evil() + t.f;\n}\n`,
  "ariane.json": JSON.stringify({ definitions: [EVIL.replace(/\s/g, "")], infrastructure: [EVIL] }),
};
const SHA = (c) => c.repeat(40).slice(0, 40);
const REPOS = {
  "some/small": repository(SMALL, SHA("12ab34"), ["trunk", "v1.0", "a/branch"]),
  "some/later": repository({ ...SMALL, "src/tools.cpp": SMALL["src/tools.cpp"].replace("x + x", "2 * x") }, SHA("c0de45"), ["trunk"]),
  "some/library": repository(LIBRARY, SHA("5ab1e6"), ["trunk"]),
  "some/two": repository(TWO, SHA("77aa88"), ["trunk"]),
  "some/set": repository({ ...TWO, "ariane.json": JSON.stringify({ sources: ["lib/", "apps/"], departs: ["apps/y.cpp#main"], ecarter: ["lib/b.cpp"] }) }, SHA("99bb00"), ["trunk"]),
  "some/broken": repository({ ...SMALL, "ariane.json": JSON.stringify({ sources: "src" }) }, SHA("bad0ba"), ["trunk"]),
  "some/hostile": repository(HOSTILE, SHA("6e6f70"), ["trunk"]),
  "some/scripts": repository({ "a.py": "print(1)", "b.ts": "let x = 1;" }, SHA("abcd12"), ["trunk"]),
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
    const api = u.host === "api.github.com", [owner, name, ...rest] = parts.slice(api ? 2 : 1), p = REPOS[owner + "/" + name];
    if (!p || (p.token && auth !== "Bearer " + p.token)) return json(r, {}, 404);
    if (p.limited) return json(r, {}, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) });
    if (api && rest[0] === "commits") {
      const ref = rest.slice(1).join("/");
      return ref === "HEAD" || p.refs.includes(ref) || (ref.length > 6 && p.sha.startsWith(ref)) ? json(r, { sha: p.sha, commit: { committer: { date: "2026-12-16T10:00:00Z" } } }) : json(r, {}, 422);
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
    ctx.on("page", (p) => { p.on("pageerror", (e) => errors.push(e.message)); });
    return ctx;
  };
  const open = async (where = "", ctx = null) => { const p = await (ctx || await fresh()).newPage(); await p.goto(url + where); return p; };
  const read = (p, timeout = 60000) => p.waitForFunction(() => window.table && !document.querySelector("#settings").hidden, null, { timeout });
  const rest = (p) => p.waitForTimeout(400);                      // the address is written a little after the last move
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
// What the browser keeps, erased, as Safari does after a while.
const erase = (p) => p.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) await new Promise((ok) => { const r = indexedDB.deleteDatabase(d.name); r.onsuccess = r.onerror = r.onblocked = ok; }); });
const model = (p) => p.evaluate(async () => { const s = await import("./store.js"); let m = null; await s.each("models", (k, r) => { m = r; }); return m && s.unpack(m.gz); });
const random = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const PARTS = {
  async scenario({ check, fresh, open, read, rest, stack, seen, url }) {
    const ctx = await fresh();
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
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.click("#share");
    check((await p.evaluate(() => navigator.clipboard.readText())) === p.url(), "Partager copies the address");
    // The button Back of the browser leaves the project.
    p = await open("", ctx);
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
    check(new Set(links.map((l) => l[0])).size > 3, "several piles");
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

  async progress({ check, open, read, rest, stack }) {
    // Enough units for the reading to last.
    const files = { ...SMALL };
    for (let i = 0; i < 24; i++) files["src/more" + i + ".cpp"] = `#include <map>\n#include <string>\n#include <regex>\nint more${i}(int x) { std::map<std::string, int> m; m["a"] = x; return m["a"]; }\n`;
    files["src/main.cpp"] = files["src/main.cpp"].replace("return run(q);", "return run(q) + more23(1);").replace("// The program", "int more23(int);\n// The program");
    REPOS["some/long"] = repository(files, SHA("3333cc"), ["trunk"]);
    const p = await open("?repo=some/long");
    await p.waitForFunction(() => window.table, null, { timeout: 30000 });
    const early = await p.evaluate(() => [document.querySelector("#settings").hidden, document.querySelector("#reading").textContent]);
    check(early[0] && /sur 27/.test(early[1]), "the first card is there before the end, and the header says how far the reading is (" + early + ")");
    await p.keyboard.press("Enter");
    const went = await stack(p);
    await read(p);
    await rest(p);
    check((await stack(p)).join() === went.join() && went.length === 2, "the walk begun during the reading goes on (" + went + ")");
    check(await p.evaluate(() => window.table.time().now) === 1, "with its time line");
    // The names of a link are read first.
    const q = await open("?repo=some/long&at=main&at=more23");
    await q.waitForFunction(() => window.table && window.table.stack().length === 2, null, { timeout: 30000 });
    const done = await q.evaluate(() => document.querySelector("#reading").textContent);
    await read(q);
    await rest(q);
    check((await stack(q)).join() === "main,more23", "the pile of a link, after the reading (" + (await stack(q)) + ")");
    check(done !== "", "shown before the end of it (" + done + ")");
  },

  async settings({ check, fresh, open, read, rest, stack, url }) {
    // An option ticked: only what it touches is read again, and the address says it.
    const ctx = await fresh();
    let p = await open("?repo=some/small", ctx);
    await read(p);
    const without = await p.evaluate(() => window.table.model().functions);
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
      await p.waitForTimeout(500);
      const size = await p.evaluate(() => [parseFloat(getComputedStyle(document.querySelector("#pile .card.top pre")).fontSize), document.querySelector("header").offsetHeight]);
      check(Math.abs(size[0] - 12 * want) < 0.1 && size[1] < 60, "the lines are " + 12 * want + " px, the header does not change (" + size + ")");
      // A link clicked, by its place on the screen.
      for (const name of ["helper", "twice"]) {
        const at = await p.evaluate((name) => { const r = [...document.querySelectorAll("#pile .card.top pre a")].find((a) => a.textContent === name).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
        await p.mouse.click(at[0], at[1]);
        const got = await p.evaluate(() => window.table.stack().join());
        check(got === "main,run," + name, "at " + 100 * want + " %, a link opens where it is clicked (" + got + ")");
        await p.keyboard.press("Escape");
        await p.waitForTimeout(450);
      }
      // A card dragged by its band, out of its pile: it stays under the pointer.
      const band = await p.evaluate(() => { const r = document.querySelector("#pile .card.top .title").getBoundingClientRect(); return [r.left, r.top]; });
      await p.mouse.move(band[0] + 40, band[1] + 8);
      await p.mouse.down();
      await p.mouse.move(band[0] + 80, band[1] + 60, { steps: 4 });
      await p.mouse.move(band[0] + 160, band[1] + 128, { steps: 4 });
      const to = await p.evaluate(() => { const r = document.querySelector("#pile .card.top .title").getBoundingClientRect(); return [r.left, r.top]; });
      await p.mouse.up();
      check(Math.abs(to[0] - band[0] - 120) < 2 && Math.abs(to[1] - band[1] - 120) < 2, "at " + 100 * want + " %, a card follows the pointer (" + [to[0] - band[0], to[1] - band[1]].map(Math.round) + " for 120,120)");
      await p.keyboard.press("r");
      await p.waitForTimeout(400);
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
    // Everything opened: the cards, the search, the marks, the settings.
    const names = await p.evaluate(() => window.table.findable().length);
    for (let i = 0; i < names; i++) await p.evaluate((i) => window.table.goTo(i), i);
    await p.keyboard.press("b");
    await p.keyboard.press("/");
    await p.keyboard.type("evil");
    await p.keyboard.press("Escape");
    await p.keyboard.press("c");
    await p.keyboard.type(EVIL);
    await p.keyboard.press("Enter");
    await p.keyboard.press("l");
    check((await p.textContent("#panel")).includes(EVIL), "the note is shown as written");
    await p.keyboard.press("Escape");
    await p.click("#settings");
    check((await p.inputValue("#dialog input[type=text]")).includes("<img"), "the settings are shown as written");
    await p.keyboard.press("Escape");
    await rest(p);
    check((await p.evaluate(() => [...document.querySelectorAll("#pile .ln")].some((l) => l.textContent.includes("<img src=x")))), "the text is shown as written");
    check((await count()) === before && before === "0,3" && !(await p.evaluate(() => window.hacked)), "no element made of it, nothing run (" + (await count()) + ")");
    for (const q of ["?repo=" + encodeURIComponent(EVIL), "?repo=some/small&ref=" + encodeURIComponent(EVIL), "?repo=some/small&at=" + encodeURIComponent(EVIL)]) {
      const r = await open(q, p.context());
      await r.waitForFunction(() => window.table && !document.querySelector("#settings").hidden || document.querySelector("#message.failed"), null, { timeout: 30000 });
      check(await r.evaluate(() => !window.hacked && !document.querySelector("img")), "a link that holds HTML runs nothing");
    }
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
      await q.setInputFiles("#folder", here);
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

  async marks({ check, fresh, open, read, rest }) {
    const ctx = await fresh({ acceptDownloads: true }), p = await open("?repo=some/small&at=main&at=run", ctx);
    await read(p);
    await p.keyboard.press("c");
    await p.keyboard.type("Why twice? r b f");
    await p.keyboard.press("Enter");
    check((await p.textContent("#pile .card.top .title")).includes("à commenter"), "C, a note, Enter: the card says it is marked");
    check(await p.evaluate(() => window.table.stack().join()) === "main,run", "the letters of the note are not commands");
    await p.reload();
    await p.waitForFunction(() => window.table);
    await p.keyboard.press("l");
    const [file] = await Promise.all([p.waitForEvent("download"), p.click("#panel .buttons button:first-child")]);
    const text = fs.readFileSync(await file.path(), "utf8");
    for (const x of ["run — demandé", "- emplacement : src/main.cpp:7, à " + REPOS["some/small"].sha.slice(0, 10), "- chemin : main › run", "  > Draws one shape and says how large it is.", "- note : Why twice? r b f"]) check(text.includes(x), "the list exported holds « " + x + " »\n" + text);
    await p.click("#panel li");
    await p.waitForTimeout(300);
    check(await p.evaluate(() => window.table.stack().join()) === "main,run", "a mark of the list leads to its card");
    // Forgetting the project would forget its marks: asked twice.
    await rest(p);
    const e = await open("", ctx);
    await e.click("#recents .forget");
    check((await e.textContent("#recents .forget")).includes("1 marque"), "forgetting a project says the marks that go with it");
    check(await e.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("ariane.marks:"))), "and does nothing yet");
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
};

(async () => {
  const [server, url] = await serve(), browser = await chromium.launch();
  const args = process.argv.slice(2);
  if (args[0] === "reading") {
    const [, dir, repo, ref] = args, sha = blob(Buffer.from(repo + ref));
    REPOS[repo] = { sha, refs: [ref], files: new Map(inFolder(dir).map((p) => { const b = fs.readFileSync(path.join(dir, p)); return [p, { b, sha: blob(b) }]; })) };
    await part("reading", browser, url, async ({ check, open, read, stack }) => {
      const t0 = Date.now(), since = () => (Date.now() - t0) / 1000;
      const p = await open("?repo=" + repo + "&ref=" + ref);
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
      console.log(`${repo}: first card ${first.toFixed(1)} s, all ${last.toFixed(1)} s, opened again ${again.toFixed(1)} s; ${m.functions} functions, ${m.classes} classes; ${await stack(p)}`);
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

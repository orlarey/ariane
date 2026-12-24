// WebKit, the engine of Safari, for the judges: WebKitGTK as Ubuntu gives it (packages webkit2gtk-driver, xvfb),
// driven through WebDriver, behind the part of the interface of Playwright that the judges use.
//
// It is not Safari: what Apple adds (its settings, its way to keep or to erase what a site stored) is not judged.
//
// Every page goes through a proxy of this file. It adds the scripts of the judge at the top of each page (they are
// run before the content policy is read, and leave no trace in the document), and answers in the place of the sites
// that a context plays (route), over HTTPS, with a certificate made for the run.
const cp = require("child_process"), fs = require("fs"), http = require("http"), net = require("net"), os = require("os"), path = require("path"), tls = require("tls");

const DRIVER = process.env.WEBKIT_DRIVER || "WebKitWebDriver", MINI = process.env.WEBKIT || "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser";
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const FILES = "https://files.test";                   // a page of the disk, seen through the proxy: a secure origin, as the disk is

// ---- in the page -------------------------------------------------------------------------------------------
// What the judge adds to each page: its errors, the files that it gives to save, the text that it copies, and
// the selectors of Playwright (:has-text).
const HELP = () => {
  const J = window.__judge = { errors: [], saved: [], copied: "", kept: [] };
  addEventListener("error", (e) => { if (e.message) J.errors.push(e.message); });
  addEventListener("unhandledrejection", (e) => J.errors.push(String((e.reason && e.reason.message) || e.reason)));
  const blobs = new Map(), made = URL.createObjectURL;
  URL.createObjectURL = (b) => { const u = made.call(URL, b); blobs.set(u, b); return u; };
  const save = (a) => { const b = a && a.download && blobs.get(a.href); if (b) b.text().then((text) => J.saved.push({ name: a.download, text })); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!this.isConnected) save(this); return click.call(this); };
  addEventListener("click", (e) => save(e.target.closest && e.target.closest("a[download]")), true);
  if (navigator.clipboard) {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (t) => write(t).then(() => { J.copied = t; });
    navigator.clipboard.readText = async () => J.copied;
  }
  const within = (root, s) => {
    const cut = /^(.*?):has-text\("((?:[^"\\]|\\.)*)"\)(.*)$/.exec(s);
    if (!cut) return [...root.querySelectorAll(s)];
    const plain = (t) => t.replace(/\s+/g, " ").trim().toLowerCase(), want = plain(cut[2]);
    const some = [...root.querySelectorAll(cut[1])].filter((e) => plain(e.textContent).includes(want));
    return cut[3].trim() ? some.flatMap((e) => within(e, cut[3].trim())) : some;
  };
  J.all = (s) => { const [t, n] = s.split(" >> nth="), l = within(document, t); return n === undefined ? l : l.slice(n, Number(n) + 1); };
  J.shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true }); };
  // Where to press on an element, once it is shown, still, and under nothing else; or null.
  J.place = (s) => {
    const e = J.all(s)[0];
    if (!e || !J.shown(e) || e.disabled) return null;
    e.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = e.getClientRects()[0], x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
    return top && (e.contains(top) || top.contains(e) || (top.closest("label") || {}).control === e) ? [x, y] : null;
  };
};

// ---- the proxy ------------------------------------------------------------------------------------------------
let certificate = null;
function made() {
  if (certificate) return certificate;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-webkit-")), at = (n) => path.join(dir, n);
  cp.execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=judge", "-keyout", at("key"), "-out", at("cert")], { stdio: "ignore" });
  certificate = { key: fs.readFileSync(at("key")), cert: fs.readFileSync(at("cert")) };
  fs.rmSync(dir, { recursive: true });
  return certificate;
}
async function proxy(ctx) {
  const scripts = () => "<script>document.currentScript.remove();" + [[HELP], ...ctx.scripts].map(([f, arg]) => "(" + f + ")(" + (arg === undefined ? "" : JSON.stringify(arg)) + ");").join("\n").replace(/<\/script/g, "<\\/script") + "</script>";
  const page = (type, body) => (/^text\/html/.test(type || "") ? Buffer.from(body.toString().replace(/<head>|<!doctype html>/i, (t) => t + scripts())) : body);
  const send = (r, status, headers, body) => { const h = { ...headers }; delete h["content-length"]; delete h["transfer-encoding"]; r.writeHead(status, h); r.end(page(h["content-type"], body)); };
  const answer = async (q, r, url) => {
    if (url.startsWith(FILES + "/")) {
      const file = decodeURIComponent(new URL(url).pathname);
      return fs.existsSync(file) ? send(r, 200, { "content-type": "text/html; charset=utf-8" }, fs.readFileSync(file)) : send(r, 404, {}, Buffer.from(""));
    }
    const rule = ctx.routes.find((x) => x.when(new URL(url)));
    if (rule) {
      return rule.then({
        request: () => ({ url: () => url, method: () => q.method, headers: () => q.headers }),
        abort: () => r.destroy(),
        fulfill: ({ status = 200, headers = {}, contentType, body = "" }) => send(r, status, { ...headers, ...(contentType ? { "content-type": contentType } : {}) }, Buffer.from(body)),
      });
    }
    const to = http.request(url, { method: q.method, headers: q.headers }, (a) => { const parts = []; a.on("data", (b) => parts.push(b)); a.on("end", () => send(r, a.statusCode, a.headers, Buffer.concat(parts))); });
    to.on("error", () => r.destroy());
    q.pipe(to);
  };
  const inside = http.createServer((q, r) => answer(q, r, "https://" + q.headers.host + q.url));       // what comes out of the tunnels
  const s = http.createServer((q, r) => answer(q, r, q.url));
  const open = new Set();
  s.on("connection", (c) => { open.add(c); c.on("close", () => open.delete(c)); c.on("error", () => {}); });
  s.on("connect", (q, socket) => {
    socket.write("HTTP/1.1 200 OK\r\n\r\n");
    const t = new tls.TLSSocket(socket, { isServer: true, ...made() });
    t.on("error", () => {});
    inside.emit("connection", t);
  });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  return { port: s.address().port, close: () => { for (const c of open) c.destroy(); s.close(); } };
}

// ---- a page ------------------------------------------------------------------------------------------------------
const KEYS = { Enter: "\uE007", Escape: "\uE00C", Tab: "\uE004", Backspace: "\uE003", Delete: "\uE017", Space: " ", ArrowLeft: "\uE012", ArrowUp: "\uE013", ArrowRight: "\uE014", ArrowDown: "\uE015",
  Home: "\uE011", End: "\uE010", PageUp: "\uE00E", PageDown: "\uE00F", Shift: "\uE008", Control: "\uE009", Alt: "\uE00A", Meta: "\uE03D", ControlOrMeta: "\uE009" };
const keyOf = (k) => KEYS[k] || (/^Digit\d$/.test(k) ? k[5] : /^Key[A-Z]$/.test(k) ? k[3].toLowerCase() : k);

class Page {
  constructor(ctx, handle) {
    Object.assign(this, { ctx, handle, listeners: [] });
    this.keyboard = {
      press: async (combo) => {
        const parts = combo.split(/\+(?=.)/), key = keyOf(parts.pop()), held = parts.map(keyOf);
        await this.keys([...held.map((k) => ["keyDown", k]), ["keyDown", key], ["keyUp", key], ...held.reverse().map((k) => ["keyUp", k])]);
      },
      down: (k) => this.keys([["keyDown", keyOf(k)]]),
      up: (k) => this.keys([["keyUp", keyOf(k)]]),
      type: (text) => this.keys([...text].flatMap((c) => [["keyDown", c === "\n" ? KEYS.Enter : c], ["keyUp", c === "\n" ? KEYS.Enter : c]])),
    };
    this.at = [0, 0];
    this.mouse = {
      move: async (x, y, { steps = 1 } = {}) => {
        const [a, b] = this.at;
        this.at = [x, y];
        await this.pointer(Array.from({ length: steps }, (_, i) => ({ type: "pointerMove", duration: 0, x: Math.round(a + (x - a) * (i + 1) / steps), y: Math.round(b + (y - b) * (i + 1) / steps) })));
      },
      down: () => this.pointer([{ type: "pointerDown", button: 0 }]),
      up: () => this.pointer([{ type: "pointerUp", button: 0 }]),
      click: async (x, y) => { this.at = [x, y]; await this.pointer([{ type: "pointerMove", duration: 0, x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }]); },
    };
  }
  ask(method, where, body) { return this.ctx.ask(method, where, body, this); }
  keys(list) { return this.ask("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: list.map(([type, value]) => ({ type, value })) }] }); }
  pointer(actions) { return this.ask("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions }] }); }
  context() { return this.ctx; }
  addInitScript(f, arg) { return this.ctx.addInitScript(f, arg); }
  on(what, f) { if (what === "pageerror") this.listeners.push(f); }
  // f: a function, or the text of an expression, whose value is called if it is a function. The values that JSON
  // has not (undefined, a NaN) come back as null.
  async evaluate(f, arg) {
    const text = `const done = arguments[arguments.length - 1], J = window.__judge; const seen = () => (J ? J.errors.splice(0) : []);
      const given = ${arg && arg.__kept !== undefined ? "J.kept[" + arg.__kept + "]" : "JSON.parse(arguments[0])"};
      Promise.resolve().then(() => { const f = (${f}); return typeof f === "function" ? f(given) : f; }).then((v) => done(JSON.stringify({ v, e: seen() })), (e) => done(JSON.stringify({ x: String((e && e.stack && e.message ? e.message + " " + e.stack : e)), e: seen() })));`;
    const r = JSON.parse(await this.ask("POST", "/execute/async", { script: text, args: [JSON.stringify(arg === undefined ? null : arg)] }));
    for (const message of r.e) for (const f of this.listeners) f({ message });
    if (r.x !== undefined) throw new Error("page.evaluate: " + r.x);
    return r.v;
  }
  async evaluateHandle(f, arg) {
    const n = await this.evaluate(`(a) => Promise.resolve((${f})(a)).then((v) => window.__judge.kept.push(v) - 1)`, arg);
    return { __kept: n };
  }
  dispatchEvent(s, type, { dataTransfer } = {}) {
    return this.evaluate(`([s, type, n]) => { const e = new Event(type, { bubbles: true, cancelable: true }); if (n !== null) Object.defineProperty(e, "dataTransfer", { value: window.__judge.kept[n] }); window.__judge.all(s)[0].dispatchEvent(e); }`, [s, type, dataTransfer ? dataTransfer.__kept : null]);
  }
  async until(f, arg, timeout, what) {
    const end = Date.now() + timeout;
    for (;;) {
      const v = await this.evaluate(f, arg).catch((e) => { if (Date.now() > end) throw e; return null; });
      if (v) return v;
      if (Date.now() > end) throw new Error(what + ": Timeout " + timeout + "ms exceeded.");
      await wait(30);
    }
  }
  async waitForFunction(f, arg, { timeout = 30000 } = {}) { const v = await this.until(f, arg, timeout, "page.waitForFunction"); return { jsonValue: async () => v }; }
  async waitForTimeout(ms) { await wait(ms); await this.flush(); }
  // A text in the clipboard of the system, as the user puts it there: chosen in a field, and Ctrl C.
  async copy(text) {
    await this.evaluate((t) => { const a = document.createElement("textarea"); a.id = "judge-copy"; a.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.append(a); a.value = t; a.focus(); a.select(); }, text);
    await this.keyboard.press("Control+c");
    await this.evaluate(() => document.querySelector("#judge-copy").remove());
  }
  async waitForSelector(s, { state = "visible", timeout = 30000 } = {}) {
    await this.until(`([s, state]) => { const e = window.__judge.all(s)[0]; return state === "attached" ? !!e : state === "hidden" ? !e || !window.__judge.shown(e) : !!e && window.__judge.shown(e); }`, [s, state], timeout, "page.waitForSelector " + s);
    return { contentFrame: async () => this.frame(s) };
  }
  // The page in a frame of this one, of the same origin.
  frame(s) {
    const inside = (f) => `(a) => document.querySelector(${JSON.stringify(s)}).contentWindow.eval(${JSON.stringify("(" + f + ")")})(a)`;
    return { evaluate: (f, arg) => this.evaluate(inside(f), arg), waitForFunction: (f, arg, o) => this.waitForFunction(inside(f), arg, o) };
  }
  async waitForEvent(what, { timeout = 30000 } = {}) {
    if (what !== "download") throw new Error("waitForEvent " + what);
    const file = await this.until(() => window.__judge.saved.shift(), null, timeout, "page.waitForEvent download");
    const at = path.join(this.ctx.folder, Date.now() + "-" + Math.random().toString(16).slice(2));
    fs.writeFileSync(at, file.text);
    return { path: async () => at, suggestedFilename: () => file.name };
  }
  async on1(s, f, arg) { await this.waitForSelector(s, { state: "attached" }); return this.evaluate(`([s, a]) => (${f})(window.__judge.all(s)[0], a)`, [s, arg]); }
  async click(s, { timeout = 30000 } = {}) {
    const [x, y] = await this.until((s) => window.__judge.place(s), s, timeout, "page.click " + s);
    await this.mouse.click(x, y);
  }
  async uncheck(s) { if (await this.on1(s, "(e) => e.checked")) await this.click(s); }
  async check(s) { if (!(await this.on1(s, "(e) => e.checked"))) await this.click(s); }
  fill(s, text) { return this.on1(s, `(e, t) => { e.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, t); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }`, text); }
  selectOption(s, v) { return this.fill(s, v); }
  focus(s) { return this.on1(s, "(e) => e.focus()"); }
  textContent(s) { return this.on1(s, "(e) => e.textContent"); }
  inputValue(s) { return this.on1(s, "(e) => e.value"); }
  getAttribute(s, name) { return this.on1(s, "(e, n) => e.getAttribute(n)", name); }
  isVisible(s) { return this.evaluate((s) => { const e = window.__judge.all(s)[0]; return !!e && window.__judge.shown(e); }, s); }
  async isHidden(s) { return !(await this.isVisible(s)); }
  async $(s) { return (await this.evaluate((s) => window.__judge.all(s).length, s)) ? this.locator(s) : null; }
  $$eval(s, f, arg) { return this.evaluate(`([s, a]) => (${f})(window.__judge.all(s), a)`, [s, arg]); }
  $eval(s, f, arg) { return this.evaluate(`([s, a]) => (${f})(window.__judge.all(s)[0], a)`, [s, arg]); }
  locator(s, i = 0) {
    return {
      count: () => this.evaluate((s) => window.__judge.all(s).length, s),
      nth: (n) => this.locator(s, n),
      click: () => this.click(s + " >> nth=" + i),
      boundingBox: () => this.evaluate(([s, i]) => { const e = window.__judge.all(s)[i], r = e && e.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; }, [s, i]),
      scrollIntoViewIfNeeded: () => this.evaluate(([s, i]) => window.__judge.all(s)[i].scrollIntoView({ block: "nearest" }), [s, i]),
    };
  }
  async setInputFiles(s, given) {
    let file = given;
    if (typeof given !== "string") { const d = fs.mkdtempSync(path.join(this.ctx.folder, "f")); file = path.join(d, given.name); fs.writeFileSync(file, given.buffer); }
    const n = await this.on1(s, `(e) => { e.setAttribute("data-judge", "file"); }`);
    const e = await this.ask("POST", "/element", { using: "css selector", value: '[data-judge="file"]' });
    await this.on1(s, `(e) => { e.removeAttribute("data-judge"); }`);
    await this.ask("POST", "/element/" + Object.values(e)[0] + "/value", { text: file });
    return n;
  }
  async goto(url) { await this.ask("POST", "/url", { url: url.replace(/^file:\/\//, FILES) }); }
  async reload() { await this.flush(); await this.ask("POST", "/refresh", {}); }
  async goBack() { await this.flush(); await this.ask("POST", "/back", {}); }
  async flush() { await this.evaluate("0").catch(() => {}); }                              // the errors seen so far
  async title() { return this.ask("GET", "/title"); }
  async screenshot({ path: to } = {}) { const b = Buffer.from(await this.ask("GET", "/screenshot"), "base64"); if (to) fs.writeFileSync(to, b); return b; }
  viewportSize() { return this.size; }
  // The window as large as needed for the page to have this size.
  async setViewportSize(size) {
    this.size = size;
    for (let i = 0; i < 4; i++) {
      const [w, h] = await this.evaluate("[innerWidth, innerHeight]");
      if (w === size.width && h === size.height) return;
      const r = await this.ask("GET", "/window/rect");
      await this.ask("POST", "/window/rect", { width: r.width + size.width - w, height: r.height + size.height - h });
      await wait(150);
    }
    throw new Error("no window for a page of " + size.width + " x " + size.height);
  }
  async close() { await this.flush(); await this.ask("DELETE", "/window"); this.ctx.now = null; this.ctx.list = this.ctx.list.filter((p) => p !== this); }
}
// The address of a page is asked for without waiting: it is read before each command that may use it.
Page.prototype.url = function () { return this.address; };

// ---- a context: a driver, a browser, a proxy ---------------------------------------------------------------------
class Context {
  constructor(display, options) { Object.assign(this, { display, options, routes: [], scripts: [], list: [], news: [], folder: fs.mkdtempSync(path.join(os.tmpdir(), "ariane-webkit-")), line: Promise.resolve(), now: null }); }
  async start() {
    this.proxy = await proxy(this);
    this.port = await freePort();
    this.driver = cp.spawn(DRIVER, ["--port=" + this.port], { stdio: "ignore", detached: true, env: { ...process.env, DISPLAY: this.display, GDK_BACKEND: "x11", XDG_CONFIG_HOME: this.folder, XDG_DATA_HOME: this.folder, XDG_CACHE_HOME: this.folder } });
    for (let i = 0; ; i++) { try { await fetch("http://127.0.0.1:" + this.port + "/status"); break; } catch (e) { if (i > 100) throw e; await wait(50); } }
    const s = await this.raw("POST", "/session", { capabilities: { alwaysMatch: { acceptInsecureCerts: true, timeouts: { script: 600000, pageLoad: 60000 }, "webkitgtk:browserOptions": { binary: MINI, args: ["--automation", "--proxy=http://127.0.0.1:" + this.proxy.port] } } } });
    this.session = "/session/" + s.sessionId;
    this.first = (await this.raw("GET", this.session + "/window"));
    return this;
  }
  async raw(method, where, body) {
    const r = await fetch("http://127.0.0.1:" + this.port + where, { method, body: body ? JSON.stringify(body) : undefined }), { value } = await r.json();
    if (!r.ok) throw new Error((value && value.error) + ": " + (value && value.message) + " (" + where.replace(/^\/session\/[^/]*/, "") + ")");
    return value;
  }
  // One command at a time, each in the window of its page.
  ask(method, where, body, page) {
    const work = async () => {
      if (page && this.now !== page.handle) { await this.raw("POST", this.session + "/window", { handle: page.handle }); this.now = page.handle; }
      const v = await this.raw(method, this.session + where, body);
      if (page && !(method === "DELETE" && where === "/window")) page.address = (await this.raw("GET", this.session + "/url").catch(() => page.address || "")).replace(FILES, "file://");
      return v;
    };
    const r = this.line.then(work);
    this.line = r.catch(() => {});
    return r;
  }
  async enter(handle) {
    const p = new Page(this, handle);
    this.list.push(p);
    for (const f of this.news) f(p);
    await p.setViewportSize(this.options.viewport || { width: 1280, height: 720 });
    return p;
  }
  async newPage() {
    const handle = this.first || (await this.ask("POST", "/window/new", { type: "window" }, this.list[0])).handle;      // asked from a window that is open
    this.first = null;
    return this.enter(handle);
  }
  async waitForEvent(what, { timeout = 30000 } = {}) {
    if (what !== "page") throw new Error("waitForEvent " + what);
    for (const end = Date.now() + timeout; Date.now() < end; await wait(50)) {
      const h = (await this.ask("GET", "/window/handles")).find((h) => !this.list.some((p) => p.handle === h));
      if (h) return this.enter(h);
    }
    throw new Error("context.waitForEvent page: Timeout " + timeout + "ms exceeded.");
  }
  on(what, f) { if (what === "page") this.news.push(f); }
  pages() { return this.list.slice(); }
  async route(when, then) { this.routes.push({ when, then }); }
  async addInitScript(f, arg) { this.scripts.push([f, arg]); }
  async grantPermissions() {}
  async close() {
    for (const p of this.list) await p.flush();
    await this.raw("DELETE", this.session).catch(() => {});
    try { process.kill(-this.driver.pid); } catch (e) { /* gone */ }
    this.proxy.close();
    fs.rmSync(this.folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

exports.launch = async () => {
  let screen = null, display = process.env.DISPLAY;
  if (!display) {
    screen = cp.spawn("Xvfb", ["-displayfd", "3", "-screen", "0", "3200x2000x24", "-nolisten", "tcp"], { stdio: ["ignore", "ignore", "ignore", "pipe"] });
    display = ":" + (await new Promise((ok, no) => { screen.stdio[3].once("data", (b) => ok(String(b).trim())); screen.once("exit", () => no(new Error("Xvfb does not start"))); }));
  }
  const all = [];
  // Stopped on the way (a time limit), the drivers, which are groups of their own, and the screen are not left behind.
  const end = () => {
    for (const c of all) { try { process.kill(-c.driver.pid); } catch (e) { /* gone */ } fs.rmSync(c.folder, { recursive: true, force: true }); }
    if (screen) screen.kill();
  };
  process.once("exit", end);
  for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.once(s, () => process.exit(1));
  const newContext = async (options = {}) => { const c = await new Context(display, options).start(); all.push(c); return c; };
  return {
    newContext,
    newPage: async (options) => (await newContext(options)).newPage(),
    close: async () => { for (const c of all) if (fs.existsSync(c.folder)) await c.close(); if (screen) screen.kill(); },
  };
};

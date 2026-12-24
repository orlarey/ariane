// Judge of the table of cards. The walk is a tree of cards with a
// front. Every move is undone by going back in time, and the walk replays to the
// same place. Closing the front (Escape, its cross, or the automatic walk after
// its last step) closes the cards opened from it and returns to its parent on the
// line of the call, the call marked as walked; a click on a card brings it to the
// front and closes nothing; Enter opens a card from the front without closing the
// other paths, and brings back the card of that call if it is open already; the
// cross of another card closes it with the cards opened from it. On the table, at
// every move: one card for each card open, and no other; every card in one pile,
// the cards of a pile shifted (16 px, 34 px) one on the other, the last five shown
// and the others counted; the front on top of its pile; a green edge on the path
// of the front only, lighter at each step back towards the entry; nothing drawn
// between the cards. Moving cards never changes the walk: a card dragged moves
// alone (the cards laid on it stay in their pile and keep their order), with
// shift its whole pile; let go on the band of the pile it came out of, it goes
// back to its place there, that band marked and « remettre ici » shown while the
// pointer is on it; no other pile is marked nor takes a card; not put back, no
// card wider or narrower than it was; R makes one pile, the front on top; going
// back in time finds the cards where they were, and so does the page loaded again
// with the state it kept.
// The trail is a window of the table: a press brings it over the piles, its band
// moves it, a click in it moves in time and leaves it there, a press on a card
// brings its pile over it, R puts it back in its place.
// The keys: up and down go from line to line among the lines shown (the comment
// lines skipped in bubbles), the walk and the time as they were; right and left
// go from link to link in the order of the text, once to each link drawn, calls
// and names, but not to a local nor to a name at its own definition: on a name
// the walk and the time stay, on a call the walk moves; with shift, from call to
// call; they stop at the first and the last; Enter follows the link marked, into
// the call or to the definition of the name (Escape: back on the name, marked),
// and does nothing on a line without one; Escape closes the chooser of a method first; Ctrl+Z and
// Ctrl+Shift+Z undo and redo; the gamepad does the same by its buttons. No
// comment is lost when the comments are put apart in bubbles (every line marked
// that has some, the bubble of the cursor shown when its line has one, and B
// gives all the lines back), and a long automatic walk raises no error.
// The names (a model ariane-model/3; with /2, the data named in the bodies):
// every name of every text leads to its definition (rule Lien); every name of the
// card at the front drawn where the facts put it, a link when it leads somewhere
// (or under a call at the same place); a name followed (a click, Shift+Enter, the
// choice of the links of the line) opens the card of its definition from the
// front, read at the line of the definition (a field: the card of its class, its
// cursor on the field), or moves the reading in the card itself (a local); in a
// class card the functions that assign the field read, then those that read it,
// are among the links of its line; one of them opened, read at a line where it
// uses the field; Escape back to the field, then to the line of the name, the
// call at the cursor untouched; the automatic walk stops on a data card; all of
// it undone and replayed. No post-it of the line: a bubble holds comments only;
// the post-it at the top of a card is its comment alone, word for word, or
// nothing (and the one of another declaration, under its file and line, when each says something of its
// own), its lines joined where the source had cut them, and it says when it does not show all; the band
// names the file; a card is as wide as 120 columns of code, or the table.
// The search (/): every name the model defines, but the locals, has a way from the
// entry; each card of a way opened by a call or a name of the one before it (or
// the class of a method), and no call makes a way shorter; the names listed are
// those that hold the words typed, in order; while it is open the arrows and the
// letters are its own; a name taken opens its way in one move, undone at once, the
// cards open already taken again and the others left open; taken again, nothing moves.
// Shift+Up, Shift+Down and the arrows drawn at the top and at the bottom of the
// card at the front: the card beside it, the one the model says its parent opens
// just before or just after by a link of the same sort (the next call, the next
// name that opens a card, the next field of a class with its card, the next
// function that uses the field), named by the arrow with its line and its
// condition; it takes the place of the card, in its pile, wherever that pile is,
// the cards opened from the one left closed, in one move; the one after and the one
// before are inverse; none at either end, none for the entry; a virtual call offers
// its methods, and giving up changes nothing.
// A draw of thirty functions (T), then of thirty lines, read to the end: the functions drawn, computed here from the
// model and the seed, are those of the page; N leads to each in its order, by a way of the search; each is said,
// or passed; what the balance holds at the end is what was said.
// The scenarios after the walks assume nothing of the entry: each starts from a
// card found from it, down its calls in the order of the text (the first method
// at a choice), the first that has what the scenario needs, and counts from that
// card. None found: said at the end (a failure with ALL=1), and on to the next scenario.
//
//   node tests/pile.js pile.html
//
// The page is the standalone page of a model, written by extract/codemodel.py --html, of any
// project: nothing here is the name of one. Needs Playwright and a browser (BROWSER: see browser.js).
const { launch } = require("./browser.js");
const fs = require("fs"), os = require("os"), path = require("path");
// ALL=1: every scenario must find what it needs; else what the project does not have is said at the end.
// WALK and TICKS shorten the random walk and the automatic walk (600, 1500).
// SCENES=0 leaves the scenarios out, SCENES=search runs that of the search alone,
// SCENES=beside that of the cards beside alone, SCENES=notes those of the comments,
// SCENES=draw that of the draws; SCENES=table that of the piles and the trail, SCENES=names that of the names and the data,
// SCENES=keys that of the keys and the gamepad, SCENES=others these three; WALK=0 TICKS=0 leaves the walks out: the parts can
// then be run side by side.
const WALK = Number(process.env.WALK || 600), TICKS = Number(process.env.TICKS || 1500), SCENES = process.env.SCENES !== "0", PART = process.env.SCENES;
const LAST = ["table", "names", "keys"], runs = (part) => !["search", "beside", "notes", "draw", "others", ...LAST].includes(PART) || PART === part || (PART === "others" && LAST.includes(part));

(async () => {
  const file = process.argv[2];
  if (!file) { console.error("usage: node tests/pile.js PAGE.html"); process.exit(2); }
  const browser = await launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // The lines of the card at the front, as drawn: each line shown, and the calls
  // drawn on it (in the page, for the searches).
  await page.addInitScript(() => {
    // The host of the page: what it keeps of it, and gives back when it is loaded again.
    let model = null;
    const read = () => {
      const m = JSON.parse(document.querySelector("#embedded").textContent);
      // The classes whose lines the model holds: those that have a card.
      for (const c of m.classes || []) c.x = c.x || (m.src || []).some(([f, first, lines]) => f === c.f && c.l >= first && c.e < first + lines.length);
      return m;
    };
    Object.defineProperty(window, "ARIANE_EMBEDDED_MODEL", { get: () => (model ||= read()) });
    window.claude = { hot: { data: {}, snapshot: (f) => { window.__snapshot = f; } } };
    window.__drawnLines = () => [...document.querySelectorAll("#pile .card.top pre .ln")]
      .map((x) => [Number(x.dataset.i), x.querySelectorAll("a.call").length]);
  });
  await page.goto(/^https?:/.test(file) ? file : "file://" + path.resolve(file));
  const ready = () => page.waitForFunction(() => window.table && typeof window.table.signature === "function",
    null, { timeout: 60000 });
  await ready();
  const ev = (f, a) => page.evaluate(f, a);
  const sig = () => ev(() => window.table.signature());
  let failures = 0;
  // What a scenario needs and this project does not have: said at the end, and a failure when the project
  // should have it all (ALL=1).
  const lacking = [], starts = [];               // what the project does not have; the cards that the scenarios started from
  const has = (ok, what) => { if (ok) return true; if (process.env.ALL) check(false, what + ": none found"); else lacking.push(what); return false; };
  const check = (ok, what) => { if (!ok) { failures++; console.error("FAILED:", what); } };
  // The table, as drawn: one card for each card open, and no other; every card
  // in one pile; in a pile, each card shown on the one below, shifted (DX, DY),
  // and over it; the last five shown, the others counted; the front on top of
  // its pile; the green edge on the path of the front only, lighter at each step
  // back (the same beyond five steps); nothing drawn between the cards.
  const DX = 16, DY = 34;
  const tree = () => ev(() => window.table.tree());
  const piles = () => ev(() => window.table.piles());
  const layoutRight = async () => {
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await ev(() => ({
      T: window.table.tree(), P: window.table.piles(), g: window.table.geometry(), live: window.table.live(),
      shown: document.querySelectorAll("#pile .card:not(.buried):not(.leaving)").length,
      between: document.querySelectorAll("#pile svg, #pile .place").length,
    }));
    const n = r.T.frames.length;
    check(r.live.cards === n && r.live.frames === n && r.live.each, `${r.live.cards} cards drawn for ${n} cards open`);
    const all = r.P.flatMap((q) => q.cards);
    check(all.length === n && new Set(all).size === n, "every card open in one pile, and one only");
    let want = 0;
    r.P.forEach((q, k) => {
      const hidden = Math.max(0, q.cards.length - 5);
      want += q.cards.length - hidden;
      check(hidden ? q.mark.startsWith("+ " + hidden + " ") : q.mark === "", `"${q.mark}" for ${hidden} hidden`);
      q.cards.forEach((i, j) => {
        const c = r.g[i], s = Math.max(0, j - hidden);
        check(c.pile === k && c.shown === (j >= hidden), `card ${i} in pile ${k}, shown: ${c.shown}`);
        if (c.shown) check(c.left === q.left + s * DX && c.top === q.top + s * DY, `card ${i} laid on the card below it (${c.left}, ${c.top})`);
        if (j > 0) check(c.z > r.g[q.cards[j - 1]].z, `card ${i} over the card below it`);
      });
    });
    check(r.shown === want, `${r.shown} cards shown, ${want} expected`);
    const f = r.T.front, qf = r.P.find((q) => q.cards.includes(f));
    check(!!qf && qf.cards[qf.cards.length - 1] === f && r.g[f].front, "the front on top of its pile");
    const d = new Map();
    for (let i = f, k = 0; i !== null; i = r.T.frames[i].parent, k++) d.set(i, k);
    deepest = Math.max(deepest, d.size);
    let prev = null;
    for (const [i, k] of [...d].sort((a, b) => a[1] - b[1])) {
      const e = r.g[i].edge;
      check(r.g[i].thread === k && !!e, `card ${i} on the thread, at ${k} from the front, with an edge`);
      if (e && prev) {
        check(e[0] <= prev[0] && e[1] <= prev[1] && (k > 5 || e[0] < prev[0] || e[1] < prev[1]),
              `the edge lighter at each step back (${k}: ${e} after ${prev})`);
      }
      prev = e;
    }
    r.g.forEach((c, i) => { if (!d.has(i)) check(c.thread === null && c.edge === null, `card ${i}, on another path, without edge`); });
    check(r.between === 0, "nothing drawn between the cards");
  };
  // The cards at rest: none brought in or taken away (the mouse aims where they lie).
  const settled = () => ev(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  // The mouse at rest on the header, the page at its top: no band under it, so no
  // card comes up whole (peek) unasked.
  const rest = async () => {
    await ev(() => window.scrollTo(0, 0));
    await page.mouse.move(2, 2);
    await page.mouse.move(0, 0);
  };
  // A band dragged by the mouse, by (dx, dy), in ten moves, with shift if asked;
  // or onto another band. The mouse takes the band where it is in sight, from its
  // left end; under other cards, nothing is dragged (false).
  const grab = async (selector) => {
    await settled();
    const h = await page.$(selector);
    if (!h) return null;
    await h.scrollIntoViewIfNeeded();
    return ev((s) => {
      const c = document.querySelector(s).closest(".card"), t = c.querySelector(".title"), r = t.getBoundingClientRect();
      for (let x = r.left + 8; x < r.right - 40; x += 24) {
        const y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
        if (at && at.closest(".title") === t && !at.closest(".close")) return { x, y };
      }
      return null;
    }, selector);
  };
  // What is said just before letting go is kept in atDrop: the piles then, the
  // cards whose band is marked (by their rank), the words by the pointer, the
  // piles whose top card has its band in sight, but for the card held, under it.
  let atDrop = null;
  const dragBy = async (x, y, dx, dy, shift) => {
    const v = page.viewportSize();                 // let go within the window
    dx = Math.min(Math.max(dx, 5 - x), v.width - 5 - x);
    dy = Math.min(Math.max(dy, 5 - y), v.height - 5 - y);
    // Cut short by the edge, it would be a click (under 6 px): 40 px the other way.
    if (Math.hypot(dx, dy) < 12) dx = Math.min(Math.max(x < v.width / 2 ? 40 : -40, 5 - x), v.width - 5 - x);
    await page.mouse.move(x, y);
    if (shift) await page.keyboard.down("Shift");
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(x + dx * k / 10, y + dy * k / 10);
    atDrop = await ev(([x, y]) => {
      const ps = window.table.piles(), h = document.querySelector("#putback"), r = h.getBoundingClientRect();
      const under = document.elementsFromPoint(x, y).map((e) => e.closest("#pile .card:not(.leaving) .title")).filter(Boolean)
        .map((t) => Number(t.closest(".card").dataset.at));
      const cards = document.elementsFromPoint(x, y).map((e) => e.closest("#pile .card:not(.leaving)")).filter(Boolean)
        .map((c) => ps.findIndex((q) => q.cards.includes(Number(c.dataset.at))));
      return { piles: ps, marked: [...document.querySelectorAll("#pile .card.target")].map((c) => Number(c.dataset.at)),
               words: h.hidden ? null : h.textContent, near: Math.hypot(r.left - x, r.top - y) < 160 && r.right <= innerWidth && r.bottom <= innerHeight,
               over: ps.filter((q, k) => under.includes(q.cards[q.cards.length - 1]) && cards.filter((c) => c !== cards[0])[0] === k).map((q) => q.id) };
    }, [x + dx, y + dy]);
    await page.mouse.up();
    if (shift) await page.keyboard.up("Shift");
    await rest();
    await settled();
  };
  const dragBand = async (selector, dx, dy, shift) => {
    const a = await grab(selector);
    if (a) await dragBy(a.x, a.y, dx, dy, shift);
    return !!a;
  };
  // Let go on the band aimed at, near its left end, or near its right end.
  const aim = (t, right) => (right ? t.width - 100 : 40);
  const dragOnto = async (selector, target, shift, right) => {
    const a = await grab(selector);
    if (!a) return false;
    const t = await (await page.$(target)).boundingBox();
    await dragBy(a.x, a.y, t.x + aim(t, right) - a.x, t.y + t.height / 2 - a.y, shift);
    return true;
  };
  // At the last drag, of the card c: whether it was going back to the pile it came
  // out of; the marks and the words say so, then and only then.
  const goingBack = (c, what) => {
    const d = atDrop, held = d.piles.find((q) => q.cards.includes(c)), home = held && d.piles.find((q) => q.id === held.home);
    const back = d.marked.length > 0;
    check(d.marked.length <= 1 && (!back || (!!home && d.marked[0] === home.cards[home.cards.length - 1])),
          `${what}: no band marked but that of the pile it came out of (${d.marked}; ${home && home.cards})`);
    check(back ? d.words === "remettre ici" && d.near : d.words === null, `${what}: the words by the pointer when it is going back (${d.words}, ${d.marked})`);
    if (home && d.over.includes(home.id)) check(back, `${what}: on the band of the pile it came out of, it is going back (${home.cards})`);
    return back;
  };
  const band = (i) => `#pile .card:not(.leaving)[data-at="${i}"] .title .name`;
  // The width of every card drawn, by its rank on the table; two of them alike, to the pixel.
  const widths = () => ev(() => Object.fromEntries([...document.querySelectorAll("#pile .card:not(.leaving)")]
    .map((c) => [c.dataset.at, c.offsetWidth])));
  const sameWidths = (a, b) => Object.keys(a).every((k) => b[k] !== undefined && Math.abs(a[k] - b[k]) <= 1);
  const showWidths = (a) => [...new Set(Object.values(a))].join(" ");
  const titleOf = (i) => `#pile .card:not(.leaving)[data-at="${i}"] .title`;
  // A card brought to the front by a click on its band, where the mouse reaches
  // it; else (hidden, or under another pile) by the page.
  const clickCard = async (k) => {
    await rest();
    const a = await grab(band(k));
    if (a) { await page.mouse.click(a.x, a.y); clicksByMouse++; }
    else { await ev((i) => window.table.focus(i), k); clicksByPage++; }
    await rest();
    return a ? "the mouse" : "the page";
  };
  // A cross clicked by the mouse where it is in sight; under a card laid over
  // it, by the button itself.
  const clickCross = async (selector) => {
    await rest();
    await settled();
    const b = await (await page.$(selector)).boundingBox();
    const seen = await ev(([sel, x, y]) => {
      const at = document.elementFromPoint(x, y);
      return !!at && at.closest(".close") === document.querySelector(sel);
    }, [selector, b.x + b.width / 2, b.y + b.height / 2]);
    if (seen) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    else await page.$eval(selector, (e) => e.click());
    await page.mouse.move(0, 0);
    await rest();
    return seen ? "the mouse" : "the button";
  };
  // The cards opened from card k, it included, in a tree as tree() gives it.
  const subtreeOf = (T, k) => {
    const out = new Set([k]);
    T.frames.forEach((f, i) => { if (f.parent !== null && out.has(f.parent)) out.add(i); });
    return out;
  };
  // A pile as it must be: the front, if it is in it, on top.
  // A pile put back in the pile t it came out of (q, now): the cards of both, each
  // in their order, those put back together, but for the front, on top.
  const backRight = (t, moved, q, now, gone, front, what) => {
    const rest = (l) => l.filter((x) => x !== front), m = rest(moved), at = m.length ? q.cards.indexOf(m[0]) : 0;
    check(q.id === t.id && !now.some((x) => x.id === gone) && q.cards.length === t.cards.length + moved.length,
          `${what}: in the pile it came out of (${t.cards} + ${moved} -> ${q.cards})`);
    check(rest(q.cards.filter((x) => !moved.includes(x))).join() === rest(t.cards).join() && q.cards.slice(at, at + m.length).join() === m.join()
          && (!q.cards.includes(front) || q.cards[q.cards.length - 1] === front),
          `${what}: put back together, in order, the front on top (${t.cards} + ${moved} -> ${q.cards})`);
  };
  let drags = 0, tidies = 0, putBacks = 0, refused = 0, clicksByMouse = 0, clicksByPage = 0, widthChecks = 0;
  let closes = 0, deepest = 0, outs = 0, rights = 0;
  // The comments apart: none lost; on the top card, the lines marked, the bubble of the cursor.
  // The names of the card at the front: each drawn where the facts put it, the
  // name as written, its kind, whether it is assigned there, a link when it leads
  // somewhere; or under a call at the same place, or within it (the class in a call of ~Class). No other name drawn.
  let nameChecks = 0, namesSeen = 0, stopsSeen = 0, greySeen = 0;
  const namesRight = async () => {
    const r = await ev(() => {
      const card = document.querySelector("#pile .card.top"), at = (a) => {
        const ln = a.closest(".ln"), tx = ln.querySelector(".tx");
        let col = 0;
        for (const n of tx.childNodes) { if (n === a) break; col += n.textContent.length; }
        return ln.dataset.i + ":" + col;
      };
      return { all: window.table.names(), drawn: window.table.nameLinks(),
               shown: [...card.querySelectorAll("pre .ln")].map((x) => Number(x.dataset.i)),
               calls: [...card.querySelectorAll("pre .ln a.call")].map((a) => [at(a), a.textContent.length]) };
    });
    const calls = new Set(r.calls.flatMap(([from, n]) => { const [i, col] = from.split(":").map(Number); return Array.from({ length: n }, (_, k) => i + ":" + (col + k)); })), shown = new Set(r.shown);
    const key = (off, col, name, kind, write, link) => [off, col, name, kind, !!write, !!link].join(":");
    const want = r.all.filter(([off, col]) => shown.has(off) && !calls.has(off + ":" + col))
      .map(([off, col, , name, kind, write, dest]) => key(off, col, name, kind, write, dest));
    const got = r.drawn.map(([off, col, text, kind, write, link]) => key(off, col, text, kind, write, link));
    const g = new Set(got), w = new Set(want);
    const lost = want.filter((x) => !g.has(x)), extra = got.filter((x) => !w.has(x));
    check(lost.length === 0 && extra.length === 0,
          `names drawn where the facts put them (${lost.length} not: ${lost.slice(0, 2)}; ${extra.length} more: ${extra.slice(0, 2)})`);
    nameChecks++;
    namesSeen += want.length;
    // The lines of the branches that were not kept, and they alone, are grey, and lead nowhere; each branch says so once.
    const off = await ev(() => {
      const m = window.ARIANE_EMBEDDED_MODEL, u = window.table.state().at(-1).unit, rec = m.functions[u], card = document.querySelector("#pile .card.top");
      if (!rec) return null;
      const grey = [...card.querySelectorAll("pre .ln.off")], branches = ((m.skipped || []).find(([f]) => f === rec.f) || [0, []])[1].filter(([a, b]) => a < rec.e && b > rec.l);
      const inside = (l) => branches.some(([a, b]) => l > a && l < b), no = (x) => rec.l + Number(x.dataset.i);
      return { wrong: [...card.querySelectorAll("pre .ln")].filter((x) => x.classList.contains("off") !== inside(no(x))).map(no), links: grey.filter((x) => x.querySelector("a")).map(no),
               said: card.querySelectorAll(".why-off").length, branches: branches.length, lines: grey.length };
    });
    if (off) {
      check(off.wrong.length === 0 && off.links.length === 0 && off.said === off.branches,
            `the branches that were not kept are grey (wrong: ${off.wrong.slice(0, 5)}; links: ${off.links.slice(0, 5)}; ${off.said} said of ${off.branches})`);
      greySeen += off.lines;
    }
    // The arrows stop at every link drawn but the locals and the names at their
    // own definition, in the order they are drawn; and at the calls that are not drawn.
    const links = await drawnLinks(), stops = await ev(() => window.table.stops()), dr = new Set(links);
    check(stops.filter((x) => dr.has(x)).join() === links.join() && stops.every((x) => dr.has(x) || x[0] === "k"),
          `the arrows stop at the links drawn (${links.length} drawn, ${stops.length} stops)`);
    stopsSeen += links.length;
  };
  // The card at the front: its band names its file; its post-it is its comment
  // alone, or nothing; the bubble shown holds comments only; no wider than 120
  // columns of code.
  let bandChecks = 0, notesSeen = 0, notesLong = 0;
  // The text of a post-it: the comment of the text shown, then the one of another
  // declaration, if there is one, under its file and its line.
  const said = (b) => [b.comment, ...(b.other ? [`autre déclaration, ${b.other.path.split("/").pop()}, l. ${b.other.line}`, b.other.text] : [])].join("\n");
  const words = (t) => (t || "").split(/\s+/).filter(Boolean).join(" ");
  const bandRight = async () => {
    // What is measured once the card is drawn (a long comment cut) is measured at the next frame.
    await ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const b = await ev(() => window.table.band());
    check(b.path === null || b.file === b.path || (b.file === null && b.name === b.path), `the band names the file of the card (${b.file}, ${b.path})`);
    check(words(b.postit) === words(said(b)), `the post-it at the top: the comment alone, word for word, or nothing (${JSON.stringify((b.postit || "").slice(0, 40))})`);
    if (b.note) {
      check(b.note.wide && b.note.share <= 0.51, `the post-it within its card, half its height at most (${b.note.share.toFixed(2)})`);
      check(b.note.more !== null || b.note.hidden <= 1, `a post-it that does not show all of its comment says so (${b.note.hidden} px hidden)`);
      notesSeen++;
      if (b.note.more !== null) notesLong++;
    }
    check(b.bubble.every((c) => c === "comment"), `no post-it of the line: the bubble holds comments only (${b.bubble})`);
    check(b.columns !== null && b.width <= b.columns + 1, `a card no wider than 120 columns (${b.width} px, ${b.columns} px)`);
    bandChecks++;
  };
  const all = await ev(() => window.table.comments());
  check(all.lines > 0 && all.attached === all.lines,
        `${all.attached} of ${all.lines} lines of comment go with a line of code`);
  check(await ev(() => window.table.bubbles()), "the comments are in bubbles by default");
  let bubbleChecks = 0;
  const bubblesRight = async () => {
    // The bubble of a line under the pointer goes a moment after the pointer has left it: only the one of the line read is judged.
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => !document.querySelector("#pile .card.top .ln.shown"), null, { timeout: 2000 }).catch(() => {});
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await ev(() => ({
      info: window.table.noteInfo(),
      marked: document.querySelectorAll("#pile .card.top pre .ln.noted").length,
      note: window.table.note(), at: window.table.reading().index, unit: window.table.state().at(-1),
    }));
    check(r.marked === r.info.notes, `${r.marked} lines marked, ${r.info.notes} with comments`);
    check(r.info.cursorNote === (r.note !== null), `bubble at the cursor: ${r.note !== null}, expected ${r.info.cursorNote} (${JSON.stringify(r.unit)}, line ${r.at}: ${(r.note || "").slice(0, 80)})`);
    bubbleChecks++;
  };

  // What is read after a key: the line read and its call, the time, the walk,
  // the depth, the call in the post-it of the line, the lines shown in the card at the front.
  const R = () => ev(() => ({
    rd: window.table.reading(), t: window.table.time().now, sig: window.table.signature(),
    st: window.table.state(), choosing: window.table.choosing(),
    bubble: [...document.querySelectorAll("#pile .card.top .bubble:not([hidden]) > *")].map((x) => x.className),
    shown: [...document.querySelectorAll("#pile .card.top pre .ln")].map((x) => Number(x.dataset.i)),
    progress: (document.querySelector("#pile .card.top .progress") || {}).textContent || "",
  }));
  const press = async (k) => { await page.keyboard.press(k); return R(); };

  // A key pressed in the page, again and again: until the link marked is `until`, or nothing moves. For the
  // long ways of a long body; the keys that are judged are pressed one by one.
  const held = (key, until = null) => ev(([key, until]) => {
    const m = window.table, at = () => { const rd = m.reading(); return [rd.link ? "r" + rd.link.i : rd.step !== null ? "k" + rd.step : null, rd.index]; };
    for (let g = 0, a = at(); g < 5000 && (until === null || a[0] !== until); g++) {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      const b = at();
      if (b.join() === a.join()) break;
      a = b;
    }
  }, [key, until]);

  // The links the arrows must stop at in the card at the front, in the order they
  // are drawn: every call (or field declared, in a class card) and every name that
  // is a link, but the locals and the names that lead to their own line.
  const drawnLinks = () => ev(() => {
    const m = window.table, names = m.names(), rd = m.reading(), first = rd.line - rd.index, fn = m.state().slice(-1)[0].fn;
    return [...document.querySelectorAll("#pile .card.top pre a.call, #pile .card.top pre a.name")].filter((a) => {
      if (a.classList.contains("call")) return true;
      if (a.classList.contains("k-local")) return false;
      const [off, , , name, kind, , dest] = names[Number(a.dataset.r)];
      const own = dest[0] === fn && (dest[2] === first + off
        || (kind === "field" && [...a.closest(".ln").querySelectorAll("a.call.field")].some((x) => x.textContent === name)));
      return !own;
    }).map((a) => (a.classList.contains("call") ? "k" + a.dataset.k : "r" + a.dataset.r));
  });
  // The link marked, as said and as drawn; the time and the walk.
  const atLink = () => ev(() => {
    const m = window.table, rd = m.reading(), here = [...document.querySelectorAll("#pile .card.top pre a.here")];
    const key = rd.link ? "r" + rd.link.i : rd.step !== null ? "k" + rd.step : null;
    const pre = document.querySelector("#pile .card.top pre"), b = pre.getBoundingClientRect(), a = here[0] && here[0].getBoundingClientRect();
    return { key, name: rd.name, link: rd.link, t: m.time().now, sig: m.signature(), line: rd.line, index: rd.index, marked: rd.marked,
             drawn: key !== null && !!pre.querySelector(rd.link ? `a.name[data-r="${rd.link.i}"]` : `a.call[data-k="${rd.step}"]`),
             here: here.map((x) => (x.classList.contains("call") ? "k" + x.dataset.k : "r" + x.dataset.r)),
             at: here.length ? Number(here[0].closest(".ln").dataset.i) : rd.index,   // the line where the link marked is written
             seen: !a || (a.left >= b.left - 1 && a.right <= b.right + 1), fn: m.state().slice(-1)[0].fn, depth: m.state().length };
  });
  // Left as far as it goes (or `cap` links), then right, then left again: each
  // link drawn once, in its order, marked and in sight; the time moves on a call
  // only; a call that is not drawn (an implicit constructor) is a stop as well.
  let linkMoves = 0, namesStopped = 0, linkCards = 0;
  const linkWalk = async (cap) => {
    const want = await drawnLinks();
    const run = async (dir) => {
      const got = [];
      let a = await atLink();
      for (let g = 0; g < cap; g++) {
        await page.keyboard.press(dir > 0 ? "ArrowRight" : "ArrowLeft");
        let b = await atLink();
        if (!b.seen) { await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); b = await atLink(); }      // a card drawn again is scrolled at the next frame
        if (b.key === a.key && b.sig === a.sig && b.t === a.t) return { got, end: true };
        const name = b.key !== null && b.key[0] === "r";
        check(b.key !== null && b.depth === a.depth && b.fn === a.fn && b.marked === b.index, `an arrow marks a link of the card (${b.name}, l. ${b.line})`);
        check(name ? b.t === a.t && b.sig === a.sig : b.t - a.t <= 1, `on ${b.name}: ${name ? "a name, the walk and the time stay" : "a call, one move at most"} (${a.t} -> ${b.t})`);
        check(b.drawn ? b.here.join() === b.key : !name && b.here.length === 0, `the link marked is the one read (${b.here}, ${b.key})`);
        check(b.seen, `${b.name}, l. ${b.line}: the link marked in sight`);
        check(dir > 0 ? b.at >= a.at : b.at <= a.at, "from link to link in the order of the text");
        if (b.drawn) got.push(b.key);
        linkMoves++;
        if (name) namesStopped++;
        a = b;
      }
      return { got, end: false };
    };
    const inOrder = (got, order, whole, how) => {
      const at = got.length ? order.indexOf(got[0]) : 0;
      check(at >= 0 && order.slice(at, at + got.length).join() === got.join() && (!whole || got.length >= order.length - 1),
            `${how}: every link drawn, once, in order (${got.length} of ${order.length}; ${got.slice(0, 3)} / ${order.slice(0, 3)})`);
    };
    const back = [...want].reverse();
    const l0 = await run(-1), start = await atLink();
    if (l0.end && start.drawn) check(start.key === want[0], `left as far as it goes: the first link drawn (${start.key}, ${want[0]})`);
    const r = await run(1);
    inOrder(r.got, want, l0.end && r.end, "right");
    if (r.end) check(!r.got.length || r.got[r.got.length - 1] === want[want.length - 1], "right as far as it goes: the last link drawn");
    const l = await run(-1);
    inOrder(l.got, back, l0.end && r.end, "left");
    linkCards++;
    return want.length;
  };

  // A random walk; a virtual call to choose takes the first method. Back from a
  // call, the walk mostly goes on past it, as a reader would, and sometimes
  // goes into it again; sometimes a card on the table is brought to the front,
  // or closed by its cross; the cards are moved about.
  const start = await sig();
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let moves = 0, backs = 0, focuses = 0, branches = 0, closesOther = 0, wholeBacks = 0, singleBacks = 0;
  // Escape, its cross, or out(): the front closed, with the cards opened from it;
  // the front on its parent, on the line of the call, the call walked.
  const outRight = (T0, P0, T1, P1, how) => {
    const gone = subtreeOf(T0, T0.front), f = T0.frames[T0.front];
    const kept = T0.frames.filter((g, i) => !gone.has(i)).map((g) => g.fn);
    const front = T1.frames[T1.front], parent = P0[P0.length - 2];
    check(T1.frames.length === T0.frames.length - gone.size && T1.frames.every((g, i) => g.fn === kept[i]),
          `the front closed with the cards opened from it (by ${how}: ${T0.frames.length} -> ${T1.frames.length})`);
    const via = P0[P0.length - 1].via;
    if (typeof via === "string") {                 // a card opened by a name: back at its line, the cursor untouched
      check(P1.length === P0.length - 1 && front.fn === parent.fn && front.cursor === parent.cursor && front.done === parent.done
            && P1[P1.length - 1].line !== null && f.parent !== null, `out of a card opened by a name: back at the line of the name (by ${how})`);
    } else if (parent.data) {                      // a card opened from a field: back on the field
      check(P1.length === P0.length - 1 && front.fn === parent.fn && front.cursor === via && !front.done && f.parent !== null,
            `out to a data card: back on the field (by ${how})`);
    } else {
      check(P1.length === P0.length - 1 && front.fn === parent.fn && front.cursor === via && front.done && f.parent !== null,
            `out returns to the line of the call, the call walked (by ${how})`);
    }
  };
  // A name followed from the front: one of the line read, or of a line further
  // down; in a class card, sometimes a function that assigns or reads the field
  // read, among the links of its line, or the next field.
  let dataOpens = 0, usesOpened = 0, fieldMoves = 0, inCard = 0, byArrows = 0;
  const followed = new Map();
  const dataMove = async () => {
    const T0 = await tree(), t0 = (await ev(() => window.table.time())).now;
    const fld = await ev(() => window.table.field());
    // By the arrows: a few links on, or back; then Enter, if the last is a name.
    if (random() < 0.4) {
      const d = random() < 0.7 ? 1 : -1, n = 1 + Math.floor(random() * 6);
      for (let k = 0; k < n; k++) await ev((d) => window.table.item(d), d);
      const a = await atLink(), T1 = await tree();
      check(T1.front === T0.front && T1.frames.length === T0.frames.length, "from link to link: in the same card");
      if (a.link === null) return a.t - t0;
      const dest = (await ev(() => window.table.names()))[a.link.i][6];
      await ev(() => window.table.open());
      const b = await atLink(), T2 = await tree();
      if (dest[0] === a.fn && b.depth === a.depth) check(b.line === dest[2], `Enter on ${a.name}, that this card defines: to l. ${dest[2]} (${b.line})`);
      else check(b.fn === dest[0] && b.line === dest[2] && b.t === a.t + 1 && T2.frames[T2.front].parent === T0.front,
                 `Enter on ${a.name}: the card of ${dest[0]}, laid on the front, at l. ${dest[2]} (${b.fn}, l. ${b.line})`);
      byArrows++;
      return b.t - t0;
    }
    if (!fld || !fld.fact || random() < 0.4) {
      const rd = await ev(() => window.table.reading());
      const names = (await ev(() => window.table.names())).map((x, k) => [x, k]).filter(([x]) => x[6] !== null && x[0] >= rd.index);
      if (!names.length) return 0;
      const [x, k] = names[Math.floor(random() * Math.min(names.length, 12))];
      const [card, sort, line] = x[6];
      if (!(await ev((j) => window.table.follow(j), k))) return 0;
      const T1 = await tree(), rd1 = await ev(() => window.table.reading()), t1 = (await ev(() => window.table.time())).now;
      const f = T1.frames[T1.front];
      if (T1.front === T0.front) {               // in the card itself: a local, a name at its own definition, a field of the class
        check(f.fn === card && rd1.line === line && T1.frames.length === T0.frames.length,
              `${x[3]} (${x[4]}) followed in its own card: to l. ${line} (${rd1.line})`);
        inCard++;
      } else {
        check(f.fn === card && f.parent === T0.front && rd1.line === line && t1 === t0 + 1,
              `${x[3]} (${x[4]}) followed: the card of its definition, ${card} (${sort}), laid on the front, read at l. ${line} (${f.fn}, l. ${rd1.line})`);
        dataOpens++;
      }
      followed.set(x[4], (followed.get(x[4]) || 0) + 1);
      return t1 - t0;
    }
    const ls = await ev(() => window.table.links());
    const uses = ls.map((x, k) => [x, k]).filter(([x]) => x.what === "writer" || x.what === "reader");
    check(uses.map(([x]) => x.what + " " + x.name).join() === fld.fact.w.map((q) => "writer " + q).concat(fld.fact.r.map((q) => "reader " + q)).join(),
          `the writers then the readers of ${fld.fact.name}, among the links of its line, as the facts say`);
    if (uses.length) {
      const [u, j] = uses[Math.floor(random() * Math.min(uses.length, 5))], write = u.what === "writer";
      if (!(await ev((k) => window.table.link(k), j))) return 0;
      const T1 = await tree(), f = T1.frames[T1.front];
      const rd = await ev(() => window.table.reading()), names = await ev(() => window.table.names());
      const onLine = names.some(([off, , , name, kind, w]) => off === rd.index && kind === "field" && name === fld.fact.name && (!write || w));
      check(!f.data && f.fn === u.name && f.parent === T0.front && (onLine || !names.some(([, , , name, kind]) => kind === "field" && name === fld.fact.name)),
            `a ${u.what} of ${fld.fact.name} opened from the links of its line, read where it uses it (${f.fn}, l. ${rd.line})`);
      usesOpened++;
      return (await ev(() => window.table.time())).now - t0;
    }
    await ev(() => window.table.item(1));
    const t1 = (await ev(() => window.table.time())).now;
    if (t1 > t0) fieldMoves++;
    return t1 - t0;
  };
  // The card beside the one at the front, as the model says it, after (d = 1) or
  // before (d = -1): how its parent opens it (via), what it may be (units), what its
  // arrow says; null when there is none.
  const besideWanted = (d) => ev((d) => {
    const M = ARIANE_EMBEDDED_MODEL, F = M.functions, C = M.classes, FD = M.fields, m = window.table;
    const T = m.tree(), st = m.state(), f = st[st.length - 1], p = st[st.length - 2], at = T.frames[T.front].parent;
    if (!p || f.via === -1) return null;
    const steps = (u) => (u < F.length ? F[u].s.filter((s) => s.t !== undefined) : C[u - F.length] ? (C[u - F.length].d || []).filter((i) => FD[i].a).map((i) => FD[i]) : []);
    const ss = steps(p.unit), hasCard = (fd) => fd.y !== undefined && !!C[fd.y].x;
    if (typeof f.via === "string") {               // by a name: the names that open another card, but the locals and the calls
      const calls = new Set(ss.filter((s) => s.a).map((s) => s.a.slice(0, 2).join()));
      const all = m.names(at).map((x, i) => ({ x, i })), own = Number(f.via.slice(1));
      const l = all.filter(({ x, i }) => i === own || (x[6] && x[4] !== "local" && x[6][3] !== p.unit && !calls.has(x[0] + "," + x[1])));
      l.sort((a, b) => a.x[0] - b.x[0] || a.x[1] - b.x[1]);
      const to = l[l.findIndex(({ i }) => i === own) + d];
      return to ? { sort: "name", via: "d" + to.i, units: [to.x[6][3]], line: to.x[6][2], says: [to.x[3]] } : null;
    }
    if (p.data && !f.data) {                       // by a field, a function that uses it: the writers, then the readers
      const fd = ss[f.via], l = (fd.w || []).map((u) => ["écrit", u]).concat((fd.r || []).map((u) => ["lit", u]));
      const to = l[l.findIndex(([w, u]) => u === f.unit && f.how.startsWith(w + " ")) + d];
      return to ? { sort: "use", via: f.via, units: [to[1]], how: to[0], says: [F[to[1]].q, to[0] + " " + fd.n] } : null;
    }
    const l = ss.map((s, k) => ({ s, k })).filter(({ s }) => !p.data || hasCard(s)), to = l[l.findIndex(({ k }) => k === f.via) + d];
    if (!to) return null;
    if (p.data) return { sort: "type", via: to.k, units: [F.length + to.s.y], says: [C[to.s.y].q, to.s.n] };
    return { sort: "call", via: to.k, units: [].concat(to.s.t), object: Array.isArray(to.s.t) && !!to.s.s,
             says: ["l. " + to.s.l].concat(Array.isArray(to.s.t) ? [] : [F[to.s.t].q], to.s.g ? [M.guards[to.s.g[to.s.g.length - 1]]] : []) };
  }, d);
  // Whether the card at the front was opened by a link the arrows stop at: not a
  // local, nor a name under a call, which no one after brings back to.
  const byAStop = () => ev(() => {
    const m = window.table, T = m.tree(), st = m.state(), via = st[st.length - 1].via, p = st[st.length - 2];
    if (typeof via !== "string") return true;
    const x = m.names(T.frames[T.front].parent)[Number(via.slice(1))];
    return x[4] !== "local" && (p.data || !ARIANE_EMBEDDED_MODEL.functions[p.unit].s.some((s) => s.t !== undefined && s.a && s.a[0] === x[0] && s.a[1] === x[1]));
  });
  const arrows = () => ev(() => {
    const say = (s) => { const x = document.querySelector("#pile .card.top .beside." + s); return x && getComputedStyle(x).visibility === "visible" ? x.textContent : null; };
    return { "-1": say("before"), 1: say("after"), others: [...document.querySelectorAll("#pile .card:not(.top) .beside")].filter((x) => getComputedStyle(x).visibility === "visible").length };
  });
  // To the card beside, by `go` (the page, a key, the mouse); at a choice of methods,
  // sometimes given up first, then one taken. True if a card was opened or brought back.
  let turns = 0, turnEnds = 0, turnChoices = 0, turnBack = 0, turnClosed = 0, turnPlaces = 0;
  const turnSorts = new Map();
  const turnRight = async (d, go, how) => {
    const want = await besideWanted(d), says = await arrows(), T0 = await tree(), P0 = await piles(), a = await R();
    const what = `the card ${d > 0 ? "after" : "before"} ${a.st[a.st.length - 1].fn}, ${how}`;
    check(says.others === 0, "the arrows on the card at the front only");
    check(want ? says[d] !== null && want.says.every((w) => says[d].includes(w)) : says[d] === null, `${what}: named by its arrow (${says[d]}; ${want && want.says})`);
    await go(d);
    let b = await R();
    if (!want) {
      check(b.sig === a.sig && b.t === a.t && !b.choosing, `${what}: none, nothing moves`);
      turnEnds++;
      return false;
    }
    let method = null;
    if (b.choosing) {
      check(want.sort === "call" && want.units.length === b.choosing.length && b.sig === a.sig && b.t === a.t, `${what}: a choice among its methods (${b.choosing.length})`);
      if (random() < 0.5) {
        b = await press("Escape");
        check(!b.choosing && b.sig === a.sig && b.t === a.t && (await tree()).frames.length === T0.frames.length, `${what}: the choice given up, nothing changed`);
        await go(d);
      }
      const j = Math.floor(random() * Math.min(9, want.units.length));
      method = want.units[j];
      b = await press(String(j + 1));
      turnChoices++;
    }
    const T1 = await tree(), P1 = await piles(), gone = subtreeOf(T0, T0.front), kept = T0.frames.map((_, i) => i).filter((i) => !gone.has(i));
    const last = b.st[b.st.length - 1], was = T0.frames[T0.front], now = T1.frames[T1.front], par = b.st[b.st.length - 2];
    check(b.t === a.t + 1 && b.st.length === a.st.length, `${what}: one move, as deep (${a.t} -> ${b.t}, ${a.st.length} -> ${b.st.length})`);
    check(last.via === want.via && want.units.includes(last.unit) && (method === null || last.unit === method)
          && (want.how === undefined || last.how.startsWith(want.how + " ")), `${what}: the one the model says (${last.fn} by ${last.via}; ${want.via})`);
    if (want.line !== undefined) check(b.rd.line === want.line, `${what}: read at its definition (l. ${b.rd.line}, ${want.line})`);
    check(kept.every((i, k) => T1.frames[k].fn === T0.frames[i].fn) && kept[now.parent] === was.parent, `${what}: from the same card, those opened from the one left closed, the others kept`);
    check(want.sort === "call" || want.sort === "type" ? par.cursor === want.via && !par.done && par.line === null : want.sort === "use" || par.line !== null,
          `${what}: the cursor of its parent on it (${par.cursor})`);
    // Where it lies: opened, in the pile of the one left, at its place; open already, in its own. The other piles as they were.
    const isNew = T1.frames.length === kept.length + 1, front = T1.front, place = new Map(kept.map((i, k) => [i, k]));
    check(isNew || T1.frames.length === kept.length, `${what}: one card opened, or none (${T0.frames.length} -> ${T1.frames.length})`);
    for (const q of P0) {
      const left = q.cards.filter((i) => !gone.has(i)).map((i) => place.get(i)).filter((i) => i !== front), to = P1.find((x) => x.id === q.id);
      const here = isNew ? q.cards.includes(T0.front) : q.cards.some((i) => place.get(i) === front);
      const cards = left.concat(here ? [front] : []);
      check(cards.length ? !!to && to.cards.join() === cards.join() && to.left === q.left && to.top === q.top : !to,
            `${what}: in the pile of the one left (pile ${q.id}: ${q.cards} -> ${to && to.cards}; ${cards})`);
    }
    turns++;
    if (!isNew) turnBack++;
    if (gone.size > 1) turnClosed++;
    if (P0.find((q) => q.cards.includes(T0.front)) !== P0.find((q) => q.cards.includes(was.parent))) turnPlaces++;
    turnSorts.set(want.sort, (turnSorts.get(want.sort) || 0) + 1);
    return true;
  };
  const byPage = (d) => ev((d) => window.table.turn(d), d), byKey = (d) => page.keyboard.press(d > 0 ? "Shift+ArrowDown" : "Shift+ArrowUp");
  for (let i = 0; i < WALK; i++) {
    const r = random();
    const before = await ev(() => window.table.state());
    const T0 = await tree();
    const shallow = before.length <= 2;
    const walked = before[before.length - 1].done;
    if (random() < 0.1) {
      moves += await dataMove();
    } else if (random() < 0.1) {                   // to the card beside, and sometimes back to it
      const d = random() < 0.7 ? 1 : -1, was = before[before.length - 1], stop = await byAStop();
      if (await turnRight(d, byPage, "by the page")) {
        moves++;
        if (random() < 0.4 && await turnRight(-d, byPage, "by the page")) {
          moves++;
          const back = (await ev(() => window.table.state())).pop();
          check(!stop || back.via === was.via && (back.unit === was.unit || turnChoices > 0), `to the card beside and back: the same call (${was.fn}, ${back.fn})`);
        }
      }
    } else if (walked && random() < 0.7) {
      if (await ev(() => window.table.next())) moves++;
      else { await ev(() => window.table.back()); backs++; }
    } else if (r < 0.32 && !shallow) {
      if (await ev(() => window.table.next())) {
        moves++;
        const after = await ev(() => window.table.state());
        if (after.length < before.length) {          // after the last step: out
          outRight(T0, before, await tree(), after, "next after the last step");
          rights++;
        }
      }
    }
    else if (r < 0.62) {
      const n0 = T0.frames.length;
      if (await ev(() => window.table.enter())) moves++;
      else if (await ev(() => window.table.choosing())) { if (await ev(() => window.table.choose(0))) moves++; }
      else if (!(await ev(() => window.table.next()))) { await ev(() => window.table.back()); backs++; continue; }
      else { moves++; continue; }
      const T1 = await tree();
      if (T1.frames.length === n0 + 1) {               // a card opened, the other cards kept, from the front
        check(T1.frames.slice(0, n0).every((g, k) => g.fn === T0.frames[k].fn && g.parent === T0.frames[k].parent)
              && T1.front === n0 && T1.frames[n0].parent === T0.front, "Enter opens a card from the front, the others kept");
        if (T0.frames.length > before.length) branches++;          // other paths open beside the one of the front
      } else {
        check(T1.frames.length === n0 && T1.frames[T1.front].parent === T0.front,
              "Enter on a call whose card is open: to that card, no other");
      }
    } else if (r < 0.72 && T0.frames.length > 1) {   // a card brought to the front, by the mouse or the page
      const k = Math.floor(random() * T0.frames.length);
      const how = await clickCard(k);
      const T1 = await tree();
      const fs = (T) => T.frames.map((g) => g.fn + "<" + g.parent).join();
      check(fs(T1) === fs(T0) && T1.front === k, `a click on a card: at the front, nothing closed (card ${k}, by ${how})`);
      if (T1.front !== T0.front) { moves++; focuses++; }
    } else if (r < 0.77 && T0.frames.length > 2) {   // the cross of a card that is not the front
      const P = await piles();
      const tops = P.map((q) => q.cards[q.cards.length - 1]).filter((k) => k !== T0.front && T0.frames[k].parent !== null);
      if (!tops.length) continue;
      const k = tops[Math.floor(random() * tops.length)];
      await clickCross(`#pile .card:not(.leaving)[data-at="${k}"] .close`);
      const T1 = await tree(), gone = subtreeOf(T0, k);
      const kept = T0.frames.filter((g, j) => !gone.has(j)).map((g) => g.fn);
      check(T1.frames.length === T0.frames.length - gone.size && T1.frames.every((g, j) => g.fn === kept[j]),
            `the cross of card ${k}: it closes, with the cards opened from it`);
      if (gone.has(T0.front)) check(T1.frames[T1.front].fn === T0.frames[T0.frames[k].parent].fn, "the front inside: to the parent");
      else check(T1.frames[T1.front].fn === T0.frames[T0.front].fn, "the front elsewhere: it stays");
      moves++;
      closesOther++;
    } else if (r < 0.9) {                          // cards moved, laid on another pile, or one pile again: the walk as it was
      const s0 = await sig(), u = random(), t0 = (await ev(() => window.table.time())).now;
      const P0 = await piles();
      let what = "R";
      if (u < 0.6) {                               // a band in sight, anywhere; with shift, sometimes, its whole pile
        const shown = await ev(() => [...document.querySelectorAll("#pile .card:not(.buried):not(.leaving)")].map((c) => Number(c.dataset.at)));
        const c = shown[Math.floor(random() * shown.length)], shift = random() < 0.3;
        what = `card ${c} dragged${shift ? " with shift" : ""}`;
        const W0 = await widths();
        if (await dragBand(band(c), 600 * random() - 300, 300 * random() - 100, shift)) {
          drags++;
          const P1 = await piles(), W1 = await widths();
          const q0 = P0.find((q) => q.cards.includes(c)), q1 = P1.find((q) => q.cards.includes(c));
          const back = goingBack(c, what), whole = shift || q0.cards.length === 1;
          const t = !back ? null : whole ? P0.find((q) => q.id === q0.home) : q0;   // the pile it goes back to
          if (!back || !whole) {                         // not put back in another pile: no card wider or narrower
            check(sameWidths(W0, W1), `${what}: every card as wide as it was (${showWidths(W0)} -> ${showWidths(W1)})`);
            widthChecks++;
          }
          if (whole && !back) {                          // the whole pile, where it is let go
            check(q1.id === q0.id && q1.cards.join() === q0.cards.join(), `the whole pile moved (${q0.cards} -> ${q1.cards})`);
          } else if (whole) {                            // back in the pile it came out of
            backRight(t, q0.cards, q1, P1, q0.id, T0.front, what);
            wholeBacks++;
          } else if (back) {                             // out of its pile and back at once: as if nothing
            check(q1.id === q0.id && q1.cards.join() === q0.cards.join(), `out of its pile and back: at its place (${q0.cards} -> ${q1.cards})`);
            singleBacks++;
          } else check(q1.cards.join() === String(c) && q1.home === q0.id, `the card dragged alone (${q0.cards} -> ${q1.cards}, out of ${q1.home})`);
          for (const q of P0) {
            if (q === q0 && whole) continue;
            const p = P1.find((x) => x.id === q.id), moved = whole ? q0.cards : [c];
            const was = q.cards.filter((x) => !moved.includes(x)), now = p ? p.cards.filter((x) => !moved.includes(x)) : [];
            check(was.join() === now.join(), `the other cards stay in their pile, in their order (${was} -> ${now})`);
          }
        }
      } else if (u < 0.92 && P0.length > 1) {     // the top card of a pile let go on the top card of another, often the one it came out of
        const out = P0.filter((q) => q.home !== null), a = out.length && random() < 0.7 ? out[Math.floor(random() * out.length)] : P0[Math.floor(random() * P0.length)];
        const homely = random() < 0.7 && P0.find((q) => q.id === a.home), b = homely || P0.filter((q) => q !== a)[Math.floor(random() * (P0.length - 1))];
        const ta = a.cards[a.cards.length - 1], tb = b.cards[b.cards.length - 1];
        const whole = a.cards.length === 1 || random() < 0.5;
        const right = random() < 0.5;
        const visible = await ev(([s, right]) => {  // the band of the pile aimed at, in sight where the mouse lets go
          const t = document.querySelector(s);
          if (!t) return false;
          const r = t.getBoundingClientRect(), at = document.elementFromPoint(r.left + (right ? r.width - 100 : 40), r.top + r.height / 2);
          return !!at && at.closest(".card") === t.closest(".card");
        }, [titleOf(tb), right]);
        what = `card ${ta} let go on card ${tb}`;
        if (visible && await dragOnto(band(ta), titleOf(tb), whole && a.cards.length > 1, right)) {
          const P1 = await piles(), q = P1.find((x) => x.cards.includes(ta)), t = P1.find((x) => x.cards.includes(tb));
          const back = goingBack(ta, what);
          if (whole && a.home === b.id) {
            check(back, `${what}: the pile it came out of, it goes back`);
            backRight(b, a.cards, q, P1, a.id, T0.front, what);
            putBacks++;
          } else {
            check(!!q && !!t && q !== t && t.id === b.id && t.cards.join() === b.cards.join(), `let go on a pile that is not its own: not in it (${b.cards} -> ${t && t.cards})`);
            const kept = back ? null : whole ? a.cards : [ta];
            if (kept) check(q.cards.join() === kept.join(), `let go on a pile that is not its own: by itself (${q.cards})`);
            if (atDrop.over.includes(b.id)) refused++;   // the pointer on its band, in sight
          }
        }
      } else { await page.keyboard.press("r"); tidies++; }
      const s1 = await sig(), t1 = (await ev(() => window.table.time())).now;
      check(s1 === s0 && t1 === t0, `moving cards leaves the walk as it was (${what}: time ${t0} -> ${t1}; ${s0} -> ${s1})`);
    } else if (before.length > 1) {
      let how = "out()";
      const u = random();
      if (u < 0.4) { how = await clickCross("#pile .card.top .close"); closes++; }
      else if (u < 0.7) { await page.keyboard.press("Escape"); how = "Escape"; }
      else await ev(() => window.table.out());
      moves++;
      outRight(T0, before, await tree(), await ev(() => window.table.state()), how);
      outs++;
    }
    await layoutRight();
    if (i % 4 === 0) await bubblesRight();
    if (i % 4 === 2) { await namesRight(); await bandRight(); }
  }
  const end = await sig();
  const { now } = await ev(() => window.table.time());
  check(now === moves - backs, `one state per move (${now} states, ${moves} moves, ${backs} back)`);
  for (let i = 0; i < now; i++) await ev(() => window.table.back());
  check((await sig()) === start, "going back in time returns to the start");
  for (let i = 0; i < now; i++) await ev(() => window.table.forward());
  check((await sig()) === end, "the walk replays to the same place");

  // A long automatic walk from the start.
  for (let i = 0; i < now; i++) await ev(() => window.table.back());
  let ticks = 0, forks = 0;
  for (; ticks < TICKS; ticks++) {
    if (await ev(() => window.table.choosing())) { forks++; await ev(() => window.table.choose(0)); continue; }
    await ev(() => window.table.tick());
  }
  const depth = (await ev(() => window.table.state())).length;
  await layoutRight();
  // The report of the walks, and the end.
  const finish = async () => {
    console.log(`names: ${dataOpens} cards opened by a name, ${inCard} names followed in their own card ` +
                `(${[...followed].map(([k, n]) => k + " " + n).join(", ")}), ${usesOpened} uses opened from a field, ${fieldMoves} field moves, ${byArrows} names reached by the arrows and followed; ` +
                `${nameChecks} cards checked for their ${namesSeen} names and the ${stopsSeen} links the arrows stop at, ${greySeen} grey lines, ${bandChecks} for their band, post-it and width (${notesSeen} post-its, ${notesLong} longer than they show)`);
    console.log(`cards beside: ${turns} moves from a card to the one beside it (${[...turnSorts].map(([k, n]) => k + " " + n).join(", ")}; ${turnChoices} choices of a method, ` +
                `${turnBack} to a card open already, ${turnClosed} with cards opened from the one left, ${turnPlaces} in a pile of its own), ${turnEnds} ends`);
    console.log(`comments: ${all.lines} lines in ${all.functions} bodies, all with a line of code; ` +
                `${bubbleChecks} cards checked for marks and bubbles`);
    console.log(`${moves} random moves (${outs} out, ${closes} of them by the cross; ${rights} out after the last step; ` +
                `${focuses} cards brought to the front (${clicksByMouse} clicks by the mouse, ${clicksByPage} by the page), ${branches} cards opened beside another path, ${closesOther} other cards closed), undone and replayed; ` +
                `${drags} cards moved (${singleBacks} out and back, ${wholeBacks} piles back), ${putBacks} let go on the pile they came out of, ${refused} on another, ` +
                `${tidies} times one pile; ${widthChecks} drags with every card as wide as it was; ${ticks} automatic steps, ${forks} choices; ` +
                `depth at the end ${depth}, deepest ${deepest}; failures ${failures}; page errors ${errors.length}`);
    if (starts.length) console.log(`starting cards: ${starts.join("; ")}`);
    if (lacking.length) console.log(`not judged, this project has none: ${lacking.join("; ")}`);
    if (errors.length) console.error(errors.slice(0, 3));
    await browser.close();
    process.exit(failures || errors.length ? 1 : 0);
  };
  if (!SCENES) return finish();

  // The search of a name.
  const searchScene = async () => {
    await page.reload();
    await ready();
    // Every thing that can be found has a way; every card of a way is opened from
    // the one before it, as the model says; and no call makes a way shorter.
    const facts = await ev(() => {
      const m = window.table, M = ARIANE_EMBEDDED_MODEL;
      const things = m.findable(), F = M && M.functions, starts = F && (M.source.entries || [M.source.entry]), calls = F && F.map((f) => f.s.filter((s) => s.t !== undefined));
      const bad = { none: [], ends: [], hop: [], longer: [] }, size = new Map(), byClass = [], chosen = [];
      const other = new Set();                     // the functions whose way takes a method that the class known does not run, or a name
      let hops = 0, longest = 0, edges = 0;
      things.forEach((x, i) => {
        const w = m.way(i);
        if (!w) { bad.none.push(x.name); return; }
        longest = Math.max(longest, w.length);
        if (w[0][2] !== null || !(F ? starts.includes(w[0][4]) : w[0][0] === m.state()[0].fn) || w[w.length - 1][0] !== x.card) bad.ends.push(x.name);
        for (let j = 1; j < w.length; j++) {
          const [, sort, by, k, u] = w[j], [, before, , , p] = w[j - 1];
          hops++;
          if (by === null) { byClass.push(i); if (sort !== "classe" || before !== "fonction") bad.hop.push(x.name); }
          else if (by === "step" && F) {
            const s = before === "fonction" && calls[p][k];
            if (!s || ![].concat(s.t).includes(u)) bad.hop.push(x.name);
            else if (Array.isArray(s.t)) chosen.push(i);
          }
        }
        if (x.key === null && /^(fonction|module|page)\b/.test(x.sort)) size.set(w[w.length - 1][4], w.length);
        if (x.key === null && w.some((c, j) => c[5] || (j && c[2] !== "step"))) other.add(w[w.length - 1][4]);
      });
      if (F) F.forEach((f, u) => {
        if (f.o || other.has(u)) return;
        for (const s of calls[u]) {
          const t = [].concat(s.t).map((v) => size.get(v) <= size.get(u) + 1);
          edges++;
          // A virtual call on the object itself runs one method when its class is known.
          // Such a method has no other way: the way to it is not compared.
          if (!(Array.isArray(s.t) && s.s ? t.some(Boolean) : t.every(Boolean))) bad.longer.push(f.q + ":" + s.l);
        }
      });
      return { starts: F ? starts.map((u) => F[u].q) : [m.state()[0].fn], things, bad, hops, longest, edges, others: other.size, byClass: byClass.slice(0, 400), chosen: chosen.slice(0, 400) };
    });
    const { things, bad, starts } = facts;
    check(things.length > 0 && bad.none.length === 0, `every name has a way from the entry (${bad.none.length} have none: ${bad.none.slice(0, 5)})`);
    check(bad.ends.length === 0, `a way goes from the entry to the card of the name (${bad.ends.slice(0, 5)})`);
    check(bad.hop.length === 0, `each card of a way opened from the one before it (${bad.hop.length}: ${bad.hop.slice(0, 5)})`);
    check(bad.longer.length === 0, `no call makes a way shorter (${bad.longer.length}: ${bad.longer.slice(0, 5)})`);

    // Names of every sort taken, as a click on the name found does, over cards left open.
    const sorts = new Map();
    things.forEach((x, i) => { const s = x.sort.split(/ : | de /)[0] + (x.off ? " hors" : ""); if (!sorts.has(s)) sorts.set(s, []); sorts.get(s).push(i); });
    const some = (l) => l[Math.floor(random() * l.length)];
    const taken = [];
    for (const l of sorts.values()) for (let k = 0; k < 3; k++) taken.push(some(l));
    for (const l of [facts.byClass, facts.chosen]) if (l.length) for (let k = 0; k < 4; k++) taken.push(some(l));
    let opened = 0, again = 0;
    for (let n = 0; n < taken.length; n++) {
      const i = taken[n], x = things[i], what = `${x.name} (${x.sort}) taken`;
      if (n % 6 === 0) while ((await ev(() => window.table.time())).now > 0) await ev(() => window.table.back());
      const way = await ev((i) => window.table.way(i), i), a = await R(), T0 = await tree();
      await ev((i) => window.table.goTo(i), i);
      const b = await R(), T1 = await tree();
      check(b.sig === a.sig ? b.t === a.t : b.t === a.t + 1, `${what}: one move (${a.t} -> ${b.t})`);
      check(b.st.length === way.length && way.every(([fn, , by, k], j) => b.st[j].fn === fn && (j === 0 || (by === null ? b.st[j].via === -1 : String(b.st[j].via) === String(k)))),
            `${what}: the cards of its way (${b.st.map((f) => f.fn)}; ${way.map((w) => w[0])})`);
      check(T0.frames.every((f, j) => T1.frames[j].fn === f.fn && T1.frames[j].parent === f.parent), `${what}: the cards open stay open`);
      check(new Set(T1.frames.map((f) => [f.parent, f.via, f.unit].join())).size === T1.frames.length, `${what}: no card opened twice from the same place`);
      if (x.key || way[way.length - 1][2] !== "step") if (way.length > 1) check(b.rd.line === x.l, `${what}: read at its definition (l. ${b.rd.line}, ${x.l})`);
      await layoutRight();
      if (n % 5 === 0) { await namesRight(); await bandRight(); }
      opened += T1.frames.length - T0.frames.length;
      const c = await ev((i) => { window.table.goTo(i); return [window.table.signature(), window.table.time().now]; }, i);
      check(c[0] === b.sig && c[1] === b.t, `${what} again: nothing moves`);
      if (b.t > a.t) {
        await ev(() => window.table.back());
        check((await sig()) === a.sig, `${what}: undone at once`);
        await ev(() => window.table.forward());
        check((await sig()) === b.sig, `${what}: and done again`);
      }
      if (way[way.length - 1][2] === null && way.length > 1) {     // the class of a method: Escape, back to the method as it was
        await page.keyboard.press("Escape");
        const d = await R(), T2 = await tree();
        check(d.st.length === way.length - 1 && T2.frames[T2.front].cursor === T1.frames[T1.frames[T1.front].parent].cursor && !d.st[d.st.length - 1].done,
              `${what}: Escape, back to the method, as it was`);
      }
      again++;
    }

    // By the keys. While it is open, the letters are typed and the arrows choose: the card, the walk and the time stay.
    await page.reload();
    await ready();
    const S = () => ev(() => { const s = window.table.search(); return s && Object.assign(s, { rows: [...document.querySelectorAll("#search li b")].map((b) => b.textContent),
      selected: [...document.querySelectorAll("#search li")].findIndex((l) => l.classList.contains("selected")),
      typing: document.activeElement === document.querySelector("#search input") }); });
    const cardsOf = (name) => things.filter((x) => x.name === name).map((x) => x.card);      // of a field or a constant, the one that declares it
    // A name without its class, or its folder: the file of a module is its name.
    const files = new Set(things.filter((x) => /^(module|page)\b/.test(x.sort)).map((x) => x.name.toLowerCase()));
    const sep = (await ev(() => window.table.model().language)) === "typescript" ? "." : "::";
    const ownOf = (name) => name.split(files.has(name.toLowerCase()) ? "/" : sep).pop();
    const held = (name, text) => text.toLowerCase().split(" ").filter(Boolean).every((w) => name.toLowerCase().includes(w));
    const rankOf = (name, w) => { const l = name.toLowerCase(), own = ownOf(l); return own === w || l === w ? 0 : own.startsWith(w) ? 1 : own.includes(w) ? 2 : 3; };
    // A word that the names of this project share, held by several that are not the entry.
    const words = new Map();
    for (const x of things) for (const w of new Set(ownOf(x.name).split(/[_.]|(?<=[a-z])(?=[A-Z])/).map((t) => t.toLowerCase()))) if (/^[a-z]{4,}$/.test(w)) words.set(w, (words.get(w) || 0) + 1);
    const [word] = [...words].sort((p, q) => q[1] - p[1])[0];
    const a = await R();
    await page.keyboard.press("/");
    let s = await S();
    check(!!s && s.typing && s.rows.length === 0, "/: the search open, ready to be typed in, no name listed");
    await page.keyboard.type("r b");
    s = await S();
    check(s && (await ev(() => window.table.bubbles())) && (await sig()) === a.sig, "the letters typed are not commands");
    for (let k = 0; k < 5; k++) {
      const own = ownOf(some(things).name), at = Math.floor(random() * Math.max(1, own.length - 3));
      const text = k === 0 ? own : k === 1 ? own.slice(0, 3) + " " + own.slice(-3) : own.slice(at, at + 3 + Math.floor(random() * 3)).toUpperCase();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(text);
      s = await S();
      const want = things.filter((x) => held(x.name, text)), count = /^(\d+) nom/.exec(s.note);
      check((want.length ? count && Number(count[1]) === want.length : s.note.startsWith("Aucun nom")) && s.rows.length === Math.min(want.length, 60),
            `« ${text} »: ${want.length} names hold it (${s.note})`);
      check(s.rows.every((r) => held(r, text)), `« ${text} »: every name listed holds it`);
      if (!text.includes(" ")) {
        const rk = s.rows.map((r) => rankOf(r, text.toLowerCase())), best = want.map((x) => rankOf(x.name, text.toLowerCase())).sort((p, q) => p - q);
        check(rk.join() === best.slice(0, rk.length).join(), `« ${text} »: the names that are it, then those that begin with it, then the others (${rk.slice(0, 8)})`);
      }
    }
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(word);
    s = await S();
    check(s.rows.length > 2 && s.selected === 0, `« ${word} »: names, the first selected (${s.rows.length})`);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    s = await S();
    let b = await R();
    check(s.selected === 1 && s.at === 1 && b.rd.line === a.rd.line && b.t === a.t && b.sig === a.sig, `down, down, up: the second name, the card unmoved (${s.selected})`);
    check(starts.includes(s.path.split(" › ")[0]) && cardsOf(s.rows[1]).includes(s.path.split(" › ").pop()), `its way written below (${s.path})`);
    await page.keyboard.press("Escape");
    b = await R();
    check((await S()) === null && b.sig === a.sig && b.t === a.t, "Escape: the search closed, and only it");
    // The button, the same names, Enter: the way written, opened in one move.
    await rest();
    await page.click("#find");
    await page.keyboard.type(word);
    await page.keyboard.press("ArrowDown");
    let path = (await S()).path.split(" › ");
    while (path.length === 1) {                      // not the entry, already at the front
      await page.keyboard.press("ArrowDown");
      path = (await S()).path.split(" › ");
    }
    await page.keyboard.press("Enter");
    await settled();
    b = await R();
    check((await S()) === null && b.t === a.t + 1 && b.st.map((f) => f.fn).join() === path.join(), `Enter: its way opened in one move (${b.st.map((f) => f.fn)}; ${path}; ${a.t} -> ${b.t})`);
    await layoutRight();
    b = await press("Control+z");
    check(b.sig === a.sig, "Ctrl+Z: undone at once");
    // A name taken by a click; no name found, Enter does nothing; a press elsewhere closes the search.
    await page.keyboard.press("/");
    await page.keyboard.type(word);
    const row = await ev(() => {                     // one below the first, not the entry
      const l = [...document.querySelectorAll("#search li")].slice(2).find((x) => x.querySelector(".cards").textContent !== "1 carte");
      l.scrollIntoView({ block: "nearest" });
      const r = l.getBoundingClientRect();
      return { x: r.left + 20, y: r.top + 8, name: l.querySelector("b").textContent };
    });
    await page.mouse.click(row.x, row.y);
    b = await R();
    check((await S()) === null && cardsOf(row.name).includes(b.st[b.st.length - 1].fn) && b.t === a.t + 1, `a click on a name: ${row.name} (${b.st[b.st.length - 1].fn})`);
    await settled();
    await page.keyboard.press("/");
    await page.keyboard.type("zzz no such name");
    await page.keyboard.press("Enter");
    s = await S();
    const c = await R();
    check(!!s && s.note.startsWith("Aucun nom") && c.sig === b.sig, `no name found: said, and Enter does nothing (${s && s.note})`);
    await page.mouse.click(3, 3);
    check((await S()) === null && (await sig()) === b.sig, "a press elsewhere: the search closed, and only it");
    check(errors.length === 0, "no page error");
    console.log(`search: ${things.length} names, each with its way (${facts.hops} cards opened from the one before, ${facts.longest} cards at most, ` +
                `${facts.edges} calls that make none shorter, ${facts.others} cards by a method that the class known does not run); ${again} taken (${sorts.size} sorts), ${opened} cards opened`);
  };
  if (runs("search")) await searchScene();
  if (PART === "search") return finish();

  // From a card to the one beside it.
  const besideScene = async () => {
    await page.reload();
    await ready();
    const none = await arrows(), e0 = await R();
    check(none[1] === null && none[-1] === null, "the entry has no arrow");
    check(!(await turnRight(1, byKey, "by the key")) && !(await turnRight(-1, byKey, "by the key")) && (await sig()) === e0.sig, "the entry has no card beside");
    // Cards of every sort, opened by the search, from calls with several beside them, with a virtual one next, from names;
    // then, from the card of a class, the class of a field, and the functions that use a field.
    const facts = await ev(() => {
      const M = ARIANE_EMBEDDED_MODEL, F = M.functions, C = M.classes, FD = M.fields, m = window.table, things = m.findable();
      const calls = F.map((f) => f.s.filter((s) => s.t !== undefined)), out = { calls: [], virtual: [], names: [], types: [], uses: [] };
      const hasCard = (i) => FD[i].a && FD[i].y !== undefined && C[FD[i].y].x;
      things.forEach((x, i) => {
        if (x.key !== null && !x.key.startsWith("0:")) return;
        if (x.key !== null) {
          const fd = FD[Number(x.key.slice(2))], w = fd.w || [], r = fd.r || [];
          if (fd.a && w.length + r.length >= 3 && w.length + r.length <= 10 && w.some((u) => r.includes(u))) out.uses.push(i);
          return;
        }
        const w = m.way(i), last = w && w[w.length - 1], p = w && w.length > 1 && w[w.length - 2][4];
        if (/^(classe|interface)$/.test(x.sort) && last) {
          const c = C[last[4] - F.length];
          if (c && (c.d || []).filter(hasCard).length >= 2) out.types.push([i, (c.d || []).filter((k) => FD[k].a).findIndex(hasCard)]);
        }
        if (!p) return;
        if (last[2] === "name") out.names.push(i);
        if (last[2] !== "step" || last[5]) return;
        const n = calls[p].length, next = calls[p][last[3] + 1];
        if (n >= 4 && n <= 20) out.calls.push(i);
        if (next && Array.isArray(next.t) && !next.s) out.virtual.push(i);
      });
      return out;
    });
    const some = (l) => l[Math.floor(random() * l.length)];
    const fresh = async (i) => {
      while ((await ev(() => window.table.time())).now > 0) await ev(() => window.table.back());
      await ev((i) => window.table.goTo(i), i);
    };
    // Up to the first, down to the last, and up again to where it was: every card beside, once each.
    const along = async (cap) => {
      const a = await R(), t0 = turns, stop = await byAStop();
      let up = 0, down = 0, back = 0;
      while (up < cap && await turnRight(-1, byKey, "by the key")) up++;
      await layoutRight();
      while (down < up + cap && await turnRight(1, byKey, "by the key")) down++;
      await layoutRight();
      while (back < down - up && await turnRight(-1, byKey, "by the key")) back++;
      const b = await R(), f = a.st[a.st.length - 1], g = b.st[b.st.length - 1];
      check((!stop || g.via === f.via) && b.st.length === a.st.length, `up, down and back: the same place in ${a.st[a.st.length - 2].fn} (${f.via}, ${g.via})`);
      await bandRight();
      return turns - t0;
    };
    const walked = { calls: 0, virtual: 0, names: 0, types: 0, uses: 0 };
    for (const [sort, n, cap] of [["calls", 4, 20], ["virtual", 2, 3], ["names", 4, 6]]) {
      has(facts[sort].length > 0, `cards to start from: ${sort}`);
      for (let k = 0; k < n && facts[sort].length; k++) { await fresh(some(facts[sort])); walked[sort] += await along(cap); }
    }
    for (let k = 0; k < 2 && facts.types.length; k++) {      // the class of a field, from the card of a class
      const [i, step] = some(facts.types);
      await fresh(i);
      await ev((k) => { const m = window.table; for (let g = 0; g < 2000 && m.state().pop().cursor > 0; g++) m.step(-1); for (let g = 0; g < 2000 && m.state().pop().cursor < k; g++) m.step(1); m.enter(); }, step);
      walked.types += await along(5);
    }
    for (let k = 0; k < 3 && facts.uses.length; k++) {       // a function that uses a field, from the card of its class
      await fresh(some(facts.uses));
      const n = await ev(() => { const l = window.table.links(), j = l.findIndex((x) => x.what === "writer"); return window.table.link(j) ? l.filter((x) => x.what === "writer" || x.what === "reader").length : 0; });
      const m = await along(12);
      check(n > 0 && m >= n - 1, `every function that uses the field, one after the other (${m} moves for ${n})`);
      walked.uses += m;
    }
    check(walked.calls > 20 && walked.names > 0 && (walked.uses > 0 || !facts.uses.length) && (turnChoices > 0 || !facts.virtual.length), `cards beside of every sort (${JSON.stringify(walked)}, ${turnChoices} choices)`);

    // The arrows by the mouse, in a window too small for the whole card: in sight, and two clicks at once are two cards.
    const size = page.viewportSize();
    await page.setViewportSize({ width: 1280, height: 560 });
    const all = (await ev((l) => l.filter((i) => { const w = window.table.way(i), M = ARIANE_EMBEDDED_MODEL;
      const ss = M.functions[w[w.length - 2][4]].s.filter((s) => s.t !== undefined), k = w[w.length - 1][3];
      return k > 0 && k + 2 < ss.length && ss.slice(k - 1, k + 3).every((s) => !Array.isArray(s.t)); }), facts.calls));
    // For the two clicks, that card and the next both longer than the window: their arrows are at one place.
    const tall = await ev((l) => l.filter((i) => { const w = window.table.way(i), F = ARIANE_EMBEDDED_MODEL.functions, k = w[w.length - 1][3];
      return F[w[w.length - 2][4]].s.filter((s) => s.t !== undefined).slice(k, k + 2).every((s) => F[s.t].e - F[s.t].l > 50); }), all);
    const middle = tall.length ? tall : all;
    has(middle.length > 0, "a call with two after it and one before");
    if (middle.length) {
      await fresh(some(middle));
      const arrowAt = (s) => ev((s) => {
        const x = document.querySelector("#pile .card.top .beside." + s), r = x.getBoundingClientRect(), y = r.top + r.height / 2;
        const at = document.elementFromPoint(r.left + 60, y);
        return { x: r.left + 60, y, seen: !!at && at.closest(".beside") === x && r.bottom <= innerHeight };
      }, s);
      const byMouse = (s) => async () => {
        await rest();
        await settled();
        const p = await arrowAt(s);
        check(p.seen, `the arrow ${s} in sight in the window (${Math.round(p.y)})`);
        await page.mouse.click(p.x, p.y);
      };
      await turnRight(1, byMouse("after"), "by the mouse");
      await turnRight(-1, byMouse("before"), "by the mouse");
      await rest();
      await settled();
      const a = await R(), p = await arrowAt("after");
      let b = await press("Shift+ArrowDown");              // where the arrow of the next card is, seen beforehand
      await settled();
      const p1 = await arrowAt("after"), twice = has(p.seen && p1.seen && Math.abs(p1.y - p.y) < 6, "two long functions called one after the other, their arrows at one place");
      await press("Control+z");
      await rest();
      await settled();
      if (twice) {
        await page.mouse.click(p.x, p.y);
        const seen = await arrowAt("after");
        check(Math.abs(seen.y - p.y) < 6 && seen.seen, `the card beside is at its place at once (its arrow at ${Math.round(p.y)}, ${Math.round(seen.y)})`);
        await page.mouse.click(p.x, p.y);
        b = await R();
        check(b.t === a.t + 2 && b.st[b.st.length - 1].via === a.st[a.st.length - 1].via + 2, `two clicks on the arrow, at once: two cards further (${a.st[a.st.length - 1].via} -> ${b.st[b.st.length - 1].via})`);
        b = await press("Control+z");
        b = await press("Control+z");
        check(b.sig === a.sig && b.t === a.t, "Ctrl+Z twice: back to the first card");
      }
      await layoutRight();
      // The card out of its pile, let go apart: the one beside takes its place there; undone, the first card again there.
      await page.setViewportSize({ width: 2000, height: 1100 });
      await settled();
      const T = await tree();
      check(await dragBand(band(T.front), 700, 60, false), "the card at the front dragged out of its pile");
      const P0 = await piles(), n0 = turnPlaces;
      await turnRight(1, byKey, "by the key");
      check(turnPlaces === n0 + 1 && (await piles()).length === P0.length, "out of its pile: the card beside in the same place");
      await layoutRight();
      await press("Control+z");
      const P1 = await piles();
      check(P1.map((q) => [q.id, q.left, q.top, q.cards]).join() === P0.map((q) => [q.id, q.left, q.top, q.cards]).join(), "Ctrl+Z: the first card where it was let go");
      await turnRight(1, byKey, "by the key");
      const home = P0.find((q) => q.id === P0.find((x) => x.cards.includes(T.front)).home), over = home.cards[home.cards.length - 1];
      await dragOnto(band(T.front), titleOf(over), false, true);
      check((await piles()).length === P0.length - 1, "the card beside put back in the pile the first came out of");
      await layoutRight();
      // A card opened from the front, the front clicked: the card beside closes both.
      let c = await press("Enter");
      if (c.choosing) c = await press("1");
      if (c.st.length === a.st.length + 1) {
        await clickCard((await tree()).frames[(await tree()).front].parent);
        const n1 = turnClosed;
        await turnRight(-1, byKey, "by the key");
        check(turnClosed === n1 + 1, "the card opened from the one left closed with it");
      }
      // Two cards beside, both open: from the second, the one before is the first, brought back, and the second closed.
      const T2 = await tree(), first = T2.front, n2 = turnBack;
      await clickCard(T2.frames[first].parent);
      await page.keyboard.press("Shift+ArrowRight");
      c = await press("Enter");
      if (c.choosing) c = await press("1");
      check((await tree()).frames.length === T2.frames.length + 1, "two cards opened from the same one");
      await settled();
      await turnRight(-1, byKey, "by the key");
      check(turnBack === n2 + 1 && (await tree()).front === first, "the card before, open already: brought back, not opened twice");
      await layoutRight();
      await page.keyboard.press("r");
    }
    await page.setViewportSize(size);
    await settled();
    check(errors.length === 0, "no page error");
    for (const [k, n] of Object.entries(walked)) has(n > 0, `cards beside, opened by ${k}`);
    console.log(`cards beside, by the keys: ${JSON.stringify(walked)}`);
  };
  if (runs("beside")) await besideScene();
  if (PART === "beside") return finish();

  const notesScene = async () => {
    // The comments laid out, every one of the model: each word, in order; a paragraph
    // begins after an empty line, an item and a tag on a line of their own; a line
    // aligned by spaces is kept as written; no sentence is cut where the source cut it.
    {
      const l = await ev(() => window.table.said().map((c) => [c, window.table.layout(c)]));
      const bad = { words: [], start: [], aligned: [], cut: [] };
      let cuts = 0;
      for (const [c, blocks] of l) {
        const ls = c.split("\n"), all = blocks.map((b) => b.text), code = blocks.filter((b) => b.kind === "code").flatMap((b) => b.text.split("\n")).map((t) => t.trim());
        if (words(c) !== words(all.join("\n"))) bad.words.push(c);
        const starts = blocks.flatMap((b) => (b.kind === "code" ? b.text.split("\n") : [b.text])).map(words);
        ls.forEach((t, i) => {
          const s = t.trim(), p = i ? ls[i - 1].trim() : "", starred = /^(?:[-*] |\d+\. |@param|@return|@brief)/, shaped = /\S(?:\t| {3,})\S|^(?:\t| {3,})|[;{}]$/;
          if (s && (!p || starred.test(s)) && !starts.some((x) => x.startsWith(words(s)))) bad.start.push(s);
          if (/\S {4,}\S/.test(s) && !/^[@\\]/.test(s) && !code.includes(s)) bad.aligned.push(s);
          if (/[a-z,]$/.test(p) && p.split(/\s+/).length > 3 && /^[a-z]+ [a-z]/.test(s) && !shaped.test(t) && !shaped.test(ls[i - 1])) {
            cuts++;
            if (blocks.some((b) => b.kind !== "code" && b.text.startsWith(s)) && !blocks.some((b) => words(b.text).includes(words(p.slice(-12) + " " + s.slice(0, 12))))) bad.cut.push(p.slice(-30) + " / " + s.slice(0, 30));
          }
        });
      }
      check(bad.words.length === 0, `comments laid out: every word, in order (${bad.words.length} not: ${bad.words.slice(0, 2)})`);
      check(bad.start.length === 0, `comments laid out: a paragraph, an item, a tag on a line of its own (${bad.start.length} not: ${bad.start.slice(0, 3)})`);
      check(bad.aligned.length === 0, `comments laid out: an aligned line as it is written (${bad.aligned.length} not: ${bad.aligned.slice(0, 3)})`);
      if (has(cuts > 0, "a comment whose sentences go from a line to the next")) check(bad.cut.length === 0, `comments laid out: no sentence cut where the source cut it (${bad.cut.length} of ${cuts}: ${bad.cut.slice(0, 3)})`);
      console.log(`comments laid out: ${l.length}, ${cuts} cuts in the middle of a sentence joined`);
    }
    // A long comment, on a narrow card: its first lines, and the words that say there are more; unfolded by a click,
    // it stays so while the card is read, and folds again; the walk and the time as they were.
    {
      const v = page.viewportSize();
      await page.reload();
      await ready();
      const long = await ev(() => { const l = window.table.findable(), m = window.table, M = ARIANE_EMBEDDED_MODEL;
        return l.findIndex((x, i) => { if (x.key !== null || !x.sort.startsWith("fonction")) return false; const w = m.way(i), f = M.functions[w[w.length - 1][4]]; return w.length > 1 && f.c && f.c.length > 900 && m.layout(f.c).some((b) => b.kind !== "code" && b.text.length > 240) && f.s.filter((s) => s.t !== undefined).length > 2; }); });
      if (has(long >= 0, "a function with a long comment and several calls")) {
        await page.setViewportSize({ width: 700, height: 900 });
        await ev((i) => window.table.goTo(i), long);
        await settled();
        await rest();
        const note = async () => { await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return (await ev(() => window.table.band())).note; };
        const a = await R(), n0 = await note();
        check(n0.more === "▾ tout le commentaire" && !n0.open && n0.hidden > 0, `a long comment: its first lines, and the words that say there are more (${n0.more}, ${n0.lines.toFixed(1)} lines)`);
        await page.click("#pile .card.top .postit .more");
        const n1 = await note();
        check(n1.open && n1.more === "▴ réduire" && n1.hidden < n0.hidden && n1.share <= 0.51, `unfolded by a click: more of it (${n0.hidden} -> ${n1.hidden} px hidden)`);
        const m = await press("Shift+ArrowRight"), n2 = await note();
        check(m.t === a.t + 1 && n2.open, "it stays unfolded while the card is read");
        await press("Control+z");
        await page.click("#pile .card.top .postit .more");
        const n3 = await note(), b = await R();
        check(!n3.open && n3.hidden === n0.hidden && b.sig === a.sig && b.t === a.t, "folded again; the walk and the time as they were");
        await page.setViewportSize({ width: 1800, height: 900 });
        await settled();
        const n4 = await note();
        check(n4.lines < n0.lines, `on a wider card, fewer lines (${n0.lines.toFixed(1)} -> ${n4.lines.toFixed(1)})`);
        await page.setViewportSize(v);
      }
      await page.reload();
      await ready();
    }

    // A function with two comments: the one of the text shown, and the one of another
    // declaration, both in the post-it. They are two: none holds every word of the other,
    // none is a title of less than three words; and the other is not in the text shown.
    {
      const two = await ev(() => { const M = ARIANE_EMBEDDED_MODEL; return [M.functions, M.classes, M.variables, M.typedefs, M.enums]
        .flat().filter((r) => r.c2).map((r) => ({ q: r.q, c: r.c, other: r.c2[0], file: M.files[r.c2[1]], line: r.c2[2], own: M.files[r.f], l: r.l, e: r.e })); });
      const w = (t) => t.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [], real = (t) => (t.match(/[A-Za-z]{2,}/g) || []).length >= 3;
      const holds = (t, s) => { let i = 0; const ws = w(s); for (const x of w(t)) if (i < ws.length && x === ws[i]) i++; return i === ws.length; };
      const bad = two.filter((x) => !real(x.c) || !real(x.other) || holds(x.c, x.other) || holds(x.other, x.c) || !x.file || !(x.line > 0) || (x.file === x.own && x.line >= x.l && x.line <= x.e));
      check(bad.length === 0, `two comments only when each says something of its own (${bad.length} of ${two.length} not: ${bad.slice(0, 3).map((x) => x.q)})`);
      const i = await ev(() => { const M = ARIANE_EMBEDDED_MODEL, m = window.table, l = m.findable();
        return l.findIndex((x, k) => { if (x.key !== null || !x.sort.startsWith("fonction")) return false; const way = m.way(k); return way.length > 1 && !!(M.functions[way[way.length - 1][4]] || {}).c2; }); });
      if (has(i >= 0, "a function with two comments")) {
        await ev((k) => window.table.goTo(k), i);
        await settled();
        const b = await ev(() => window.table.band());
        const at = await ev(() => { const t = document.querySelector("#pile .card.top .postit .text"), f = t && t.querySelector(".from"); return f ? { n: [...t.children].indexOf(f), title: f.title, all: t.children.length } : null; });
        check(b.other && words(b.postit) === words(said(b)), `the two comments, the one of the text shown first (${b.name})`);
        check(at && at.n > 0 && at.n < at.all - 1 && at.title === b.other.path, "between them, the file and the line of the other one");
      }
      console.log(`two comments: ${two.length}`);
      await page.reload();
      await ready();
    }
  };
  if (runs("notes")) await notesScene();
  if (PART === "notes") return finish();

  const drawScene = async () => {
    const crypto = require("crypto"), sha = (t) => crypto.createHash("sha256").update(t).digest("hex"), order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    let turn = 12345;
    const any = (n) => { turn = (Math.imul(turn, 1103515245) + 12345) >>> 0; return Math.floor(turn / 4294967296 * n); };
    for (const of of ["fonctions", "lignes"]) {
      await ev(async () => { await window.table.noted(); await ArianeNotes.store.forget(document.querySelector("#project").textContent); });      // what the first reading said would count in the second
      await page.reload();
      await ready();
      await ev(() => window.table.noted());
      const { all, pop } = await ev(() => ({ all: ARIANE_EMBEDDED_MODEL.functions.filter((f) => !f.o && (!f.m || (f.m === 1 && f.s.length))).map((f) => f.u), pop: window.table.population() }));
      check(all.length > 0 && pop.length === all.length && pop.map((f) => f.id).sort(order).join("\n") === all.slice().sort(order).join("\n"), `drawn from every function reached, and no other (${pop.length}, ${all.length})`);
      const n = Math.min(30, pop.length), uid = await ev((a) => window.table.draw(a), { of, n });
      await ev(() => window.table.noted());
      const now = async () => (await ev(() => window.table.draws())).list.find((d) => d.uid === uid), d = await now();
      let want;
      if (of === "fonctions") want = pop.map((f) => [sha(d.seed + d.commit + f.id), f.id]).sort((a, b) => order(a[0], b[0])).slice(0, n).map((x) => x[1]);
      else {
        const lines = pop.slice().sort((a, b) => order(a.id, b.id)).flatMap((f) => Array(f.lines).fill(f.id));
        want = Array.from({ length: n }, (_, j) => lines[Number(BigInt("0x" + sha(d.seed + d.commit + (j + 1)).slice(0, 16)) % BigInt(lines.length))]);
      }
      check(d.drawn.map((f) => f.id).join("\n") === [...new Set(want)].join("\n") && d.drawn.every((f) => f.times === want.filter((x) => x === f.id).length), `${of}: those that the seed gives, in its order`);
      await page.keyboard.press("Escape");
      const told = [];
      for (let i = 0; i < d.drawn.length; i++) {
        await page.keyboard.press("n");
        const at = await ev(() => { const S = window.table.state(), m = window.table; return { u: S[S.length - 1].unit, id: m.ids()[S[S.length - 1].unit], way: S.map((f) => f.unit).join(), header: document.querySelector("#draw").textContent }; });
        const way = await ev((u) => { const m = window.table, i = m.findable().findIndex((x, k) => { if (!/^(fonction|module)\b/.test(x.sort) || x.key !== null) return false; const w = m.way(k); return w && w[w.length - 1][4] === u; }); return i < 0 ? null : m.way(i).map((c) => c[4]).join(); }, at.u);
        check(way === at.way || (await ev(() => window.table.state().length)) === 1, `${of}, N: by the way of the search (${at.way}, ${way})`);
        check(at.id === d.drawn[i].id && at.header === `Tirage : ${i + 1} sur ${d.drawn.length}`, `${of}, N: the ${i + 1}th (${at.id}, ${at.header})`);
        const kind = any(10), says = kind === 0 ? null : kind < 3 ? "pas compris" : "compris", remarks = says && any(4) === 0 ? [1 + any(3)] : [];
        for (const k of [...remarks, says === null ? 6 : says === "compris" ? 4 : 5]) { await page.keyboard.press("c"); await page.keyboard.press("Digit" + k); }
        told.push({ says, marks: says ? { commentaire: +remarks.includes(1), code: +remarks.includes(2), conforme: remarks.includes(3) ? 1 : says === "compris" ? 0 : null, "défaut": remarks.includes(3) || says === "pas compris" ? null : 0 } : { commentaire: null, code: null, conforme: null, "défaut": null } });
      }
      const end = await now();
      end.drawn.forEach((f, i) => check(f.says === told[i].says && f.state === (told[i].says ? "lue" : "passée") && JSON.stringify(f.marks) === JSON.stringify(told[i].marks), `${of}: what was said of ${f.q} (${JSON.stringify([f.state, f.marks])}, not ${JSON.stringify(told[i])})`));
      await page.keyboard.press("n");
      const text = await page.textContent("#panel .balance"), sum = (k) => told.reduce((s, t, i) => s + (t.marks[k] === 1 ? end.drawn[i].times : 0), 0);
      check(text.includes(`${told.filter((t) => t.says).length} lue`) && [...await page.$$eval("#panel .balance tr", (l) => l.map((r) => [...r.cells].map((c) => c.textContent)))].every((r, i) => r[1].startsWith(sum(["commentaire", "code", "conforme", "défaut"][i]) + " sur " + n)), `${of}: the balance counts what was said (${text.slice(0, 600)})`);
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/draw-" + of + ".png" });
      await page.click('#panel button:has-text("Clore")');
      check((await now()).closed && await page.isHidden("#draw"), `${of}: closed`);
      await page.keyboard.press("Escape");
      console.log(`draw: ${d.drawn.length} functions for ${n} ${of} out of ${pop.length}, ${end.drawn.reduce((s, f) => s + f.lines, 0)} lines of code, read to the end`);
    }
  };
  if (runs("draw")) await drawScene();
  if (PART === "draw") return finish();

  // A card to start a scenario from, found from the entry: back to the start of
  // the walk, then down the calls in the order of the text (the first method at
  // a choice), at most `deep` cards (4, then 6, then 8), until found() holds for
  // the card at the front; with found null, up to the first virtual call, its
  // chooser closed, the cursor on it. A card of at most 100 lines first, as a scenario may go through
  // it line by line; then of 300; then any. None found: said, and false. A function entered once is not entered again as deep or
  // deeper, unless what is sought is a whole path: what is below it was seen.
  const seek = async (label, what, deeps, found, whole = false) => {
    for (const [most, deep] of [100, 300, 1e9].flatMap((n) => deeps.map((d) => [n, d]))) {
      // From a page loaded again: the trail, drawn at every move, holds this search
      // alone. The whole search in the page; found() is sent there as its text: it
      // names nothing of the judge.
      await page.reload();
      await ready();
      const hit = await ev(([deep, text, most, whole]) => {
        const m = window.table, found = text && (0, eval)("(" + text + ")");
        const small = () => document.querySelectorAll("#pile .card.top:not(.leaving) pre .ln").length <= most;
        const F = window.ARIANE_EMBEDDED_MODEL && ARIANE_EMBEDDED_MODEL.functions, seen = new Map();
        const known = ({ unit, cursor }, depth) => {
          const s = !whole && F && F[unit] && F[unit].s.filter((x) => x.t !== undefined)[cursor], t = s && (Array.isArray(s.t) ? s.t[0] : s.t);
          if (!s || (Array.isArray(s.t) && !found)) return false;
          if (seen.has(t) && seen.get(t) <= depth) return true;
          seen.set(t, depth);
          return false;
        };
        for (let k = 0; k < 3000; k++) {
          if (found && small() && found()) return true;
          const st = m.state(), last = st[st.length - 1];
          if (st.length < deep && !last.done && !known(last, st.length) && m.enter()) continue;
          if (m.choosing()) {
            if (!found && small()) return true;
            m.choose(0);
            continue;
          }
          if (!m.next()) return false;
        }
        return false;
      }, [deep, found && String(found), most, whole]);
      if (!hit) continue;
      if (!found) await page.keyboard.press("Escape");
      const st = await ev(() => window.table.state());
      starts.push(`${label} from ${st[st.length - 1].fn} (${st.length} cards)`);
      return true;
    }
    has(false, `from the entry, ${what}`);
    return false;
  };
  const DEEP = [4, 6, 8];

  const tableScene = async () => {
    // The table, several paths. One pile first; down to a path of six cards whose
    // third has a call after the one that opened the fourth, then Escape: five
    // cards, one path.
    await page.keyboard.press("r");
    await settled();
    check((await piles()).length === 1, "R: one pile");
    const six = await seek("paths", "a path of six cards, the third with a call after the one that opened the fourth", [6], () => {
      if (window.table.state().length < 6) return false;
      const p = document.querySelector('#pile .card:not(.leaving)[data-at="2"] .progress'), m = p && /pas (\d+) sur (\d+)/.exec(p.textContent);
      return !!m && Number(m[1]) < Number(m[2]);
    }, true);
    if (six) {
      await rest();
      await page.keyboard.press("Escape");
      await settled();
      let T = await tree(), T1, P, g;
      const S0 = T.frames.map((f) => f.fn);
      const geometry = () => ev(() => window.table.geometry());
      const threadOf = (G) => G.map((c) => (c.thread === null ? "-" : c.thread)).join("");
      check(S0.length === 5 && T.front === 4 && T.frames.every((f, i) => f.parent === (i ? i - 1 : null)), `down to five cards, one path (${S0.length})`);
      await layoutRight();
      // Card 2 dragged: it goes alone, cards 3 and 4 stay in their pile, in their
      // order; every card as wide as it was, 120 columns of code.
      let sig0 = await sig();
      const W0 = await widths();
      check(await dragBand(band(2), 2000, 0), "the band of card 2 in sight");          // to the right end of the table
      P = await piles();
      check(P.length === 2 && P[0].cards.join() === "0,1,3,4" && P[1].cards.join() === "2" && (await sig()) === sig0,
            `card 2 dragged: alone, the others in their pile (${P.map((q) => q.cards.join(" "))})`);
      const W1 = await widths(), cols = (await ev(() => window.table.band())).columns;
      check(sameWidths(W0, W1) && Object.values(W1).every((x) => Math.abs(x - cols) <= 1 || x < cols),
            `card 2 dragged: every card as wide as it was, 120 columns at most (${showWidths(W0)} -> ${showWidths(W1)}, ${cols} px)`);
      await layoutRight();
      // Let go on the band of its pile: back at its place, between cards 1 and 3; then out again.
      check(await dragOnto(band(2), titleOf(4)) && goingBack(2, "card 2 on the band of its pile"), "card 2 on the band of its pile: going back");
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === "0,1,2,3,4" && (await sig()) === sig0, `card 2 put back: at its place (${P.map((q) => q.cards.join(" "))})`);
      check(sameWidths(W0, await widths()), "card 2 put back: every card as wide as it was");
      await layoutRight();
      check(await dragBand(band(2), 2000, 0) && !goingBack(2, "card 2 out again"), "the band of card 2 in sight again");
      // A click on card 2: at the front, nothing closed; the thread from card 2 back to the entry.
      await clickCard(2);
      T1 = await tree();
      g = await geometry();
      check(T1.front === 2 && T1.frames.length === 5, "a click on card 2: at the front, nothing closed");
      check(threadOf(g) === "210--", `the thread: card 2, then 1 and 0; cards 3 and 4 on another path (${threadOf(g)})`);
      await layoutRight();
      // Right, then Enter: a card opened from card 2, laid on it; cards 3 and 4 still open.
      const via3 = (await ev(() => window.table.tree())).frames[2].cursor;
      let opened = false;
      for (let k = 0; k < 40 && !opened; k++) {
        const a = await R();
        const b = await press("Shift+ArrowRight");
        if (b.rd.step === a.rd.step) break;
        if (b.rd.step === via3) continue;
        await page.keyboard.press("Enter");
        if (await ev(() => window.table.choosing())) await page.keyboard.press("1");
        opened = (await tree()).frames.length === 6;
      }
      await settled();
      T1 = await tree();
      P = await piles();
      check(opened && T1.front === 5 && T1.frames[5].parent === 2 && P[1].cards.join() === "2,5" && P[0].cards.join() === "0,1,3,4",
            `Enter from card 2: a card opened, laid on card 2; cards 3 and 4 still open (${P.map((q) => q.cards.join(" "))})`);
      await layoutRight();
      // A click on card 4: the thread from card 4 back to the entry, card 5 on another path.
      await clickCard(4);
      g = await geometry();
      check((await tree()).front === 4 && threadOf(g) === "43210-", `a click on card 4: its path (${threadOf(g)})`);
      await layoutRight();
      // Ctrl+Z, Ctrl+Shift+Z: the front back to card 5, and to card 4 again.
      sig0 = await sig();
      await page.keyboard.press("Control+z");
      check((await tree()).front === 5, "Ctrl+Z: card 5 at the front again");
      await page.keyboard.press("Control+Shift+Z");
      check((await sig()) === sig0 && (await tree()).front === 4, "Ctrl+Shift+Z: card 4 at the front again");
      await layoutRight();
      // Escape from card 4: closed; card 3 at the front, on the line of the call, walked; card 5 still open.
      const via4 = (await ev(() => window.table.state()))[4].via;
      const fn5 = (await tree()).frames[5].fn;
      await page.keyboard.press("Escape");
      await settled();
      T1 = await tree();
      const f3 = T1.frames[T1.front];
      check(T1.frames.length === 5 && T1.front === 3 && f3.fn === S0[3] && f3.cursor === via4 && f3.done
            && T1.frames[4].fn === fn5 && T1.frames[4].parent === 2,
            "Escape from card 4: card 3 at the front, on the line of the call, walked; card 5 still open");
      await layoutRight();
      // The cross of card 5, on another path: it closes, the front stays.
      await clickCross(`#pile .card:not(.leaving)[data-at="4"] .close`);
      T1 = await tree();
      check(T1.frames.length === 4 && T1.front === 3 && T1.frames.every((f, i) => f.fn === S0[i]), "the cross of card 5: closed, the front where it was");
      P = await piles();
      check(P.length === 2 && P[1].cards.join() === "2", `card 2 alone in its pile again (${P.map((q) => q.cards.join(" "))})`);
      await layoutRight();
      // Card 2, alone, let go on the band of card 3, on top of the pile it came out
      // of: at its place there, under the front.
      sig0 = await sig();
      check(await dragOnto(band(2), titleOf(3)), "the band of card 2 in sight");
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === "0,1,2,3" && (await sig()) === sig0,
            `card 2 let go on the first pile: at its place, the front on top (${P.map((q) => q.cards.join(" "))})`);
      await layoutRight();
      // Shift and a band dragged: the whole pile moves.
      const p0 = (await piles())[0];
      check(await dragBand(band(1), 140, 90, true), "the band of card 1 in sight");
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === p0.cards.join() && P[0].left !== p0.left && P[0].top !== p0.top && (await sig()) === sig0,
            `shift: the whole pile moved (${p0.left},${p0.top} -> ${P[0].left},${P[0].top})`);
      await layoutRight();
      // From here, a window large enough for the bands of three piles side by side.
      const small = page.viewportSize();
      await page.setViewportSize({ width: 2000, height: 1100 });
      await settled();
      // R: one pile, where the first one lies, the front on top, the walk as it was.
      check(await dragBand(band(1), 380, 200), "the band of card 1 in sight");
      check((await piles()).length === 2, "card 1 alone in a pile of its own");
      // Card 2 out too, let go on the band of card 1, which is not its pile: not in it.
      // (Near its right end: the left one is under the pile card 2 comes out of, brought over by the press.)
      check(await dragOnto(band(2), titleOf(1), false, true) && !goingBack(2, "card 2 on the pile of card 1"), "card 2 let go on the pile of card 1: not going back");
      check(atDrop.over.join() === String(atDrop.piles.find((q) => q.cards.includes(1)).id), "the pointer on the band of card 1, in sight");
      P = await piles();
      check(P.map((q) => q.cards.join()).sort().join(" ") === "0,3 1 2", `card 2 let go on the pile of card 1: by itself (${P.map((q) => q.cards.join(" "))})`);
      await layoutRight();
      // The first out is the first back: each at its place all the same.
      await dragBand(band(2), 60, 200);
      for (const k of [1, 2]) {
        check(await dragOnto(band(k), titleOf(3)) && goingBack(k, `card ${k} put back`), `card ${k} let go on its pile: going back`);
      }
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === "0,1,2,3" && (await sig()) === sig0, `cards 1 and 2 put back: at their places (${P.map((q) => q.cards.join(" "))})`);
      await layoutRight();
      // The page loaded again, one card out: the cards where they were, and card 1 still has its place.
      check(await dragBand(band(1), 380, 200), "the band of card 1 in sight");
      const before = JSON.stringify(await piles());
      // (Given back by a script of the browser: sessionStorage is sometimes not yet written when the page is loaded again.)
      await page.addInitScript((kept) => { window.claude.hot.data = kept; }, await ev(() => window.__snapshot()));
      await page.reload();
      await ready();
      await page.addInitScript(() => { window.claude.hot.data = {}; });      // the loads after this one start afresh
      await settled();
      const after = JSON.stringify(await piles());
      check(after === before, `the page loaded again: the piles as they were (${before} -> ${after})`);
      check(await dragOnto(band(1), titleOf(3)) && goingBack(1, "card 1 put back after loading"), "loaded again, card 1 let go on its pile: going back");
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === "0,1,2,3", `loaded again, card 1 put back: at its place (${P.map((q) => q.cards.join(" "))})`);
      sig0 = await sig();
      check(await dragBand(band(1), 380, 200), "the band of card 1 in sight");
      await rest();
      await page.click("#tidy");
      await settled();
      P = await piles();
      check(P.length === 1 && P[0].left === 12 && P[0].top === 12 && P[0].cards.join() === "0,1,2,3" && (await sig()) === sig0,
            "ranger: one pile, where it was, the front on top, the walk as it was");
      await layoutRight();
      // A click on card 1, then Enter on the call that opened card 2: to card 2, no card opened.
      await clickCard(1);
      check((await tree()).front === 1, "a click on card 1: at the front");
      await page.keyboard.press("Enter");
      if (await ev(() => window.table.choosing())) await page.keyboard.press("1");
      T1 = await tree();
      check(T1.frames.length === 4 && T1.front === 2, `Enter on the call of an open card: to that card, no other (${T1.frames.length}, ${T1.front})`);
      await layoutRight();
      // Card 1 out; a card opened from it, laid on it, then out in its turn; card 1
      // back: the pile the other came out of is in the first one, and it goes there,
      // over card 1, under the front.
      await page.keyboard.press("r");
      await clickCard(2);
      check(await dragBand(band(1), 300, 160), "the band of card 1 in sight");
      await clickCard(1);
      const nm = (await ev(() => window.table.names())).findIndex((x) => x[6] && x[4] !== "local" && x[6][0] !== T1.frames[1].fn);
      if (nm >= 0) await ev((i) => window.table.follow(i), nm);
      await settled();
      await clickCard(2);
      P = await piles();
      check(P.map((q) => q.cards.join()).join(" ") === "3,0,2 1,4", `a card opened from card 1: laid on it (${P.map((q) => q.cards.join())})`);
      check(await dragBand(band(4), 160, 220), "the band of card 4 in sight");
      check(await dragOnto(band(1), titleOf(2)) && goingBack(1, "card 1 put back"), "card 1 let go on its pile: going back");
      P = await piles();
      const p1 = P.find((q) => q.cards.includes(1)).cards;
      check(P.length === 2 && p1.join() === "3,0,1,2", `card 1 put back, under card 2 (${P.map((q) => q.cards.join())})`);
      check(await dragOnto(band(4), titleOf(2)) && goingBack(4, "card 4 put back"), "card 4 let go on the pile card 1 went back to: going back");
      P = await piles();
      check(P.length === 1 && P[0].cards.join() === "3,0,1,4,2", `card 4 put back, over card 1 (${P.map((q) => q.cards.join())})`);
      await layoutRight();
      await page.keyboard.press("r");
      await page.setViewportSize(small);
      await settled();
    }

    // The trail, a window of the table: a press brings it over the piles, its band
    // moves it, the walk and the time as they were; a click in it still moves in
    // time and leaves it over the piles; a press on a card brings its pile over it;
    // R puts it back in its place.
    const trail = () => ev(() => window.table.trail());
    // A point of an element in sight (not under another), after scrolling it in view.
    const pointOn = async (selector) => {
      await settled();                        // the cards that come and go are at their place
      const h = await page.$(selector);
      if (!h) return null;
      await h.scrollIntoViewIfNeeded();
      return ev((s) => {
        const e = document.querySelector(s), r = e.getBoundingClientRect();
        for (let y = r.top + 6; y < Math.min(r.bottom, innerHeight) - 4; y += 12) {
          for (let x = r.left + 6; x < Math.min(r.right, innerWidth) - 4; x += 24) {
            const at = document.elementFromPoint(x, y);
            if (at && e.contains(at) && !at.closest(".close, a, button")) return { x, y };
          }
        }
        return null;
      }, selector);
    };
    let w0 = await R(), w1, tr;
    let q = await pointOn("#trail > .title .name");
    await page.mouse.click(q.x, q.y);
    tr = await trail();
    w1 = await R();
    check(tr.over && !tr.placed && w1.sig === w0.sig && w1.t === w0.t, "a press on the trail: over the piles, the walk and the time as they were");
    q = await pointOn("#trail > .title .name");
    await dragBy(q.x, q.y, 160, -260);
    tr = await trail();
    w1 = await R();
    check(tr.placed && tr.over && w1.sig === w0.sig && w1.t === w0.t, `the trail dragged by its band: moved, over the piles (${tr.rect})`);
    q = await pointOn("#trail svg");
    check(!!q, "the chart of the trail in sight");
    if (q) {
      await page.mouse.click(q.x, q.y);
      tr = await trail();
      w1 = await R();
      check(w1.t < w0.t && tr.over, `a click in the trail: back in time (${w0.t} -> ${w1.t}), the trail still over the piles`);
      for (let k = 0; k < 2000 && (await R()).t < w0.t; k++) await ev(() => window.table.forward());
      check((await sig()) === w0.sig, "forward again to where the walk was");
    }
    q = await pointOn(`#pile .card.top`);
    check(!!q, "a part of the card at the front in sight");
    if (q) {
      await page.mouse.move(q.x, q.y);
      await page.mouse.down();
      await page.mouse.up();
      tr = await trail();
      check(tr.under && (await sig()) === w0.sig, "a press on the card at the front: its pile over the trail");
    }
    await rest();
    await page.keyboard.press("r");
    await settled();
    tr = await trail();
    check(!tr.placed && (await sig()) === w0.sig, "R: the trail back in its place");
    await layoutRight();
  };
  const namesScene = async () => {
    // The names. With ariane-model/3, every name of every text leads to its
    // definition; from the first card found that names a function, a class and a
    // local, a name of each kind in it followed, by a click on the first, and back
    // by Escape. Then the data, from the first card found that names a field: down
    // to the first line that names one; Shift+Enter (a choice when the line has
    // several links); the card of its class, its cursor on the field; right and
    // left; a writer or a reader of the field, among the links of its line; Escape
    // twice; space on a data card; Ctrl+Z back to before the data, and forward.
    const info = await ev(() => window.table.model());
    if (/^ariane-model\/[34]$/.test(info.format)) {
      const cl = await ev(() => window.table.closed());
      check(cl.names > 0 && cl.lost === 0,
            `every name of the ${cl.texts} texts leads to its definition (${cl.names} names, ${cl.lost} nowhere: ${JSON.stringify(cl.nowhere.slice(0, 3))})`);
      console.log(`the model closed: ${cl.texts} texts, ${cl.names} names, ${cl.lost} leading nowhere`);
    }
    // In JavaScript a class is rare: any declaration that is not a function will do.
    const kinds = info.language === "typescript" ? ["fn", "local"] : ["fn", "class", "local"];
    if (/^ariane-model\/[34]$/.test(info.format)
        && await seek("names", "a card that names a function, a class and a local", DEEP, () => {
          const have = new Set(window.table.names().filter((x) => x[6]).map((x) => x[4]));
          return ["fn", "local"].every((k) => have.has(k)) && (have.has("class") || (window.table.model().language === "typescript" && ["var", "typedef", "const"].some((k) => have.has(k))));
        })) {
      await rest();
      await settled();
      const k0 = await R(), names = await ev(() => window.table.names()), seen = new Set();
      const T0 = await tree(), n0 = T0.frames.length, L = k0.st.length, base = k0.st[L - 1];
      let clicked = false;
      for (let k = 0; k < names.length; k++) {
        const [off, col, , name, kind, , dest] = names[k];
        if (!dest || seen.has(kind)) continue;
        seen.add(kind);
        // The first by a click on the link drawn there, the others by follow().
        const marked = !clicked && await ev(([i, c]) => {
          for (const a of document.querySelectorAll(`#pile .card.top pre .ln[data-i="${i}"] a.name`)) {
            let x = 0;
            for (const n of a.closest(".tx").childNodes) { if (n === a) break; x += n.textContent.length; }
            if (x === c) { a.dataset.judge = "1"; return true; }
          }
          return false;
        }, [off, col]);
        if (marked) {
          const a = await page.$('#pile .card.top a.name[data-judge="1"]');
          await a.scrollIntoViewIfNeeded();
          await a.click();
          clicked = true;
        } else await ev((j) => window.table.follow(j), k);
        const k1 = await R(), T1 = await tree();
        const f = T1.frames[T1.front];
        if (kind === "local" || dest[0] === base.fn) {
          check(T1.frames.length === n0 && f.fn === dest[0] && k1.rd.line === dest[2] && k1.t === k0.t,
                `${name} (${kind}) followed in its own card: the reading to l. ${dest[2]} (${k1.rd.line}), no move in time`);
        } else {
          check(T1.frames.length === n0 + 1 && f.fn === dest[0] && f.parent === T0.front && k1.rd.line === dest[2] && k1.t === k0.t + 1,
                `${name} (${kind}) followed: the card of ${dest[0]} (${dest[1]}), laid on the card that names it, read at l. ${dest[2]} (${f.fn}, l. ${k1.rd.line})`);
          await namesRight();
          await bandRight();
          await settled();
          const k2 = await press("Escape");
          await settled();
          check(k2.st.length === L && k2.rd.line === k0.rd.line + off - k0.rd.index && k2.st[L - 1].cursor === base.cursor,
                `Escape: back on the card that names it, at the line of ${name}`);
          for (let t = k2.t; t > k0.t; t--) await page.keyboard.press("Control+z");
        }
        await rest();
      }
      check(kinds.every((k) => seen.has(k)), `names of several kinds followed from one card (${[...seen]})`);
      check(clicked, "a name followed by a click");
      // The same by the keys: right to the first name of each kind the arrows stop
      // at, Enter to its definition, Escape back on the name, marked, right again.
      const links = await drawnLinks(), byKeys = new Set();
      for (const key of links) {
        if (key[0] !== "r") continue;
        const [, , , name, kind, , dest] = names[Number(key.slice(1))];
        if (byKeys.has(kind) || dest[0] === base.fn) continue;
        byKeys.add(kind);
        const place = links.indexOf(key);
        await held("ArrowLeft");
        if (place > 0) await held("ArrowRight", links[place - 1]);
        let m0 = await atLink();              // a call that no text shows, as a constructor's, is a stop too
        for (let g = 0; g < 6 && m0.key !== key; g++) { await page.keyboard.press("ArrowRight"); m0 = await atLink(); }
        check(m0.key === key, `right to ${name} (${kind}): ${m0.name}`);
        await page.keyboard.press("Enter");
        const m1 = await atLink();
        check(m1.fn === dest[0] && m1.line === dest[2] && m1.depth === m0.depth + 1 && m1.t === m0.t + 1,
              `Enter on ${name} (${kind}): the card of ${dest[0]}, read at l. ${dest[2]} (${m1.fn}, l. ${m1.line})`);
        await settled();
        await page.keyboard.press("Escape");
        await settled();
        const m2 = await atLink();
        check(m2.key === key && m2.here.join() === key && m2.line === m0.line && m2.fn === base.fn, `Escape: back on ${name}, marked (${m2.key}, ${key})`);
        await page.keyboard.press("ArrowRight");
        const m3 = await atLink(), next = links[links.indexOf(key) + 1];
        if (m3.drawn && next) check(m3.key === next, `right from ${name}: the link after it (${m3.key}, ${next})`);
        for (let t = m3.t; t > k0.t; t--) await page.keyboard.press("Control+z");
      }
      check(byKeys.size > 0, `names followed by the keys (${[...byKeys]})`);
      console.log(`names followed by the keys: ${[...byKeys].join(", ")}`);
      check((await sig()) === k0.sig, "the names followed, then undone: the walk as it was");
    }
    // In the card at the front, the first line that names a field: up to its first
    // line, then down; the links of that line.
    const toFieldLine = async () => {
      await held("ArrowUp");
      for (let g = 0, a = await R(); g < 3000; g++) {
        const ls = await ev(() => window.table.links());
        if (ls.some((x) => x.what === "name" && x.kind === "field" && x.opens)) return ls;
        const b = await press("ArrowDown");
        if (b.rd.index === a.rd.index) break;
        a = b;
      }
      check(false, "a line that names a field, in the card found");
      return null;
    };
    const hasData = info.fields > 0;
    const lineLinks = hasData && await seek("data", "a card that names a field", DEEP,
                                            () => window.table.names().some((x) => x[4] === "field" && x[6]))
      ? await toFieldLine() : null;
    if (lineLinks) {
      await rest();
      await settled();
      const d0 = await R(), dLine = d0, base = (await tree()).front, L = d0.st.length;
      await namesRight();
      const fi = lineLinks.findIndex((x) => x.what === "name" && x.kind === "field" && x.opens), fieldAt = lineLinks[fi];
      check(dLine.bubble.every((c) => c === "comment"), "no post-it of the line: the bubble holds comments only");
      let d1 = await press("Shift+Enter");
      if (lineLinks.length > 1) {
        check(!!d1.choosing && d1.choosing.join() === lineLinks.map((x) => x.name).join(), `several links on the line: a choice (${d1.choosing})`);
        if (fi < 9) d1 = await press(String(fi + 1));
        else { await ev((k) => window.table.choose(k), fi); d1 = await R(); }
      } else check(!d1.choosing, "one link on the line: no choice");
      await settled();
      const dT = await tree(), dF = await ev(() => window.table.field()), dB = await ev(() => window.table.band());
      check(dT.frames[dT.front].data && dT.frames[dT.front].fn === fieldAt.opens.card && dT.frames[dT.front].parent === base && d1.t === d0.t + 1,
            `Shift+Enter: the card of ${fieldAt.opens.card}, laid on the card that names it, one move`);
      check(!!dF && !!dF.fact && dF.fact.name === fieldAt.name && d1.rd.line === dF.fact.line && fieldAt.opens.line === dF.fact.line,
            `its cursor on the field ${fieldAt.name}, its line read`);
      check(/^(classe|interface)$/.test(dB.kind[0]) && dB.name === fieldAt.opens.card, `the band of a class card: ${dB.kind} ${dB.name}`);
      await layoutRight();
      await bandRight();
      // With shift: right, then left; on the last field, left, then right; a class of one field stays on it.
      const nFields = Number((/sur (\d+)/.exec((await R()).progress) || [0, 0])[1]), dir = dF.k === nFields - 1 ? -1 : 1;
      await press(dir > 0 ? "Shift+ArrowRight" : "Shift+ArrowLeft");
      const dF2 = await ev(() => window.table.field());
      const d2 = await press(dir > 0 ? "Shift+ArrowLeft" : "Shift+ArrowRight");
      const dF3 = await ev(() => window.table.field());
      if (nFields > 1) check(dF2.k === dF.k + dir && dF3.k === dF.k && d2.t === d1.t + 2, `right and left: from field to field (${dF2.fact.name}, ${dF3.fact.name})`);
      else check(dF2.k === dF.k && dF3.k === dF.k && d2.t === d1.t, "a class of one field: right and left stay on it");
      await linkWalk(80);
      for (let t = (await atLink()).t; t > d2.t; t--) await page.keyboard.press("Control+z");
      for (const k of ["Control+z", "Control+Shift+z"]) await page.keyboard.press(k);        // read on the field again
      const ls = await ev(() => window.table.links());
      check(ls.filter((x) => x.what === "writer" || x.what === "reader").map((x) => x.what + " " + x.name).join()
            === dF.fact.w.map((q) => "writer " + q).concat(dF.fact.r.map((q) => "reader " + q)).join(),
            "the writers then the readers of the field, among the links of its line, as the facts say");
      const dWrite = dF.fact.w.length > 0, dUsers = dWrite ? dF.fact.w : dF.fact.r;
      const uj = ls.findIndex((x) => x.what === (dWrite ? "writer" : "reader"));
      check(uj >= 0, "a function that uses the field, among the links of its line");
      if (uj >= 0) {
        let d3 = await press("Shift+Enter");
        if (ls.length > 1) {
          if (uj < 9) d3 = await press(String(uj + 1));
          else { await ev((k) => window.table.choose(k), uj); d3 = await R(); }
        }
        await settled();
        d3 = await R();
        const nm = await ev(() => window.table.names());
        check(d3.st.length === L + 2 && d3.st[L + 1].fn === dUsers[0] && !d3.st[L + 1].data && d3.st[L].data
              && nm.some(([off, , , name, kind, w]) => off === d3.rd.index && kind === "field" && name === dF.fact.name && (!dWrite || w)),
              `${dUsers[0]}, from the links of the field: its card, laid on the class card, read where it ${dWrite ? "assigns" : "names"} ${dF.fact.name}`);
        await layoutRight();
        await namesRight();
        const d4 = await press("Escape");
        await settled();
        const dF4 = await ev(() => window.table.field());
        check(d4.st.length === L + 1 && d4.st[L].data && dF4.k === dF.k, "Escape: back on the class card, on the field");
      }
      await page.keyboard.press(" ");
      await page.waitForTimeout(600);
      check(!(await ev(() => document.getElementById("playstate").classList.contains("play"))), "space on a data card: the walk stops at once");
      const d5 = await press("Escape");
      await settled();
      check(d5.st.length === L && d5.rd.line === dLine.rd.line && d5.st[L - 1].cursor === dLine.st[L - 1].cursor && d5.st[L - 1].done === dLine.st[L - 1].done,
            "Escape again: back on the card that names it, at the line of the name, its cursor untouched");
      await layoutRight();
      const dEnd = await R();
      for (let t = dEnd.t; t > d0.t; t--) await page.keyboard.press("Control+z");
      check((await sig()) === d0.sig, "Ctrl+Z: back to before the data");
      for (let t = d0.t; t < dEnd.t; t++) await page.keyboard.press("Control+Shift+Z");
      check((await sig()) === dEnd.sig, "Ctrl+Shift+Z: the data replayed");
      await layoutRight();
    } else if (!hasData) console.log("no data in this model (" + info.format + "): the data cards not judged");

    // On a wide table, a card is 120 columns of code wide: a text no wider fits in it.
    {
      const v = page.viewportSize();
      await page.setViewportSize({ width: 1800, height: v.height });
      await page.keyboard.press("r");
      await settled();
      const b = await ev(() => window.table.band());
      check(b.columns !== null && Math.abs(b.width - b.columns) <= 1 && b.table > b.columns,
            `a card on a wide table: 120 columns wide (${b.width} px, ${b.columns} px, the table ${b.table} px)`);
      check(b.longest > 120 || !b.overflow, `its ${b.longest} columns fit in it`);
      await page.setViewportSize(v);
      await page.keyboard.press("r");
      await settled();
    }
    // Loaded in a frame not shown, then shown: the cards 120 columns wide, not the whole table.
    {
      const host = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ariane-host-")), at = path.join(dir, "host.html");
      fs.writeFileSync(at, `<!DOCTYPE html><head></head><body style="margin:0"><iframe id="f" src="${/^https?:/.test(file) ? file : path.resolve(file)}" style="display:none; border:0"></iframe></body>`);
      await host.goto("file://" + at);
      const fr = await (await host.waitForSelector("#f", { state: "attached" })).contentFrame();
      // Nothing is drawn in a frame not shown: asked again by the clock, not at each frame drawn.
      await fr.waitForFunction(() => window.table && typeof window.table.band === "function" && window.table.band(), null, { timeout: 60000, polling: 100 });
      await host.evaluate(() => { document.getElementById("f").style.cssText = "display:block; width:1800px; height:1000px; border:0"; });
      await host.waitForTimeout(300);
      const b = await fr.evaluate(() => window.table.band());
      check(b.columns !== null && Math.abs(b.width - b.columns) <= 1 && b.table > b.columns,
            `a page loaded hidden, then shown: its cards 120 columns wide (${b.width} px, ${b.columns} px, the table ${b.table} px)`);
      await host.close();
      fs.rmSync(dir, { recursive: true });
    }
  };
  const keysScene = async () => {
    // The keys. First on a card with comment lines in bubbles between two lines
    // shown, a first line without a call and a line with several calls: up and
    // down, in bubbles and with the comments in place; right and left.
    let lineMoves = 0, callMoves = 0, sameLine = 0, skipped = 0, commentSkips = 0;
    // Up or down to the end, one line shown at a time; the walk and the time stay.
    const lineWalk = async (dir) => {
      let a = await R();
      for (let g = 0; g < 3000; g++) {
        const b = await press(dir > 0 ? "ArrowDown" : "ArrowUp");
        check(b.t === a.t && b.sig === a.sig, "up and down leave the walk and the time as they were");
        check(b.rd.marked === b.rd.index, `the line marked is the line read (${b.rd.marked}, ${b.rd.index})`);
        check(b.rd.here === null || b.rd.here === b.rd.step, "the call marked is the call of the line");
        check(b.bubble.every((c) => c === "comment"), `no post-it of the line: the bubble holds comments only (${b.bubble})`);
        if (b.rd.index === a.rd.index) {             // at the end, nothing moves
          check(b.rd.index === (dir > 0 ? b.shown[b.shown.length - 1] : b.shown[0]), "up and down stop at the last line and the first");
          return b;
        }
        const want = a.shown[a.shown.indexOf(a.rd.index) + dir];
        check(b.rd.index === want, `one line ${dir > 0 ? "down" : "up"}: ${b.rd.index}, expected ${want}`);
        if (Math.abs(b.rd.index - a.rd.index) > 1) skipped++;
        lineMoves++;
        a = b;
      }
      return a;
    };
    // With shift, right or left to the end, one call at a time; each a move in time.
    const callWalk = async (dir) => {
      let a = await R();
      for (let g = 0; g < 3000; g++) {
        const b = await press(dir > 0 ? "Shift+ArrowRight" : "Shift+ArrowLeft");
        if (b.rd.step === a.rd.step) {
          check(b.t === a.t && b.sig === a.sig, "past the first call or the last, nothing moves");
          return b;
        }
        check(b.rd.step === a.rd.step + dir && b.t === a.t + 1 && b.st.length === a.st.length,
              `one call ${dir > 0 ? "on" : "back"}: ${a.rd.step} -> ${b.rd.step}, time ${a.t} -> ${b.t}`);
        check(dir > 0 ? b.rd.line >= a.rd.line : b.rd.line <= a.rd.line, "right and left in the order of the text");
        check(b.rd.marked === b.rd.index && (b.rd.here === null || b.rd.here === b.rd.step), "the line and the call marked");
        check(b.st[b.st.length - 1].cursor === b.rd.step, "the cursor of the walk on the call");
        if (b.rd.line === a.rd.line) sameLine++;
        callMoves++;
        a = b;
      }
      return a;
    };
    // Down to a line without a call, below the line read.
    const toBare = async () => {
      for (let g = 0; g < 400; g++) {
        const b = await press("ArrowDown");
        if (b.rd.step === null) return b;
        if (g > 0 && b.rd.index === (await R()).shown.slice(-1)[0]) break;
      }
      return null;
    };
    const linesFound = await seek("lines", "a card with comment lines in bubbles between its lines, a first line without a call and a line with several calls", DEEP,
      () => {
        const ls = window.__drawnLines();
        return ls.length > 0 && ls[0][1] === 0 && ls.some(([, c]) => c > 1) && ls.some(([i], j) => j > 0 && i - ls[j - 1][0] > 1);
      });
    if (linesFound) {
      await rest();
      await settled();
      // In bubbles, then with the comments in place: every line in turn.
      let r0 = await lineWalk(1);
      r0 = await lineWalk(-1);
      check(r0.rd.index === r0.shown[0], "back up on the first line");
      commentSkips = skipped;
      await page.keyboard.press("b");
      await settled();
      skipped = 0;
      r0 = await lineWalk(1);
      const held = await ev(() => window.table.noteInfo());
      check(skipped === held.folds && r0.shown.length === held.lines, `comments in place: every line in turn (${skipped} jumps for ${held.folds} folds)`);
      await lineWalk(-1);
      await page.keyboard.press("b");
      await settled();
      // Enter on a line without a call: nothing; right: to the first call.
      r0 = await R();
      let r1 = r0.rd.step === null ? await press("Enter") : r0;
      check(r1.sig === r0.sig && r1.t === r0.t && !r1.choosing, "Enter on a line without a call: nothing");
      r1 = await press("Shift+ArrowRight");
      check(r1.rd.step === 0, "shift and right from the first line: the first call");
      // Right to the last call of the card (several of them on one line), left to the first.
      const nRoot = Number((/sur (\d+)/.exec(r1.progress) || [0, 0])[1]);
      r1 = await callWalk(1);
      check(r1.rd.step === nRoot - 1, `right to the last call of the card (${r1.rd.step + 1} of ${nRoot})`);
      r1 = await callWalk(-1);
      check(r1.rd.step === 0, "left to the first call of the card");
      await linkWalk(1500);
    }
    // The first virtual call: Enter offers a choice among its methods; Escape
    // closes the chooser alone; down and Enter take the second method, Ctrl+Z
    // undoes it, 1 the first.
    let forked = false;
    const fork = await seek("chooser", "a virtual call", DEEP, null);      // false: said, not judged
    if (fork) {
      await rest();
      await settled();
      const r1 = await R(), L = r1.st.length;
      let r2 = await press("Enter");
      if (r2.choosing) {
        forked = true;
        const methods = r2.choosing;
        check(methods.length > 1, `a virtual call: a choice among its methods (${methods.length})`);
        r2 = await press("Escape");
        check(!r2.choosing && r2.sig === r1.sig && r2.st.length === L, "Escape closes the chooser, and only it");
        await press("Enter");
        await press("ArrowDown");
        r2 = await press("Enter");
        check(r2.st.length === L + 1 && r2.st[L].fn === methods[1], `down and Enter: the second method (${r2.st[L] && r2.st[L].fn})`);
        r2 = await press("Control+z");
        check(r2.sig === r1.sig, "Ctrl+Z: back before the call");
        await press("Enter");
        r2 = await press("1");
        check(r2.st.length === L + 1 && r2.st[L].fn === methods[0], "1: the first method");
      }
    }
    check(forked || !fork, "a virtual call: Enter offers a choice among its methods");
    // Then on a card with a line without a call between two calls: right to the
    // last call, left to the first; from that line, right to the first call after
    // it, left to the last before it; Enter into a call and out; the gamepad.
    const bareFound = await seek("bare", "a card with a line without a call between two calls", DEEP, () => {
      const ls = window.__drawnLines(), first = ls.findIndex(([, c]) => c > 0), last = ls.map(([, c]) => c > 0).lastIndexOf(true);
      return first >= 0 && ls.slice(first + 1, last).some(([, c]) => c === 0);
    });
    if (bareFound) {
      await rest();
      await settled();
      let r2 = await R();
      const n = Number((/sur (\d+)/.exec(r2.progress) || [0, 0])[1]);
      r2 = await callWalk(1);
      check(r2.rd.step === n - 1, `right to the last call (${r2.rd.step + 1} of ${n})`);
      r2 = await callWalk(-1);
      check(r2.rd.step === 0, "left to the first call");
      await linkWalk(1500);
      // The walk along the links ends on the first one: a call, or a name before the first call.
      let first = await atLink();
      if (first.key !== "k0") { await page.keyboard.press("Shift+ArrowRight"); first = await atLink(); }
      check(first.key === "k0", `shift and right from the first name: the first call (${first.key})`);
      // From a line without a call: right to the first call after it, left to the last before.
      const bare = await toBare();
      if (bare) {
        const l = bare.rd.line;
        const a = await press("Shift+ArrowRight");
        const b = await press("Shift+ArrowLeft");
        check(a.rd.line > l && b.rd.line < l && b.rd.step === a.rd.step - 1, `right from line ${l}: the first call after it (${a.rd.line})`);
        let c = await R();
        for (let g = 0; g < 400 && c.rd.line !== l; g++) c = await press("ArrowDown");
        const d = await press("Shift+ArrowLeft");
        const e = await press("Shift+ArrowRight");
        check(c.rd.line === l && d.rd.line < l && e.rd.line > l && e.rd.step === d.rd.step + 1, `left from line ${l}: the last call before it (${d.rd.line})`);
        if (await toBare()) {
          const f = await press("Enter");
          check(f.sig === e.sig && !f.choosing, "Enter on a line without a call: nothing");
        }
      }
      check(!!bare, "a line without a call, between two calls");
      // Enter on the line of a call: into it, the cursor of the caller on it; Escape
      // back there, the call walked; a line moved, then Ctrl+Z: the line of the cursor again.
      r2 = await press("Shift+ArrowLeft");             // from the line without a call: the call before it
      if (r2.rd.step === null) r2 = await press("Shift+ArrowRight");
      const k = r2.rd.step;
      let r3 = await press("Enter");
      if (r3.choosing) r3 = await press("1");
      check(r3.st.length === r2.st.length + 1 && r3.st[r3.st.length - 2].cursor === k, "Enter: into the call of the line");
      await settled();
      r3 = await press("Escape");
      check(r3.st.length === r2.st.length && r3.st[r3.st.length - 1].cursor === k && r3.st[r3.st.length - 1].done && r3.rd.step === k,
            "Escape: back on the line of the call, walked");
      await settled();
      await press("ArrowDown");
      const moved = await press("ArrowDown");
      let r4 = await press("Control+z");
      check(r4.st.length === r3.st.length + 1, "Ctrl+Z: back in the call");
      r4 = await press("Control+Shift+Z");
      check(r4.sig === r3.sig && r4.rd.index === r3.rd.index && r4.rd.step === k,
            `Ctrl+Shift+Z: the move replayed, the line of the call read again (not ${moved.rd.line})`);
      // The gamepad, standard mapping: the cross as the arrows, A, B, X, Y.
      await settled();
      await ev(() => {
        const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
        window.__pad = pad;
        Object.defineProperty(navigator, "getGamepads", { value: () => [pad], configurable: true });
        window.dispatchEvent(new Event("gamepadconnected"));
      });
      const frames = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const button = async (i) => {
        await ev((j) => { window.__pad.buttons[j].pressed = true; }, i);
        await frames();
        await ev((j) => { window.__pad.buttons[j].pressed = false; }, i);
        await frames();
        return R();
      };
      const g0 = await R();
      const g1 = await button(13);
      check(g1.t === g0.t && g1.sig === g0.sig && g1.rd.index !== g0.rd.index, "gamepad, down: one line, not a move in time");
      // The left trigger held, left, right, left: a call before, the next one (unless it was the last), the one before again.
      await ev(() => { window.__pad.buttons[6].pressed = true; });
      const g2 = await button(14);
      const last = g2.rd.step === Number((/sur (\d+)/.exec(g2.progress) || [0, 0])[1]) - 1;
      const g2b = await button(15);
      const g3 = await button(14);
      check(g2.rd.step !== null && (last ? g2b.sig === g2.sig : g2b.rd.step === g2.rd.step + 1 && g2b.t === g2.t + 1)
            && (g2b.rd.step === 0 ? g3.sig === g2b.sig : g3.rd.step === g2b.rd.step - 1 && g3.t === g2b.t + 1),
            `gamepad, left trigger, left and right: from call to call (${g2.rd.step}, ${g2b.rd.step}, ${g3.rd.step})`);
      // Released, right and left: the next link, and back.
      await ev(() => { window.__pad.buttons[6].pressed = false; });
      const lk = await drawnLinks(), h0 = await atLink();
      await button(15);
      const h1 = await atLink();
      await button(14);
      const h2 = await atLink();
      if (h0.drawn && h1.drawn && lk[lk.length - 1] !== h0.key) {
        check(h1.key === lk[lk.indexOf(h0.key) + 1] && h2.key === h0.key, `gamepad, right and left: from link to link (${h0.key}, ${h1.key}, ${h2.key})`);
      }
      let g4 = await button(0);
      if (g4.choosing) g4 = await button(0);
      check(g4.st.length === g3.st.length + 1, "gamepad, A: into the call");
      await settled();
      // The left trigger held, down then up (up then down on the last): the card beside, and back; a choice given up.
      const says = await arrows(), way = says[1] !== null ? [13, 12, 1] : says[-1] !== null ? [12, 13, -1] : null;
      if (way) {
        const trigger = (on) => ev((on) => { window.__pad.buttons[6].pressed = on; }, on), via = (x) => x.st[x.st.length - 1].via;
        await trigger(true);
        const h3 = await button(way[0]);
        if (h3.choosing) await button(1);
        else {
          let h4 = await button(way[1]);
          if (h4.choosing) { await trigger(false); h4 = await button(0); }
          check(h3.t === g4.t + 1 && via(h3) === via(g4) + way[2] && via(h4) === via(g4) && h4.st.length === g4.st.length,
                `gamepad, left trigger, up and down: the card beside, and back (${via(g4)}, ${via(h3)}, ${via(h4)})`);
        }
        await trigger(false);
        await settled();
      }
      const g5 = await button(1);
      check(g5.st.length === g3.st.length && g5.st[g5.st.length - 1].done, "gamepad, B: out of it");
      const g6 = await button(2);
      const g7 = await button(3);
      check(g6.t === g5.t - 1 && g7.sig === g5.sig, "gamepad, X and Y: back and forward in time");
    }
    check(sameLine > 0, `right and left on a line with several calls (${sameLine})`);
    check(commentSkips > 0, `comment lines skipped in bubbles (${commentSkips})`);
    check(namesStopped > 0, `names reached by right and left (${namesStopped})`);
    console.log(`links: ${linkMoves} arrows from link to link in ${linkCards} cards, ${namesStopped} of them on a name`);
    console.log(`keys: ${lineMoves} lines, ${callMoves} calls (${sameLine} on the same line), ${commentSkips} skips of comment lines`);

    // B: the comments in place again, every line of the body; and back.
    await settled();                        // the cards that the gamepad closed are gone
    await page.keyboard.press("b");
    await ev(() => new Promise((r) => requestAnimationFrame(r)));
    const inPlace = await ev(() => ({
      on: window.table.bubbles(), info: window.table.noteInfo(), open: ["#chooser", "#search", "#panel"].filter((x) => { const e = document.querySelector(x); return e && !e.hidden; }).map((x) => ", " + x + " open").join(""),
      shown: document.querySelectorAll("#pile .card.top pre .ln").length,
      comments: document.querySelectorAll("#pile .card .bubble .comment").length,
      bubbles: document.querySelectorAll("#pile .card .bubble:not([hidden])").length,
    }));
    check(!inPlace.on && inPlace.shown === inPlace.info.lines && inPlace.comments === 0,
          `B: comments in place, ${inPlace.shown} of ${inPlace.info.lines} lines, none in a post-it (${inPlace.comments}${inPlace.on ? ", still in bubbles" : ""}${inPlace.open})`);
    check(inPlace.bubbles === 0, "B: no bubble, and no post-it of the line");
    await page.keyboard.press("b");
    check(await ev(() => window.table.bubbles()), "B again: bubbles");
  };
  if (runs("table")) await tableScene();
  if (runs("names")) await namesScene();
  if (runs("keys")) await keysScene();
  await finish();
})();

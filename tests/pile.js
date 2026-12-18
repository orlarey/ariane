// Judge of the maquette of the pile of cards: every move is undone by going back
// in time, the walk replays to the same place, leaving a function (up, the cross
// of the top card, or right after its last step) returns to its caller on the
// line of the call, the call marked as walked, no more than five
// cards are shown and the deeper ones are counted, no comment is lost when the
// comments are put apart in bubbles (every line marked that has some, the bubble
// of the cursor shown when its line has one, and B gives all the lines back),
// there is one card for each function at work, and no other, at every move,
// every card lies on its caller's card (shifted right and down) or starts the
// next pile, the card at work on top of the last pile, the deeper cards of each
// pile counted and a thread for each pile apart; moving cards never changes the
// walk; a card dragged out of its pile takes the cards laid on it, a call made
// from a card apart is laid on it, the pile emptied leaves its place, where the
// next call of its card opens, going back in time finds the piles as they were,
// a pile let go on the band of its card is laid on it again, a pile apart moves
// whole by its first card, the cross of a place takes it away, R makes one pile;
// a click on the band of a card below still returns there, and a long automatic
// walk raises no error.
//
//   node tests/pile.js pile.html
//
// The page is a standalone page that extract/codemodel.py writes with
// --page maquettes/pile/index.html, or the URL of the maquette served beside its
// model.json. Needs Playwright and a Chromium.
const { chromium } = require("playwright");
const path = require("path");

(async () => {
  const file = process.argv[2];
  if (!file) { console.error("usage: node tests/pile.js PAGE.html"); process.exit(2); }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(/^https?:/.test(file) ? file : "file://" + path.resolve(file));
  // The model may come after the page (model.json beside it): wait for the maquette.
  await page.waitForFunction(() => window.maquette && typeof window.maquette.signature === "function",
    null, { timeout: 60000 });
  const ev = (f, a) => page.evaluate(f, a);
  const sig = () => ev(() => window.maquette.signature());
  let failures = 0;
  const check = (ok, what) => { if (!ok) { failures++; console.error("FAILED:", what); } };
  // The layout, as drawn: one card for each function at work, and no other; every
  // card on its caller's card, shifted (DX, DY), or the first of the next pile;
  // the card at work on top of the last pile; in each pile the last five shown,
  // the others counted; a thread for each pile apart and for the empty place.
  const DX = 16, DY = 34;
  const layoutRight = async () => {
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await ev(() => ({
      P: window.maquette.piles(), g: window.maquette.geometry(), live: window.maquette.live(),
      place: window.maquette.place(), threads: window.maquette.threads(),
      shown: document.querySelectorAll("#pile .card:not(.buried):not(.leaving)").length,
    }));
    const n = r.g.length;
    deepest = Math.max(deepest, n);
    check(r.live.cards === r.live.frames && r.live.each, `${r.live.cards} cards at work for ${r.live.frames} functions`);
    for (let i = 1; i < n; i++) {
      const a = r.g[i - 1], c = r.g[i];
      if (c.pile === a.pile) {
        if (a.shown && c.shown) check(c.left - a.left === DX && c.top - a.top === DY, `card ${i} laid on its caller's card`);
      } else check(c.pile === a.pile + 1 && r.P[c.pile].from === i, `card ${i} starts the next pile`);
    }
    const last = r.g[n - 1];
    check(last.pile === r.P.length - 1 && r.g.every((c) => c.pile !== last.pile || c === last || c.z < last.z),
          "the card at work on top of the last pile");
    let want = 0;
    for (const q of r.P) {
      const hidden = Math.max(0, q.fns.length - 5);
      want += q.fns.length - hidden;
      check(hidden ? q.mark.startsWith("+ " + hidden + " ") : q.mark === "", `"${q.mark}" for ${hidden} hidden`);
    }
    check(r.shown === want, `${r.shown} cards shown, ${want} expected`);
    check(r.threads === r.P.length - 1 + (r.place ? 1 : 0), `${r.threads} threads for ${r.P.length} piles`);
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
  // A band dragged by the mouse, by (dx, dy), in ten moves; or onto another band.
  const grab = async (selector) => {
    await settled();
    const band = await page.$(selector);
    await band.scrollIntoViewIfNeeded();
    const r = await band.boundingBox();
    return { x: r.x + Math.min(8, r.width / 2), y: r.y + r.height / 2 };
  };
  const dragBy = async (x, y, dx, dy) => {
    const v = page.viewportSize();                 // let go within the window
    dx = Math.min(Math.max(dx, 5 - x), v.width - 5 - x);
    dy = Math.min(Math.max(dy, 5 - y), v.height - 5 - y);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(x + dx * k / 10, y + dy * k / 10);
    await page.mouse.up();
    await rest();
    await settled();
  };
  const dragBand = async (selector, dx, dy) => { const a = await grab(selector); await dragBy(a.x, a.y, dx, dy); };
  const dragOnto = async (selector, target) => {
    const a = await grab(selector);
    const t = await (await page.$(target)).boundingBox();
    await dragBy(a.x, a.y, t.x + 40 - a.x, t.y + t.height / 2 - a.y);
  };
  const band = (i) => `#pile .card:not(.leaving)[data-at="${i}"] .title .name`;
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
  let drags = 0, tidies = 0, merges = 0;
  let closes = 0, deepest = 0, outs = 0, rights = 0;
  // The comments apart: none lost; on the top card, the lines marked, the bubble of the cursor.
  const all = await ev(() => window.maquette.comments());
  check(all.lines > 0 && all.attached === all.lines,
        `${all.attached} of ${all.lines} lines of comment go with a line of code`);
  check(await ev(() => window.maquette.bubbles()), "the comments are in bubbles by default");
  let bubbleChecks = 0;
  const bubblesRight = async () => {
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await ev(() => ({
      info: window.maquette.noteInfo(),
      marked: document.querySelectorAll("#pile .card.top pre .ln.noted").length,
      note: window.maquette.note(),
    }));
    check(r.marked === r.info.notes, `${r.marked} lines marked, ${r.info.notes} with comments`);
    check(r.info.cursorNote === (r.note !== null), `bubble at the cursor: ${r.note !== null}, expected ${r.info.cursorNote}`);
    bubbleChecks++;
  };

  // A random walk; a virtual call to choose takes the first method. Back from a
  // call, the walk mostly goes on past it, as a reader would, and sometimes
  // goes into it again.
  const start = await sig();
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let moves = 0, backs = 0;
  for (let i = 0; i < 600; i++) {
    const r = random();
    const before = await ev(() => window.maquette.state());
    const shallow = before.length <= 2;
    const walked = before[before.length - 1].done;
    if (walked && random() < 0.8) {
      if (await ev(() => window.maquette.next())) moves++;
      else { await ev(() => window.maquette.back()); backs++; }
    } else if (r < 0.4 && !shallow) {
      if (await ev(() => window.maquette.next())) {
        moves++;
        const after = await ev(() => window.maquette.state());
        if (after.length < before.length) {          // right after the last step: out
          const caller = before[before.length - 2], now = after[after.length - 1];
          check(after.length === before.length - 1 && now.fn === caller.fn && now.cursor === caller.cursor && now.done,
                "right after the last step returns to the line of the call");
          rights++;
        }
      }
    }
    else if (r < 0.78) {
      if (await ev(() => window.maquette.enter())) moves++;
      else if (await ev(() => window.maquette.choosing())) { if (await ev(() => window.maquette.choose(0))) moves++; }
      else if (!(await ev(() => window.maquette.next()))) { await ev(() => window.maquette.back()); backs++; }
      else moves++;
    } else if (r < 0.9) {                          // cards moved, laid back, or one pile again: the walk as it was
      const s0 = await sig(), u = random();
      const P = await ev(() => window.maquette.piles());
      if (u < 0.6) {                               // a band in sight, anywhere
        const shown = await ev(() => [...document.querySelectorAll("#pile .card:not(.buried):not(.leaving)")].map((c) => c.dataset.at));
        await dragBand(band(shown[Math.floor(random() * shown.length)]), 600 * random() - 300, 300 * random() - 100);
        drags++;
      } else if (u < 0.95 && P.length > 1) {      // a pile laid back on the card it comes from
        const q = P[1 + Math.floor(random() * (P.length - 1))];
        const first = Math.max(q.from, q.from + q.fns.length - 5);
        await dragOnto(band(first === q.from ? q.from : first), `#pile .card:not(.leaving)[data-at="${q.from - 1}"] .title`);
        merges++;
      } else { await page.keyboard.press("r"); tidies++; }
      check((await sig()) === s0, "moving cards leaves the walk as it was");
    } else if (before.length > 1) {
      let how = "out()";
      if (random() < 0.5) { how = await clickCross("#pile .card.top .close"); closes++; }
      else await ev(() => window.maquette.out());
      moves++;
      const after = await ev(() => window.maquette.state());
      const caller = before[before.length - 2];
      const now = after[after.length - 1];
      check(after.length === before.length - 1 && now.fn === caller.fn && now.cursor === caller.cursor && now.done,
            `out returns to the line of the call, the call walked (by ${how}: ${before.length} -> ${after.length})`);
      outs++;
    }
    await layoutRight();
    if (i % 4 === 0) await bubblesRight();
  }
  const end = await sig();
  const { now } = await ev(() => window.maquette.time());
  check(now === moves - backs, `one state per move (${now} states, ${moves} moves, ${backs} back)`);
  for (let i = 0; i < now; i++) await ev(() => window.maquette.back());
  check((await sig()) === start, "going back in time returns to the start");
  for (let i = 0; i < now; i++) await ev(() => window.maquette.forward());
  check((await sig()) === end, "the walk replays to the same place");

  // A long automatic walk from the start.
  for (let i = 0; i < now; i++) await ev(() => window.maquette.back());
  let ticks = 0, forks = 0;
  for (; ticks < 1500; ticks++) {
    if (await ev(() => window.maquette.choosing())) { forks++; await ev(() => window.maquette.choose(0)); continue; }
    await ev(() => window.maquette.tick());
  }
  const depth = (await ev(() => window.maquette.state())).length;
  await layoutRight();
  // The table, several piles. One pile first; down to depth 6, then up once: the
  // card on top on a walked call.
  await page.keyboard.press("r");
  await settled();
  check((await ev(() => window.maquette.piles())).length === 1 && !(await ev(() => window.maquette.place())), "R: one pile");
  for (let t = (await ev(() => window.maquette.time())).now; t > 0; t--) await ev(() => window.maquette.back());
  await ev(() => window.maquette.stepTo("compileMultiSignal"));
  for (let k = 0; k < 400 && (await ev(() => window.maquette.state())).length < 6; k++) {
    if (!(await ev(() => window.maquette.state().slice(-1)[0].done)) && await ev(() => window.maquette.enter())) continue;
    if (await ev(() => window.maquette.choosing())) { await ev(() => window.maquette.choose(0)); continue; }
    if (!(await ev(() => window.maquette.next()))) break;
  }
  await ev(() => window.maquette.out());
  await settled();
  const S0 = (await ev(() => window.maquette.state())).map((f) => f.fn);
  const into = () => ev(() => window.maquette.enter() || (!!window.maquette.choosing() && window.maquette.choose(0)));
  const piles = () => ev(() => window.maquette.piles());
  const place = () => ev(() => window.maquette.place());
  check(S0.length === 5, `down to depth 5 (${S0.length})`);
  let sig0 = await sig(), P;
  // The card on top dragged apart: a pile of its own.
  await dragBand(band(4), 380, 60);
  P = await piles();
  check(P.length === 2 && P[1].from === 4 && P[1].fns.join() === S0[4] && (await sig()) === sig0,
        "the card on top dragged: a pile of its own, the walk as it was");
  await layoutRight();
  // A call from it: laid on it, in its pile.
  await into();
  await settled();
  P = await piles();
  check(P.length === 2 && P[1].fns.length === 2 && P[1].fns[0] === S0[4], "a call from a card apart is laid on it");
  await layoutRight();
  // Back to the card it comes from: the pile emptied leaves its place.
  const at = { left: P[1].left, top: P[1].top };
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await settled();
  let pl = await place();
  check((await piles()).length === 1 && pl && pl.left === at.left && pl.top === at.top && pl.of === S0[3],
        "back to its card: an empty place where the pile was");
  await layoutRight();
  // Back in time: the piles as they were; and forward again.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await settled();
  P = await piles();
  check(P.length === 2 && P[1].fns.length === 2 && P[1].left === at.left, "back in time: the piles as they were");
  await layoutRight();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await settled();
  check(!!(await place()), "forward in time: the empty place again");
  // Into the call again: its card opens at the place.
  await into();
  await settled();
  P = await piles();
  check(P.length === 2 && P[1].left === at.left && P[1].top === at.top && P[1].fns.join() === S0[4] && !(await place()),
        "into the call again: its card opens at the place");
  await layoutRight();
  // A card in the middle of the first pile dragged: it takes the cards laid on it.
  sig0 = await sig();
  await dragBand(band(2), 40, 420);
  P = await piles();
  check(P.length === 3 && P[0].fns.join() === S0.slice(0, 2).join() && P[1].fns.join() === S0.slice(2, 4).join()
        && P[2].fns.join() === S0[4] && (await sig()) === sig0, "a card in the middle dragged: with the cards laid on it");
  await layoutRight();
  // Let go on the band of the card it comes from: laid on it again.
  await dragOnto(band(2), `#pile .card:not(.leaving)[data-at="1"] .title`);
  P = await piles();
  check(P.length === 2 && P[0].fns.length === 4 && (await sig()) === sig0, "a pile let go on its card's band: laid on it again");
  await layoutRight();
  // A pile apart moved by its first card: the whole pile goes.
  await into();
  await settled();
  const before = (await piles())[1];
  await dragBand(band(4), -120, 90);
  P = await piles();
  check(P.length === 2 && P[1].fns.length === 2 && P[1].fns.join() === before.fns.join() && P[1].left !== before.left,
        "a pile apart moved by its first card: the whole pile");
  await layoutRight();
  // A click on the band of the card at the top of the first pile returns there.
  await page.click(band(3));
  await settled();
  check((await ev(() => window.maquette.state())).length === 4 && !!(await place()),
        "a click on the band of the top card of a pile returns there, its place empty");
  await layoutRight();
  // The cross of the place: the next call opens on the card again.
  await page.click("#pile .place .close");
  check(!(await place()), "the cross of the place takes it away");
  await into();
  await settled();
  check((await piles()).length === 1, "then a call opens on its card");
  await layoutRight();
  // R: one pile again.
  await dragBand(band(4), 380, 60);
  await dragBand(band(0), 30, 30);
  check((await piles()).length === 2, "a pile apart, the first pile moved");
  sig0 = await sig();
  await page.click("#tidy");
  await settled();
  P = await piles();
  check(P.length === 1 && P[0].left === 12 && P[0].top === 12 && !(await place()) && (await sig()) === sig0,
        "ranger: one pile, where it was, the walk as it was");
  await layoutRight();
  const depth0 = (await ev(() => window.maquette.state())).length;
  if (depth0 > 1) {
    await page.click("#pile .card.under:not(.buried) .title .name");
    check((await ev(() => window.maquette.state())).length === 1 + (depth0 > 5 ? depth0 - 5 : 0),
          "a click on the band of a card below in the pile still returns there");
  }

  // B: the comments in place again, every line of the body; and back.
  await page.keyboard.press("b");
  await ev(() => new Promise((r) => requestAnimationFrame(r)));
  const inPlace = await ev(() => ({
    on: window.maquette.bubbles(), info: window.maquette.noteInfo(),
    shown: document.querySelectorAll("#pile .card.top pre .ln").length,
    bubbles: document.querySelectorAll("#pile .card.top .bubble").length,
  }));
  check(!inPlace.on && inPlace.shown === inPlace.info.lines && inPlace.bubbles === 0,
        `B: comments in place, ${inPlace.shown} of ${inPlace.info.lines} lines`);
  await page.keyboard.press("b");
  check(await ev(() => window.maquette.bubbles()), "B again: bubbles");
  console.log(`comments: ${all.lines} lines in ${all.functions} bodies, all with a line of code; ` +
              `${bubbleChecks} cards checked for marks and bubbles`);
  console.log(`${moves} random moves (${outs} out, ${closes} of them by the cross; ${rights} out by right), undone and replayed; ` +
              `${drags} cards moved, ${merges} piles laid back, ${tidies} times one pile; ${ticks} automatic steps, ${forks} choices; ` +
              `depth at the end ${depth}, deepest ${deepest}; failures ${failures}; page errors ${errors.length}`);
  if (errors.length) console.error(errors.slice(0, 3));
  await browser.close();
  process.exit(failures || errors.length ? 1 : 0);
})();

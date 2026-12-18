// Judge of the maquette of the pile of cards: every move is undone by going back
// in time, the walk replays to the same place, leaving a function (up, the cross
// of the top card, or right after its last step) returns to its caller on the
// line of the call, the call marked as walked, no more than five
// cards are shown and the deeper ones are counted, no comment is lost when the
// comments are put apart in bubbles (every line marked that has some, the bubble
// of the cursor shown when its line has one, and B gives all the lines back),
// a card copied onto the table (its band dragged away, or P) leaves the walk
// as it is, and so do a click on a call in a copy and closing copies, while a
// click on the band of a card below still returns there, and a long automatic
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
  // The cards shown: the last five of the pile; the deepest one shown counts the others.
  const shownRight = async () => {
    const r = await ev(() => ({
      depth: window.maquette.state().length,
      shown: document.querySelectorAll("#pile .card:not(.buried):not(.leaving)").length,
      mark: [...document.querySelectorAll("#pile .card:not(.leaving) .hidden-below")].map((m) => m.textContent).join(""),
    }));
    const hidden = Math.max(0, r.depth - 5);
    deepest = Math.max(deepest, r.depth);
    check(r.shown === Math.min(r.depth, 5), `${r.shown} cards shown at depth ${r.depth}`);
    check(hidden ? r.mark.startsWith("+ " + hidden + " ") : r.mark === "", `"${r.mark}" for ${hidden} hidden`);
  };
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
    else if (r < 0.85) {
      if (await ev(() => window.maquette.enter())) moves++;
      else if (await ev(() => window.maquette.choosing())) { if (await ev(() => window.maquette.choose(0))) moves++; }
      else if (!(await ev(() => window.maquette.next()))) { await ev(() => window.maquette.back()); backs++; }
      else moves++;
    } else if (before.length > 1) {
      if (random() < 0.5) { await page.click("#pile .card.top .close"); await page.mouse.move(0, 0); closes++; }
      else await ev(() => window.maquette.out());
      moves++;
      const after = await ev(() => window.maquette.state());
      const caller = before[before.length - 2];
      const now = after[after.length - 1];
      check(after.length === before.length - 1 && now.fn === caller.fn && now.cursor === caller.cursor && now.done,
            "out returns to the line of the call, the call walked");
      outs++;
    }
    await shownRight();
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
  await shownRight();
  // The table: copies of cards, which leave the walk alone.
  for (let k = 0; k < 400 && (await ev(() => window.maquette.state())).length < 3; k++) {
    if (await ev(() => window.maquette.enter())) continue;
    if (await ev(() => window.maquette.choosing())) { await ev(() => window.maquette.choose(0)); continue; }
    if (!(await ev(() => window.maquette.next()))) break;
  }
  await page.waitForTimeout(900);
  const sig0 = await sig();
  const bands = await page.$$("#pile .card.under:not(.buried) .title .name");
  const r0 = await bands[bands.length - 1].boundingBox();
  await page.mouse.move(r0.x + 8, r0.y + r0.height / 2);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(r0.x + 8 + 40 * k, r0.y + r0.height / 2 + 8 * k);
  await page.mouse.up();
  await page.waitForTimeout(300);
  let copies = await ev(() => window.maquette.copies());
  check(copies.length === 1 && (await sig()) === sig0, `a band dragged: ${copies.length} copy, the walk as it was`);
  const inCopy = await page.$("#table .card a.call");
  if (inCopy) { await inCopy.click(); await page.waitForTimeout(200); }
  check((await sig()) === sig0, "a click on a call in a copy leaves the walk as it was");
  await page.mouse.move(0, 0);
  await page.keyboard.press("p");
  copies = await ev(() => window.maquette.copies());
  const topFn = (await ev(() => window.maquette.state())).slice(-1)[0].fn;
  check(copies.length === 2 && copies[1].fn === topFn, "P copies the card on top");
  await page.click("#unpin");
  check((await ev(() => window.maquette.copies())).length === 0 && (await sig()) === sig0,
        "the copies taken away, the walk as it was");
  const depth0 = (await ev(() => window.maquette.state())).length;
  await page.click("#pile .card.under:not(.buried) .title .name");
  check((await ev(() => window.maquette.state())).length === 1 + (depth0 > 5 ? depth0 - 5 : 0),
        "a click on the band of a card below still returns there");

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
  console.log(`${moves} random moves (${outs} out, ${closes} of them by the cross; ${rights} out by right), undone and replayed; ${ticks} automatic steps, ${forks} choices; ` +
              `depth at the end ${depth}, deepest ${deepest}; failures ${failures}; page errors ${errors.length}`);
  if (errors.length) console.error(errors.slice(0, 3));
  await browser.close();
  process.exit(failures || errors.length ? 1 : 0);
})();

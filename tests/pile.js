// Judge of the maquette of the pile of cards: every move is undone by going back
// in time, the walk replays to the same place, leaving a function (up, the cross
// of the top card, or right after its last step) returns to its caller on the
// line of the call, the call marked as walked, no more than five
// cards are shown and the deeper ones are counted, no comment is lost when the
// comments are put apart in bubbles (every line marked that has some, the bubble
// of the cursor shown when its line has one, and B gives all the lines back),
// a card moved by its band is the card itself, never a copy (one card for each
// function at work, at every move), it leaves the walk as it is and goes on
// following it, it stays on the table, visited, once its function is left,
// until its cross or R takes it away, and is taken up again where it lies when
// the walk goes into the same call, a click on the band of a card below
// still returns there, and a long automatic walk raises no error.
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
  // The cards shown: the last five of those in the pile (the others are on the
  // table); the deepest one shown counts the others. One card for each function
  // at work, and no other.
  const shownRight = async () => {
    const r = await ev(() => ({
      depth: window.maquette.state().length,
      laid: window.maquette.table().filter((t) => !t.visited).length,
      live: window.maquette.live(),
      shown: document.querySelectorAll("#pile .card:not(.buried):not(.leaving):not(.placed)").length,
      mark: [...document.querySelectorAll("#pile .card:not(.leaving) .hidden-below")].map((m) => m.textContent).join(""),
    }));
    const kept = r.depth - r.laid, hidden = Math.max(0, kept - 5);
    deepest = Math.max(deepest, r.depth);
    check(r.shown === Math.min(kept, 5), `${r.shown} cards shown in the pile at depth ${r.depth}, ${r.laid} laid out`);
    check(hidden ? r.mark.startsWith("+ " + hidden + " ") : r.mark === "", `"${r.mark}" for ${hidden} hidden`);
    check(r.live.cards === r.live.frames && r.live.each, `${r.live.cards} cards at work for ${r.live.frames} functions`);
  };
  // The cards at rest: none brought in or taken away (the mouse aims where they lie).
  const settled = () => ev(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  // A band dragged by the mouse, by (dx, dy), in ten moves.
  const dragBand = async (selector, dx, dy) => {
    await settled();
    const band = await page.$(selector);
    await band.scrollIntoViewIfNeeded();
    const r = await band.boundingBox();
    const x = r.x + Math.min(8, r.width / 2), y = r.y + r.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(x + dx * k / 10, y + dy * k / 10);
    await page.mouse.up();
    await page.mouse.move(0, 0);
  };
  // A cross clicked by the mouse where it is in sight; under a card laid over
  // it, by the button itself.
  const clickCross = async (selector) => {
    await settled();
    const b = await (await page.$(selector)).boundingBox();
    const seen = await ev(([sel, x, y]) => {
      const at = document.elementFromPoint(x, y);
      return !!at && at.closest(".close") === document.querySelector(sel);
    }, [selector, b.x + b.width / 2, b.y + b.height / 2]);
    if (seen) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    else await page.$eval(selector, (e) => e.click());
    await page.mouse.move(0, 0);
  };
  let drags = 0, tidies = 0;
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
    } else if (r < 0.88) {                         // a card moved, or all put back: the walk as it was
      const s0 = await sig();
      if (r < 0.87) {
        await dragBand("#pile .card.top .title .name", 600 * random() - 300, 300 * random() - 100);
        await page.waitForTimeout(50);
        check((await ev(() => document.querySelector("#pile .card.top").classList.contains("placed"))),
              "the card on top, dragged, is laid on the table");
        drags++;
      } else { await page.keyboard.press("r"); tidies++; }
      check((await sig()) === s0, "moving cards leaves the walk as it was");
    } else if (before.length > 1) {
      if (random() < 0.5) { await clickCross("#pile .card.top .close"); closes++; }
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
  // The table: a card moved is the card itself. Down to depth 3 first.
  await page.keyboard.press("r");
  await page.waitForTimeout(500);
  check((await ev(() => window.maquette.table())).length === 0, "R: no card left on the table");
  for (let k = 0; k < 400 && (await ev(() => window.maquette.state())).length < 3; k++) {
    if (await ev(() => window.maquette.enter())) continue;
    if (await ev(() => window.maquette.choosing())) { await ev(() => window.maquette.choose(0)); continue; }
    if (!(await ev(() => window.maquette.next()))) break;
  }
  await page.waitForTimeout(900);
  const sig0 = await sig(), state0 = await ev(() => window.maquette.state());
  const n0 = state0.length, topFn = state0[n0 - 1].fn, callerFn = state0[n0 - 2].fn;
  const count = (fn) => ev((q) => [...document.querySelectorAll("#pile .card:not(.leaving) .title .name")]
    .filter((e) => e.textContent === q).length, fn);
  const before0 = await count(topFn);
  await dragBand("#pile .card.top .title .name", 380, 60);
  await page.waitForTimeout(300);
  let table = await ev(() => window.maquette.table());
  check((await sig()) === sig0 && table.length === 1 && table[0].fn === topFn && !table[0].visited,
        "the card on top dragged: laid on the table, the walk as it was");
  check((await count(topFn)) === before0, `the card on top dragged: ${await count(topFn)} card(s) of ${topFn}, as before`);
  await shownRight();
  const below = await ev(() => { const c = [...document.querySelectorAll("#pile .card:not(.placed):not(.buried):not(.leaving)")];
    return c.length ? c[c.length - 1].querySelector(".title .name").textContent : null; });
  check(below === callerFn, `the pile shows the caller beside the card moved (${below})`);
  await page.keyboard.press("ArrowRight");
  let state = await ev(() => window.maquette.state());
  table = await ev(() => window.maquette.table());
  if (state.length === n0) {
    check(table[0].cursor === state[n0 - 1].cursor && !table[0].visited &&
          (await ev(() => document.querySelector("#pile .card.top").classList.contains("placed"))),
          "→ moves the cursor in the card moved, where it lies");
    await page.keyboard.press("ArrowUp");
    state = await ev(() => window.maquette.state());
    table = await ev(() => window.maquette.table());
  }
  await page.waitForTimeout(500);
  check(state.length === n0 - 1 && table.length === 1 && table[0].visited && table[0].fn === topFn,
        "out of the function of the card moved: the card stays on the table, visited");
  await shownRight();
  // Into the same call again: the card taken up where it lies, no second one.
  const lay1 = table[0];
  await ev(() => window.maquette.enter() || (window.maquette.choosing() && window.maquette.choose(0)));
  await page.waitForTimeout(900);
  table = await ev(() => window.maquette.table());
  check(table.length === 1 && !table[0].visited && table[0].left === lay1.left && table[0].top === lay1.top &&
        (await count(topFn)) === 1, `into the same call again: its card taken up where it lies (${await count(topFn)} card)`);
  await shownRight();
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(500);
  const sig1 = await sig();
  await clickCross("#pile .card.visited .close");
  await page.waitForTimeout(500);
  check((await ev(() => window.maquette.table())).length === 0 && (await sig()) === sig1 &&
        (await ev(() => document.querySelectorAll("#pile .card.visited").length)) === 0,
        "the cross of a visited card takes it away, the walk as it was");
  // A card below moved, then its band clicked: back there, the card where it lies.
  await ev(() => window.maquette.enter()) || (await ev(() => window.maquette.choosing())) && (await ev(() => window.maquette.choose(0)));
  await page.waitForTimeout(900);
  const sig2 = await sig(), n2 = (await ev(() => window.maquette.state())).length;
  const under = "#pile .card.under:not(.buried):not(.placed)";
  const name2 = await ev((sel) => { const c = [...document.querySelectorAll(sel)]; return c[c.length - 1].querySelector(".title .name").textContent; }, under);
  await page.$$eval(under, (c) => c.forEach((e, k) => e.classList.toggle("drag-me", k === c.length - 1)));
  await dragBand(".drag-me .title .name", 420, 140);
  await page.waitForTimeout(300);
  table = await ev(() => window.maquette.table());
  check((await sig()) === sig2 && table.length === 1 && table[0].fn === name2 && !table[0].visited,
        "a card below dragged: laid on the table, the walk as it was");
  await shownRight();
  await page.click("#pile .card.placed.under .title .name");
  state = await ev(() => window.maquette.state());
  check(state.length === n2 - 1 && state[state.length - 1].fn === name2 &&
        (await ev(() => document.querySelector("#pile .card.top").classList.contains("placed"))),
        "a click on the band of a card laid on the table returns there; the card stays where it lies");
  await page.waitForTimeout(500);
  await shownRight();
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(500);
  check((await ev(() => window.maquette.table())).filter((t) => t.visited).length === 1, "up: the card stays, visited");
  const sig3 = await sig();
  await page.click("#tidy");
  await page.waitForTimeout(500);
  check((await ev(() => window.maquette.table())).length === 0 && (await sig()) === sig3 &&
        (await ev(() => document.querySelectorAll("#pile .card.placed, #pile .card.visited").length)) === 0,
        "ranger: the cards back in the pile, the visited ones taken away, the walk as it was");
  await shownRight();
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
              `${drags} cards moved, ${tidies} times put back; ${ticks} automatic steps, ${forks} choices; ` +
              `depth at the end ${depth}, deepest ${deepest}; failures ${failures}; page errors ${errors.length}`);
  if (errors.length) console.error(errors.slice(0, 3));
  await browser.close();
  process.exit(failures || errors.length ? 1 : 0);
})();

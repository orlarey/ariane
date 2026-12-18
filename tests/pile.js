// Judge of the maquette of the pile of cards: every move is undone by going back
// in time, the walk replays to the same place, leaving a function (Escape, the
// cross of the top card, or the automatic walk after its last step) returns to
// its caller on the line of the call, the call marked as walked; up and down go
// from line to line among the lines shown (the comment lines skipped in bubbles),
// the walk and the time as they were; right and left go from call to call in the
// order of the text, on one line too, and stop at the first and the last; Enter
// goes into the call of the line and does nothing on a line without one; Escape
// closes the chooser of a method first; Ctrl+Z and Ctrl+Shift+Z undo and redo;
// the gamepad does the same by its buttons; no more than five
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
        if (after.length < before.length) {          // after the last step: out
          const caller = before[before.length - 2], now = after[after.length - 1];
          check(after.length === before.length - 1 && now.fn === caller.fn && now.cursor === caller.cursor && now.done,
                "next after the last step (as the automatic walk does) returns to the line of the call");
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
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await settled();
  let pl = await place();
  check((await piles()).length === 1 && pl && pl.left === at.left && pl.top === at.top && pl.of === S0[3],
        "back to its card: an empty place where the pile was");
  await layoutRight();
  // Back in time: the piles as they were; and forward again.
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await settled();
  P = await piles();
  check(P.length === 2 && P[1].fns.length === 2 && P[1].left === at.left, "back in time: the piles as they were");
  await layoutRight();
  await page.keyboard.press("Control+Shift+Z");
  await page.keyboard.press("Control+Shift+Z");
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

  // The keys, from the start of the walk. What is read after each key: the line
  // read and its call, the time, the walk, the depth, the title of the sheet, the
  // lines shown in the card at work.
  for (let t = (await ev(() => window.maquette.time())).now; t > 0; t--) await ev(() => window.maquette.back());
  await rest();
  await settled();
  const R = () => ev(() => ({
    rd: window.maquette.reading(), t: window.maquette.time().now, sig: window.maquette.signature(),
    st: window.maquette.state(), choosing: window.maquette.choosing(),
    h2: (document.querySelector("#sheet h2") || {}).textContent || "",
    shown: [...document.querySelectorAll("#pile .card.top pre .ln")].map((x) => Number(x.dataset.i)),
    progress: (document.querySelector("#pile .card.top .progress") || {}).textContent || "",
  }));
  const press = async (k) => { await page.keyboard.press(k); return R(); };
  let lineMoves = 0, callMoves = 0, sameLine = 0, skipped = 0;
  // Up or down to the end, one line shown at a time; the walk and the time stay.
  const lineWalk = async (dir) => {
    let a = await R();
    for (let g = 0; g < 3000; g++) {
      const b = await press(dir > 0 ? "ArrowDown" : "ArrowUp");
      check(b.t === a.t && b.sig === a.sig, "up and down leave the walk and the time as they were");
      check(b.rd.marked === b.rd.index, `the line marked is the line read (${b.rd.marked}, ${b.rd.index})`);
      check(b.rd.here === null || b.rd.here === b.rd.step, "the call marked is the call of the line");
      check(b.rd.step === null ? b.h2.startsWith("Ligne " + b.rd.line + " : aucun appel")
                               : b.h2.startsWith("Au curseur, l. " + b.rd.line + " : " + b.rd.name), `the sheet says the line: ${b.h2}`);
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
  // Right or left to the end, one call at a time; each a move in time.
  const callWalk = async (dir) => {
    let a = await R();
    for (let g = 0; g < 3000; g++) {
      const b = await press(dir > 0 ? "ArrowRight" : "ArrowLeft");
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
  // In bubbles, then with the comments in place: every line in turn.
  let r0 = await lineWalk(1);
  r0 = await lineWalk(-1);
  check(r0.rd.index === r0.shown[0], "back up on the first line");
  const commentSkips = skipped;
  await page.keyboard.press("b");
  await settled();
  skipped = 0;
  r0 = await lineWalk(1);
  check(skipped === 0 && r0.shown.length === (await ev(() => window.maquette.noteInfo().lines)), "comments in place: every line in turn");
  await lineWalk(-1);
  await page.keyboard.press("b");
  await settled();
  // Enter on a line without a call: nothing; right: to the first call.
  r0 = await R();
  let r1 = r0.rd.step === null ? await press("Enter") : r0;
  check(r1.sig === r0.sig && r1.t === r0.t && !r1.choosing, "Enter on a line without a call: nothing");
  r1 = await press("ArrowRight");
  check(r1.rd.step === 0, "right from the first line: the first call");
  // Right to the last call of the entry (two of them on one line), left to the first.
  const nRoot = Number((/sur (\d+)/.exec(r1.progress) || [0, 0])[1]);
  r1 = await callWalk(1);
  check(r1.rd.step === nRoot - 1, `right to the last call of the entry (${r1.rd.step + 1} of ${nRoot})`);
  r1 = await callWalk(-1);
  check(r1.rd.step === 0, "left to the first call of the entry");
  // To the virtual call of the entry, into it by the chooser: Escape closes the
  // chooser alone; down and Enter take the second method, Ctrl+Z undoes it, 1 the first.
  for (let g = 0; g < 50 && r1.rd.name !== "compileMultiSignal"; g++) r1 = await press("ArrowRight");
  let r2 = await press("Enter");
  let forked = false;
  if (r2.choosing) {
    forked = true;
    const methods = r2.choosing;
    r2 = await press("Escape");
    check(!r2.choosing && r2.sig === r1.sig && r2.st.length === 1, "Escape closes the chooser, and only it");
    await press("Enter");
    await press("ArrowDown");
    r2 = await press("Enter");
    check(r2.st.length === 2 && r2.st[1].fn === methods[1], `down and Enter: the second method (${r2.st[1] && r2.st[1].fn})`);
    r2 = await press("Control+z");
    check(r2.sig === r1.sig, "Ctrl+Z: back before the call");
    await press("Enter");
    r2 = await press("1");
    check(r2.st.length === 2 && r2.st[1].fn === methods[0], "1: the first method");
  }
  check(forked, "a virtual call to choose on the way");
  await settled();
  // In the callee: right to the last call, left to the first.
  r2 = await R();
  const n = Number((/sur (\d+)/.exec(r2.progress) || [0, 0])[1]);
  r2 = await callWalk(1);
  check(r2.rd.step === n - 1, `right to the last call (${r2.rd.step + 1} of ${n})`);
  r2 = await callWalk(-1);
  check(r2.rd.step === 0, "left to the first call");
  // From a line without a call: right to the first call after it, left to the last before.
  const bare = await toBare();
  if (bare) {
    const l = bare.rd.line;
    const a = await press("ArrowRight");
    const b = await press("ArrowLeft");
    check(a.rd.line > l && b.rd.line < l && b.rd.step === a.rd.step - 1, `right from line ${l}: the first call after it (${a.rd.line})`);
    let c = await R();
    for (let g = 0; g < 400 && c.rd.line !== l; g++) c = await press("ArrowDown");
    const d = await press("ArrowLeft");
    const e = await press("ArrowRight");
    check(c.rd.line === l && d.rd.line < l && e.rd.line > l && e.rd.step === d.rd.step + 1, `left from line ${l}: the last call before it (${d.rd.line})`);
    if (await toBare()) {
      const f = await press("Enter");
      check(f.sig === e.sig && !f.choosing, "Enter on a line without a call: nothing");
    }
  }
  check(!!bare, "a line without a call in the callee");
  // Enter on the line of a call: into it, the cursor of the caller on it; Escape
  // back there, the call walked; a line moved, then Ctrl+Z: the line of the cursor again.
  r2 = await press("ArrowLeft");                   // from the line without a call: the call before it
  if (r2.rd.step === null) r2 = await press("ArrowRight");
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
  check(sameLine > 0, `right and left on a line with several calls (${sameLine})`);
  check(commentSkips > 0, `comment lines skipped in bubbles (${commentSkips})`);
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
  // Left, right, left: a call before, the next one (unless it was the last), the one before again.
  const g2 = await button(14);
  const last = g2.rd.step === Number((/sur (\d+)/.exec(g2.progress) || [0, 0])[1]) - 1;
  const g2b = await button(15);
  const g3 = await button(14);
  check(g2.rd.step !== null && (last ? g2b.sig === g2.sig : g2b.rd.step === g2.rd.step + 1 && g2b.t === g2.t + 1)
        && (g2b.rd.step === 0 ? g3.sig === g2b.sig : g3.rd.step === g2b.rd.step - 1 && g3.t === g2b.t + 1),
        `gamepad, left and right: from call to call (${g2.rd.step}, ${g2b.rd.step}, ${g3.rd.step})`);
  let g4 = await button(0);
  if (g4.choosing) g4 = await button(0);
  check(g4.st.length === g3.st.length + 1, "gamepad, A: into the call");
  await settled();
  const g5 = await button(1);
  check(g5.st.length === g3.st.length && g5.st[g5.st.length - 1].done, "gamepad, B: out of it");
  const g6 = await button(2);
  const g7 = await button(3);
  check(g6.t === g5.t - 1 && g7.sig === g5.sig, "gamepad, X and Y: back and forward in time");
  console.log(`keys: ${lineMoves} lines, ${callMoves} calls (${sameLine} on the same line), ${commentSkips} skips of comment lines`);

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
  console.log(`${moves} random moves (${outs} out, ${closes} of them by the cross; ${rights} out after the last step), undone and replayed; ` +
              `${drags} cards moved, ${merges} piles laid back, ${tidies} times one pile; ${ticks} automatic steps, ${forks} choices; ` +
              `depth at the end ${depth}, deepest ${deepest}; failures ${failures}; page errors ${errors.length}`);
  if (errors.length) console.error(errors.slice(0, 3));
  await browser.close();
  process.exit(failures || errors.length ? 1 : 0);
})();

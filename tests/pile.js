// Judge of the maquette of the pile of cards: every move is undone by going back
// in time, the walk replays to the same place, leaving a function returns to its
// caller past the call, and a long automatic walk raises no error.
//
//   node tests/pile.js pile.html
//
// The page is a standalone page that extract/codemodel.py writes with
// --page maquettes/pile/index.html. Needs Playwright and a Chromium.
const { chromium } = require("playwright");
const path = require("path");

(async () => {
  const file = process.argv[2];
  if (!file) { console.error("usage: node tests/pile.js PAGE.html"); process.exit(2); }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + path.resolve(file));
  const ev = (f, a) => page.evaluate(f, a);
  const sig = () => ev(() => window.pile.signature());
  let failures = 0;
  const check = (ok, what) => { if (!ok) { failures++; console.error("FAILED:", what); } };

  // A random walk; a virtual call to choose takes the first method.
  const start = await sig();
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let moves = 0, backs = 0;
  for (let i = 0; i < 600; i++) {
    const r = random();
    const before = await ev(() => window.pile.state());
    const shallow = before.length <= 2;
    if (r < 0.4 && !shallow) { if (await ev(() => window.pile.next())) moves++; }
    else if (r < 0.85) {
      if (await ev(() => window.pile.enter())) moves++;
      else if (await ev(() => window.pile.choosing())) { if (await ev(() => window.pile.choose(0))) moves++; }
      else if (!(await ev(() => window.pile.next()))) { await ev(() => window.pile.back()); backs++; }
      else moves++;
    } else if (before.length > 1) {
      await ev(() => window.pile.out());
      moves++;
      const after = await ev(() => window.pile.state());
      const caller = before[before.length - 2];
      check(after.length === before.length - 1 && after[after.length - 1].fn === caller.fn
            && after[after.length - 1].cursor === caller.cursor + 1, "out returns past the call");
    }
  }
  const end = await sig();
  const { now } = await ev(() => window.pile.time());
  check(now === moves - backs, `one state per move (${now} states, ${moves} moves, ${backs} back)`);
  for (let i = 0; i < now; i++) await ev(() => window.pile.back());
  check((await sig()) === start, "going back in time returns to the start");
  for (let i = 0; i < now; i++) await ev(() => window.pile.forward());
  check((await sig()) === end, "the walk replays to the same place");

  // A long automatic walk from the start.
  for (let i = 0; i < now; i++) await ev(() => window.pile.back());
  let ticks = 0, forks = 0;
  for (; ticks < 1500; ticks++) {
    if (await ev(() => window.pile.choosing())) { forks++; await ev(() => window.pile.choose(0)); continue; }
    await ev(() => window.pile.tick());
  }
  const depth = (await ev(() => window.pile.state())).length;
  console.log(`${moves} random moves, undone and replayed; ${ticks} automatic steps, ${forks} choices; ` +
              `depth at the end ${depth}; failures ${failures}; page errors ${errors.length}`);
  if (errors.length) console.error(errors.slice(0, 3));
  await browser.close();
  process.exit(failures || errors.length ? 1 : 0);
})();

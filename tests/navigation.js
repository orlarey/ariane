// Judge of the navigation: every arrow is undone by the opposite arrow, and the
// browser history undoes a jump exactly.
//
//   node tests/navigation.js ariane.html
//
// The page is a standalone page that extract/timetree.py or extract/codemodel.py
// writes with --html.
// Needs Playwright and a Chromium.
const { chromium } = require("playwright");
const path = require("path");

(async () => {
  const page_ = process.argv[2];
  if (!page_) { console.error("usage: node tests/navigation.js PAGE.html"); process.exit(2); }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + path.resolve(page_));
  const cur = () => page.evaluate(() => window.ariane.current());
  const go = (d) => page.evaluate((d) => window.ariane.go(d), d);
  const opposite = { right: "left", left: "right", up: "down", down: "up" };

  let checked = 0, failed = 0, seed = 12345;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 2000; i++) {
    const d = ["right", "left", "up", "down"][Math.floor(random() * 4)];
    const x = await cur();
    if (await go(d)) {
      await go(opposite[d]);
      checked++;
      if ((await cur()) !== x) { failed++; console.error("not undone:", d, "from", x, "to", await cur()); }
      await go(d);
    }
  }

  await page.evaluate(() => window.ariane.jump("/"));
  const before = await cur();
  await page.evaluate(() => window.ariane.jump(window.ariane.children("/")[0]));
  const after = await cur();
  await page.goBack();
  await page.waitForTimeout(100);
  const back = await cur();
  const historyOk = after !== before && back === before;

  console.log(`${checked} moves undone by the opposite arrow, ${failed} not; ` +
              `history: ${historyOk ? "ok" : "FAILED"}; page errors: ${errors.length}`);
  await browser.close();
  process.exit(failed || !historyOk || errors.length ? 1 : 0);
})();

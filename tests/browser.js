// The browser of the judges, by the name in BROWSER:
//   chromium  that of Playwright, if nothing is said
//   firefox   an ordinary Firefox, the one of Mozilla and not a build made for tests (FIREFOX: where it is)
//   webkit    WebKitGTK, the engine of Safari: see webkit.js
const { chromium, firefox } = require("playwright");

const name = process.env.BROWSER || "chromium";
exports.name = name;
exports.launch = () => {
  if (name === "chromium") return chromium.launch();
  if (name === "firefox") return firefox.launch({ channel: "moz-firefox", executablePath: process.env.FIREFOX || "/usr/bin/firefox" });
  if (name === "webkit") return require("./webkit.js").launch();
  throw new Error("BROWSER is chromium, firefox or webkit, not " + name);
};

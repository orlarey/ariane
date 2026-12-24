// The program of the page: it opens a view and listens to the user.

import { surface, Square, Circle, type Shape } from "@petit/lib";
import { area } from "@petit/lib/forms";
import * as store from "./store";
import settings, { Mode, type Options } from "./settings";
import "./style";
import type { Unused } from "./unused";

const shapes: Shape[] = [new Square(2), new Circle()];
let count = 0; // how many times it was opened

/* What the page answers to: one function for each word. */
const answers: Record<string, () => void> = {
  open() { openView("first"); },
  "close all": () => closeAll(),
  forget: store.clear,
  unit: 1 as never,
};

/**
 * Opens a view.
 * @param name its file in views/
 */
export async function openView(name: string, options?: Options) {
  count++;
  const view = await import(`./views/${name}.ts?v=${count}`);
  view.show();
  if (options?.mode === Mode.Quiet) {
    store.save(name);
  } else {
    for (const s of shapes) report(s);
  }
}

function report(s: Shape) {
  const line = s.name + surface(s) + area(s);
  s.onChange?.(s);
  function close() { console.log(line); }
  return { line, close };
}

const closeAll = () => {
  const { close, line: said } = report(shapes[0]);
  close();
  said.length > 3 ? store.save(said) : store.clear();
};

document.addEventListener("keydown", (e) => {
  if (e.key === "o") answers.open();
  answers[e.key]?.();
});
window.addEventListener("resize", closeAll);

const listener: Shape = { name: "listener", area: () => 0, onChange(s) { store.save(s.name); } };
report(listener);

(async () => {
  const { heavy } = await import("./heavy");
  heavy();
  const all = await import("./late");
  store.keep(all);
  new Worker(new URL("./work/worker.js", import.meta.url), { type: "module" });
})();

export type { Unused };
export default settings;

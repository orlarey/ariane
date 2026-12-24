import type { Options } from "./settings";

const kept = new Map<string, string>();
export const limits = { most: 10, least: 1 };

export function save(text: string): void;
export function save(text: number): void;
export function save(text: string | number) {
  if (kept.size < limits.most) kept.set(String(text), "");
}

export const clear = () => kept.clear();

export function keep(what: unknown, _: Options | null = null) { return what; }

class Counter {
  #n = 0;
  static made = 0;
  get value() { return this.#n; }
  set value(n) { this.#n = n; }
  step() { this.value = this.value + 1; return this; }
}
export const counter = new Counter();

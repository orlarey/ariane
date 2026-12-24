import type { Shape } from "./shape.js";

/** The area of a shape, whatever it is. */
export function area(s: Shape): number {
  return s.area();
}

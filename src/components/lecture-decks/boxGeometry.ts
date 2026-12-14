// Boxes on a slide, in 0 to 1000 units across and down, top left to bottom right.

import type { Box } from "../../services/lectureDecks";

/** Smallest box side, in 0 to 1000 units. */
export const MIN_SIDE = 20;

export const clampUnit = (v: number) => Math.max(0, Math.min(1000, Math.round(v)));

/** Keep a box inside the slide, corners in order, and at least MIN_SIDE on each side. */
export function fixBox([x0, y0, x1, y1]: Box): Box {
  let left = clampUnit(Math.min(x0, x1));
  let top = clampUnit(Math.min(y0, y1));
  let right = clampUnit(Math.max(x0, x1));
  let bottom = clampUnit(Math.max(y0, y1));
  if (right - left < MIN_SIDE) {
    right = Math.min(1000, left + MIN_SIDE);
    left = right - MIN_SIDE;
  }
  if (bottom - top < MIN_SIDE) {
    bottom = Math.min(1000, top + MIN_SIDE);
    top = bottom - MIN_SIDE;
  }
  return [left, top, right, bottom];
}

/** Move a whole box by dx, dy without leaving the slide. */
export function moveBox([x0, y0, x1, y1]: Box, dx: number, dy: number): Box {
  const mx = Math.max(-x0, Math.min(1000 - x1, dx));
  const my = Math.max(-y0, Math.min(1000 - y1, dy));
  return [x0 + mx, y0 + my, x1 + mx, y1 + my];
}

export function describeBox(n: number, [x0, y0, x1, y1]: Box): string {
  return `Box ${n}: left ${x0}, top ${y0}, right ${x1}, bottom ${y1}`;
}

let counter = 0;
/** A key for a box that has no diagram id yet. */
export const newBoxKey = () => `new-${Date.now().toString(36)}-${(counter += 1)}`;

import { expect, it } from "vitest";
import { medalOutline } from "./medal-shape";

it("gives each tier an outline of its own, inside its box", () => {
  const outlines = (["bronze", "silver", "gold", "platinum"] as const).map(
    (tier) => medalOutline(tier, 48),
  );

  expect(new Set(outlines).size).toBe(4);

  for (const outline of outlines) {
    const values = outline.match(/[\d.]+/g)!.map(Number);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...values)).toBeLessThanOrEqual(98);
  }
});

it("leaves what isn't earned round", () => {
  expect(medalOutline(null, 48)).toBe(medalOutline("bronze", 48));
});

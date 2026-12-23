import { describe, expect, it } from "vitest";
import { barHeight, ratingAt } from "./rating-wave";

const WIDTH = 200;

describe("ratingAt", () => {
  it("reaches both ends of the scale", () => {
    expect(ratingAt(0, WIDTH)).toBe(0);
    expect(ratingAt(WIDTH, WIDTH)).toBe(10);
  });

  it("stays on the scale when the pointer leaves the track", () => {
    expect(ratingAt(-40, WIDTH)).toBe(0);
    expect(ratingAt(WIDTH + 40, WIDTH)).toBe(10);
  });

  it("gives every bar its own half point", () => {
    const bar = WIDTH / 20;
    const picked = Array.from({ length: 20 }, (_, i) =>
      ratingAt((i + 0.5) * bar, WIDTH),
    );

    expect(picked).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) / 2));
  });
});

describe("barHeight", () => {
  const still = { crest: 12, unset: false, hovered: false, ripple: Infinity };

  it("peaks at the rating", () => {
    const heights = Array.from({ length: 20 }, (_, i) =>
      barHeight(i, 20, still),
    );

    expect(heights.indexOf(Math.max(...heights))).toBe(11);
  });

  it("never outgrows the wave, even with a ripple on the crest", () => {
    for (let i = 0; i < 20; i++) {
      expect(
        barHeight(i, 20, { ...still, hovered: true, ripple: 0.6 }),
      ).toBeLessThanOrEqual(1);
    }
  });
});

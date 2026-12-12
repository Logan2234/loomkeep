import { describe, expect, it } from "vitest";
import { dominant } from "./poster-tint";
import { nextTierLot, tierOf } from "./starter-deck";

describe("tierOf", () => {
  it("frames the lots in bronze from 3, silver from 5, gold from 10", () => {
    expect([1, 2, 3, 4, 5, 9, 10, 40].map(tierOf)).toEqual([
      null,
      null,
      "bronze",
      "bronze",
      "silver",
      "silver",
      "gold",
      "gold",
    ]);
  });

  it("names the lot of the next frame, none past gold", () => {
    expect(nextTierLot(1)).toBe(3);
    expect(nextTierLot(3)).toBe(5);
    expect(nextTierLot(7)).toBe(10);
    expect(nextTierLot(10)).toBeNull();
  });
});

describe("dominant", () => {
  const pixels = (...rgb: [number, number, number][]) =>
    new Uint8ClampedArray(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));

  it("takes the colourful pixels' hue, ignoring greys", () => {
    expect(dominant(pixels([200, 30, 30], [128, 128, 128], [10, 10, 10]))).toBe(
      "hsl(0 70% 60%)",
    );
  });

  it("has nothing to say of a grey poster", () => {
    expect(dominant(pixels([128, 128, 128], [20, 20, 20]))).toBeNull();
  });
});

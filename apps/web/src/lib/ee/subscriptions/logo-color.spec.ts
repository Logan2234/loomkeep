import { describe, expect, it } from "vitest";
import { vividColor } from "./logo-color";

function pixels(...colors: [number, number, number, number][]) {
  return new Uint8ClampedArray(colors.flat());
}

describe("vividColor", () => {
  it("takes a logo's brand colour, not its dark background", () => {
    const netflixRed: [number, number, number, number] = [229, 9, 20, 255];
    const black: [number, number, number, number] = [0, 0, 0, 255];
    expect(vividColor(pixels(netflixRed, black, black, netflixRed))).toBe(
      "rgb(229 9 20)",
    );
  });

  it("gives nothing for a black and white wordmark", () => {
    expect(
      vividColor(
        pixels([0, 0, 0, 255], [255, 255, 255, 255], [128, 128, 128, 255]),
      ),
    ).toBeNull();
  });
});

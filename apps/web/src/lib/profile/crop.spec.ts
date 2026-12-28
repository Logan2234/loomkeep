import { describe, expect, it } from "vitest";
import { centered, dragged, insidePhoto, MAX_ZOOM } from "./crop";

const portrait = { width: 800, height: 1200 };

describe("framing a photo", () => {
  it("starts on the middle, the whole short side in the frame", () => {
    expect(centered(portrait)).toEqual({ zoom: 1, x: 400, y: 600 });
  });

  it("only slides along the long side until it zooms in", () => {
    const start = centered(portrait);
    expect(dragged(portrait, start, { x: 0.25, y: 0.25 })).toEqual({
      zoom: 1,
      x: 400,
      y: 400,
    });
    expect(dragged(portrait, { ...start, zoom: 2 }, { x: 0.25, y: 0 }).x).toBe(
      300,
    );
  });

  it("never leaves an empty edge when it zooms back out", () => {
    const corner = insidePhoto(portrait, { zoom: 4, x: 0, y: 0 });
    expect(corner).toEqual({ zoom: 4, x: 100, y: 100 });
    expect(insidePhoto(portrait, { ...corner, zoom: 1 })).toEqual({
      zoom: 1,
      x: 400,
      y: 400,
    });
  });

  it("keeps the zoom within its limits", () => {
    expect(insidePhoto(portrait, { zoom: 9, x: 400, y: 600 }).zoom).toBe(
      MAX_ZOOM,
    );
    expect(insidePhoto(portrait, { zoom: 0.2, x: 400, y: 600 }).zoom).toBe(1);
  });
});

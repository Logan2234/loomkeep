import { describe, expect, it } from "vitest";
import { besideWidget, PANEL_WIDTH } from "./panel-place";

const box = (left: number, width: number) => ({
  left,
  top: 100,
  width,
  height: 200,
});

describe("besideWidget", () => {
  it("opens on the right of a widget that leaves room there", () => {
    expect(besideWidget(box(0, 400), 1000)).toMatchObject({
      left: 416,
      top: 100,
    });
  });

  it("opens on the left of one against the right edge", () => {
    expect(besideWidget(box(600, 400), 1000)).toMatchObject({
      left: 600 - 16 - PANEL_WIDTH,
      top: 100,
    });
  });

  it("opens under one that takes the whole width", () => {
    expect(besideWidget(box(0, 1000), 1000)).toMatchObject({
      left: 1000 - PANEL_WIDTH,
      top: 316,
    });
  });
});

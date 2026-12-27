import { REPORT_CATEGORY_ORDER } from "#lib/constants/report-labels.js";
import { describe, expect, it } from "vitest";
import { reportTiles } from "./report-tiles";

describe("reportTiles", () => {
  it("offers every category once", () => {
    const offered = reportTiles(REPORT_CATEGORY_ORDER).flatMap(
      (tile) => tile.categories,
    );

    expect(offered.toSorted()).toEqual(REPORT_CATEGORY_ORDER.toSorted());
  });

  it("names a tile after its only category left", () => {
    const [alone] = reportTiles(["VIOLENCE"]);
    const [both] = reportTiles(["VIOLENCE", "SEXUAL_CONTENT"]);

    expect(alone.categories).toEqual(["VIOLENCE"]);
    expect(alone.label).not.toBe(both.label);
  });
});

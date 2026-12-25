import { describe, expect, it } from "vitest";
import { listensPerMonth, listensPerYear } from "./listens";

const LISTENS = [
  { month: "2025-11", count: 2 },
  { month: "2026-01", count: 5 },
  { month: "2026-02", count: 1 },
];

describe("listens", () => {
  it("keeps the empty months of the last ones, across a new year", () => {
    const now = new Date("2026-02-15T12:00:00Z");
    expect(listensPerMonth(LISTENS, 4, now).map((m) => m.value)).toEqual([
      2, 0, 5, 1,
    ]);
  });

  it("adds a year's months up", () => {
    expect(listensPerYear(LISTENS)).toEqual([
      { label: "2025", value: 2 },
      { label: "2026", value: 6 },
    ]);
  });
});

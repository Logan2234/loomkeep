import { describe, expect, it } from "vitest";
import { between } from "./calendar";
import { decorOn, seasonOn } from "./seasons";

describe("between", () => {
  it.each([
    [new Date(2026, 5, 20), false],
    [new Date(2026, 5, 21), true],
    [new Date(2027, 7, 31, 23, 59), true],
    [new Date(2027, 8, 1), false],
  ])("%s is in summer: %s", (date, expected) => {
    expect(between("06-21", "08-31")(date)).toBe(expected);
  });
});

describe("christmas", () => {
  it.each([
    [new Date(2026, 10, 30, 23, 59), undefined],
    [new Date(2026, 11, 1), "christmas"],
    [new Date(2028, 0, 1, 23, 59), "christmas"],
    [new Date(2028, 0, 2), undefined],
  ])("%s: %s", (date, expected) => {
    expect(seasonOn(date)?.id).toBe(expected);
  });

  it("puts hats on pictures on the 24th and 25th only", () => {
    expect(decorOn("avatar", new Date(2026, 11, 23))).toBeNull();
    expect(decorOn("avatar", new Date(2026, 11, 24))).not.toBeNull();
    expect(decorOn("avatar", new Date(2026, 11, 25))).not.toBeNull();
    expect(decorOn("avatar", new Date(2026, 11, 26))).toBeNull();
    expect(decorOn("logo", new Date(2026, 11, 23))).not.toBeNull();
  });
});

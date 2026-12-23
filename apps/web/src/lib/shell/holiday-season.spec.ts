import { expect, it } from "vitest";
import { isHolidaySeason } from "./holiday-season";

it.each([
  [new Date(2026, 10, 30, 23, 59), false],
  [new Date(2026, 11, 1), true],
  [new Date(2026, 11, 25), true],
  [new Date(2027, 0, 1, 23, 59), true],
  [new Date(2027, 0, 2), false],
])("%s in season: %s", (date, expected) => {
  expect(isHolidaySeason(date)).toBe(expected);
});

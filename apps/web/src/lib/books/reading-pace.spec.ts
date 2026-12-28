import { m } from "#lib/paraglide/messages.js";
import { expect, it } from "vitest";
import { readingPace } from "./reading-pace";

it.each([
  [1, () => m.reading_goal_pace_yearly()],
  [5, () => m.reading_goal_pace_months({ count: "2.4" })],
  [12, () => m.reading_goal_pace_monthly()],
  [15, () => m.reading_goal_pace_days({ count: 24 })],
  [52, () => m.reading_goal_pace_weekly()],
  [104, () => m.reading_goal_pace_many_weekly({ count: "2" })],
])("says %i books a year as a habit", (target, sentence) => {
  expect(readingPace(target)).toBe(sentence());
});

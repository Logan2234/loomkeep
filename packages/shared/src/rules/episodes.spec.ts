import { describe, expect, it } from "vitest";
import { episodeCode, progressPercent } from "./episodes";

describe("episodeCode", () => {
  it.each([
    [0, 1, "S00E01"],
    [2, 5, "S02E05"],
    [10, 105, "S10E105"],
  ])("formats season %i episode %i as %s", (season, episode, expected) => {
    expect(episodeCode(season, episode)).toBe(expected);
  });
});

describe("progressPercent", () => {
  it("returns zero without episodes to count", () => {
    expect(progressPercent(null)).toBe(0);
    expect(progressPercent(undefined)).toBe(0);
    expect(progressPercent({ watchedEpisodes: 0, totalEpisodes: 0 })).toBe(0);
  });

  it.each([
    [0, 3, 0],
    [1, 3, 33],
    [2, 3, 67],
    [3, 3, 100],
    [4, 3, 133],
    [466, 467, 99],
    [1, 467, 1],
  ])(
    "rounds %i of %i episodes to %i percent",
    (watchedEpisodes, totalEpisodes, expected) => {
      expect(progressPercent({ watchedEpisodes, totalEpisodes })).toBe(
        expected,
      );
    },
  );
});

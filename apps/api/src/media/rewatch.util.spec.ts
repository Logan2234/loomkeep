import { describe, expect, it } from "vitest";
import {
  finishedRewatches,
  firstFinish,
  nextInRewatch,
  timesSeen,
} from "./rewatch.util";

const run = ["e1", "e2", "e3", "e4"];
const next = (seenAgain: string[]) =>
  nextInRewatch(run, (episode) => seenAgain.includes(episode));

describe("nextInRewatch", () => {
  it("starts from the first episode when nothing was seen again", () => {
    expect(next([])).toBe("e1");
  });

  it("follows the last episode seen again", () => {
    expect(next(["e1", "e2"])).toBe("e3");
  });

  it("doesn't go back to a skipped episode while later ones are left", () => {
    expect(next(["e1", "e3"])).toBe("e4");
  });

  it("comes back to a skipped episode once the end is reached", () => {
    expect(next(["e1", "e3", "e4"])).toBe("e2");
  });

  it("is null once every episode was seen again", () => {
    expect(next(run)).toBeNull();
  });
});

describe("finishedRewatches", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, n));
  const from = (startedAt: Date | null, finishedAt = startedAt) => ({
    startedAt,
    finishedAt,
  });

  it("counts a rewatch per time every episode was seen again, ended by the last one", () => {
    expect(
      finishedRewatches([
        [day(1), day(10), day(20)],
        [day(12), day(2), day(21)],
      ]),
    ).toEqual([from(day(10), day(12)), from(day(20), day(21))]);
  });

  it("leaves out a rewatch some episode is missing from", () => {
    expect(finishedRewatches([[day(1), day(10)], [day(2)]])).toEqual([]);
    expect(finishedRewatches([[day(1), day(10)], []])).toEqual([]);
    expect(finishedRewatches([])).toEqual([]);
  });

  it("takes undated viewings as the first ones", () => {
    expect(finishedRewatches([[day(3), null]])).toEqual([from(day(3))]);
    expect(finishedRewatches([[null, null]])).toEqual([from(null)]);
  });
});

describe("firstFinish", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, n));

  it("is the last of the episodes' first viewings", () => {
    expect(firstFinish([[day(9), day(1)], [day(3)]], [])).toEqual(day(3));
  });

  it("is unknown with an episode unseen or undated", () => {
    expect(firstFinish([[day(1)], []], [])).toBeNull();
    expect(firstFinish([[day(1)], [null, day(4)]], [])).toBeNull();
    expect(firstFinish([], [])).toBeNull();
  });

  it("is unknown when a rewatch ended no later", () => {
    expect(firstFinish([[day(5), day(5)]], [day(5)])).toBeNull();
    expect(firstFinish([[day(1), day(5)]], [day(5), null])).toEqual(day(1));
  });
});

describe("timesSeen", () => {
  const series = {
    type: "SERIES",
    status: "COMPLETED",
    rewatching: false,
    finishedOnce: true,
    rewatches: 1,
    watchedEpisodes: 10,
  } as const;

  it("adds the rewatches to the first viewing", () => {
    expect(timesSeen(series)).toBe(2);
    expect(timesSeen({ ...series, rewatches: 0 })).toBe(1);
  });

  it("keeps the count through a new season or a rewatch under way", () => {
    expect(timesSeen({ ...series, status: "WATCHING" })).toBe(2);
    expect(
      timesSeen({
        ...series,
        status: "WATCHING",
        rewatching: true,
        watchedEpisodes: 0,
      }),
    ).toBe(2);
  });

  it("still counts the first viewing while a new season is under way", () => {
    expect(timesSeen({ ...series, status: "WATCHING", rewatches: 0 })).toBe(1);
  });

  it("is zero for a series never finished, or unticked altogether", () => {
    expect(
      timesSeen({
        ...series,
        status: "WATCHING",
        finishedOnce: false,
        rewatches: 0,
      }),
    ).toBe(0);
    expect(
      timesSeen({ ...series, status: "PLANNED", watchedEpisodes: 0 }),
    ).toBe(0);
  });

  it("counts a movie put back to watch as already seen", () => {
    const movie = { ...series, type: "MOVIE", watchedEpisodes: 0 } as const;
    expect(timesSeen({ ...movie, status: "PLANNED", rewatching: true })).toBe(
      2,
    );
    expect(timesSeen({ ...movie, status: "PLANNED", rewatches: 0 })).toBe(0);
  });
});

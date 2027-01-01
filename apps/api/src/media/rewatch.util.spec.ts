import { describe, expect, it } from "vitest";
import { finishedRewatches, nextInRewatch, timesSeen } from "./rewatch.util";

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

  it("counts a rewatch per time every episode was seen again, ended by the last one", () => {
    expect(
      finishedRewatches([
        [day(1), day(10), day(20)],
        [day(12), day(2), day(21)],
      ]),
    ).toEqual([day(12), day(21)]);
  });

  it("leaves out a rewatch some episode is missing from", () => {
    expect(finishedRewatches([[day(1), day(10)], [day(2)]])).toEqual([]);
    expect(finishedRewatches([[day(1), day(10)], []])).toEqual([]);
    expect(finishedRewatches([])).toEqual([]);
  });

  it("takes undated viewings as the first ones", () => {
    expect(finishedRewatches([[day(3), null]])).toEqual([day(3)]);
    expect(finishedRewatches([[null, null]])).toEqual([null]);
  });
});

describe("timesSeen", () => {
  it("counts a movie put back to watch as already seen", () => {
    const movie = {
      type: "MOVIE",
      status: "COMPLETED",
      rewatching: false,
      finishedOnce: false,
      rewatches: 1,
    } as const;
    expect(timesSeen(movie)).toBe(2);
    expect(timesSeen({ ...movie, status: "PLANNED", rewatching: true })).toBe(
      2,
    );
    // Marked unwatched: its rewatches alone.
    expect(timesSeen({ ...movie, status: "PLANNED" })).toBe(1);
  });
});

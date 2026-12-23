import { isAired, isAiringFinished } from "./airing-status.util";

describe("isAiringFinished", () => {
  it("recognizes TMDB's finished statuses", () => {
    expect(isAiringFinished("Ended")).toBe(true);
    expect(isAiringFinished("Canceled")).toBe(true);
  });

  it("treats a still-airing status as not finished", () => {
    expect(isAiringFinished("Returning Series")).toBe(false);
    expect(isAiringFinished("In Production")).toBe(false);
  });

  it("fails safe (not finished) on an unknown or absent status", () => {
    expect(isAiringFinished("SOME_NEW_PROVIDER_STATUS")).toBe(false);
    expect(isAiringFinished(null)).toBe(false);
    expect(isAiringFinished(undefined)).toBe(false);
  });
});

describe("isAired", () => {
  const now = new Date("2026-05-10T12:00:00Z");

  it("counts an undated episode and one dated up to now", () => {
    expect(isAired({ airDate: null }, now)).toBe(true);
    expect(isAired({ airDate: now }, now)).toBe(true);
    expect(isAired({ airDate: new Date("2026-05-10T12:00:01Z") }, now)).toBe(
      false,
    );
  });
});

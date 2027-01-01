import { describe, expect, it } from "vitest";
import { pastViewings } from "./viewings";

const at = (year: number) => `${year}-06-01T12:00:00.000Z`;
const replay = (id: string, year: number | null) => ({
  id,
  finishedAt: year === null ? null : at(year),
});
const ids = (...args: Parameters<typeof pastViewings>) =>
  pastViewings(...args).map(({ id, first }) => (first ? `${id} (first)` : id));

describe("pastViewings", () => {
  it("lists a film's viewings, the latest first", () => {
    const entry = {
      firstFinishedAt: at(2018),
      replays: [replay("a", 2022), replay("b", 2026)],
      timesSeen: 3,
    };
    expect(ids(entry)).toEqual(["b", "a", "own (first)"]);
    expect(pastViewings(entry).map((v) => v.removable)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("calls first the oldest one, even added later by hand", () => {
    const entry = {
      firstFinishedAt: at(2020),
      replays: [replay("a", 2015)],
      timesSeen: 2,
    };
    expect(ids(entry)).toEqual(["own", "a (first)"]);
  });

  it("puts a first viewing without a date last", () => {
    const [latest, first] = pastViewings({
      firstFinishedAt: null,
      replays: [replay("a", 2024)],
      timesSeen: 2,
    });
    expect(latest.id).toBe("a");
    expect(first).toMatchObject({ id: "own", at: null, first: true });
  });

  it("keeps a rewatch nobody can date a rewatch", () => {
    const replays = [replay("a", null)];
    expect(ids({ firstFinishedAt: at(2020), replays, timesSeen: 2 })).toEqual([
      "own (first)",
      "a",
    ]);
    expect(ids({ firstFinishedAt: null, replays, timesSeen: 2 })).toEqual([
      "a",
      "own (first)",
    ]);
  });

  it("leaves out the entry's own viewing of a film marked unwatched", () => {
    expect(
      ids({
        firstFinishedAt: null,
        replays: [replay("a", 2024)],
        timesSeen: 1,
      }),
    ).toEqual(["a (first)"]);
  });
});

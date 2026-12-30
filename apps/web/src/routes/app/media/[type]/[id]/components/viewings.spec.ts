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
      finishedAt: at(2018),
      replays: [replay("a", 2022), replay("b", 2026)],
      timesSeen: 3,
    };
    expect(ids(entry, true)).toEqual(["b", "a", "own (first)"]);
    expect(pastViewings(entry, true).map((v) => v.removable)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("calls first the oldest one, even added later by hand", () => {
    const entry = {
      finishedAt: at(2020),
      replays: [replay("a", 2015)],
      timesSeen: 2,
    };
    expect(ids(entry, true)).toEqual(["own", "a (first)"]);
  });

  it("drops the date of a series' first viewing once a new season moved it", () => {
    const [latest, first] = pastViewings(
      { finishedAt: at(2026), replays: [replay("a", 2024)], timesSeen: 2 },
      false,
    );
    expect(latest.id).toBe("a");
    expect(first).toMatchObject({ id: "own", at: null, first: true });
  });

  it("leaves out the entry's own viewing of a film marked unwatched", () => {
    expect(
      ids(
        { finishedAt: null, replays: [replay("a", 2024)], timesSeen: 1 },
        true,
      ),
    ).toEqual(["a (first)"]);
  });
});

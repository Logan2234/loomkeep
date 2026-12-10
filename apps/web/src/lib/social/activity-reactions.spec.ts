import { describe, expect, it } from "vitest";
import { recount } from "./activity-reactions.svelte";

describe("recount", () => {
  const counts = [
    { emote: "LOVE" as const, count: 2 },
    { emote: "WOW" as const, count: 1 },
  ];

  it("moves the viewer's reaction from one emote to another", () => {
    expect(recount(counts, "WOW", "LIKE")).toEqual([
      { emote: "LIKE", count: 1 },
      { emote: "LOVE", count: 2 },
    ]);
  });

  it("drops an emote nobody keeps once taken back", () => {
    expect(recount(counts, "WOW", null)).toEqual([{ emote: "LOVE", count: 2 }]);
  });

  it("adds a first reaction in the picker's order", () => {
    expect(recount([], null, "SAD")).toEqual([{ emote: "SAD", count: 1 }]);
  });
});

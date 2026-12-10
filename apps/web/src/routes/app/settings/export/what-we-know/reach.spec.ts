import { describe, expect, it } from "vitest";
import { groupByReach } from "./reach";

const row = (
  domain: "MEDIA" | "GAMES" | "BOOKS" | "MUSIC",
  count: number,
  members: boolean,
  friends: boolean,
) => ({ domain, count, members, friends });

describe("groupByReach", () => {
  it("merges the domains shared with the same audiences", () => {
    const groups = groupByReach(
      [
        row("MEDIA", 10, true, true),
        row("GAMES", 4, false, true),
        row("BOOKS", 2, true, true),
      ],
      ["MEDIA", "GAMES", "BOOKS"],
    );

    expect(groups).toEqual([
      { domains: ["MEDIA", "BOOKS"], count: 12, members: true, friends: true },
      { domains: ["GAMES"], count: 4, members: false, friends: true },
    ]);
  });

  it("leaves out the domains the user turned off", () => {
    const groups = groupByReach(
      [row("MEDIA", 10, true, true), row("MUSIC", 3, true, true)],
      ["MEDIA"],
    );

    expect(groups).toEqual([
      { domains: ["MEDIA"], count: 10, members: true, friends: true },
    ]);
  });
});

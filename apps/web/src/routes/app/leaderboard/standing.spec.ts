import type { LeaderboardEntryDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { viewerStanding } from "./standing";

const entry = (
  displayName: string,
  rank: number,
  xp: number,
): LeaderboardEntryDto => ({
  id: displayName,
  username: displayName,
  displayName,
  avatarUrl: null,
  xp,
  totalXp: xp,
  rank,
  isViewer: displayName === "me",
});

describe("viewerStanding", () => {
  it("measures the gap with the one right above", () => {
    const entries = [entry("a", 1, 100), entry("b", 2, 80), entry("me", 3, 50)];
    expect(viewerStanding(entries, null)).toEqual({
      rank: 3,
      rival: "b",
      gap: 30,
    });
  });

  it("skips who shares the viewer's rank", () => {
    const entries = [entry("a", 1, 100), entry("b", 2, 80), entry("me", 2, 80)];
    expect(viewerStanding(entries, null)).toEqual({
      rank: 2,
      rival: "a",
      gap: 20,
    });
  });

  it("tells a leader's lead, and nothing of a viewer alone or absent", () => {
    expect(
      viewerStanding([entry("me", 1, 100), entry("a", 2, 60)], null),
    ).toEqual({ rank: 1, rival: "a", gap: 40 });
    expect(viewerStanding([entry("me", 1, 100)], null)?.rival).toBeNull();
    expect(viewerStanding([entry("a", 1, 100)], null)).toBeNull();
  });

  it("only knows the rank past the end of the list", () => {
    expect(viewerStanding([entry("a", 1, 9)], entry("me", 132, 1))).toEqual({
      rank: 132,
      rival: null,
      gap: 0,
    });
  });
});

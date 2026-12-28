import type { AchievementDto } from "#lib/api/generated/contracts.js";
import type { AchievementGroup } from "#lib/gamification/achievement-groups.js";
import { renderWithQuery } from "#lib/test/render.js";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import AchievementTile from "./AchievementTile.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const entry: AchievementDto = {
  key: "one_sided",
  family: "social",
  tierOf: null,
  tier: null,
  xpAward: 50,
  secret: false,
  unlocked: true,
  unlockedAt: "2026-09-28T10:00:00.000Z",
  progress: null,
  equipped: false,
  rarity: null,
} as unknown as AchievementDto;

const group = {
  id: "one_sided",
  family: "social",
  masked: false,
  entries: [entry],
  unlockedCount: 1,
  reachedTier: "gold",
  next: null,
  xpEarned: 50,
} as unknown as AchievementGroup;

afterEach(() => vi.restoreAllMocks());

describe("AchievementTile", () => {
  it("scrolls to the linked tile after the navigation has reset the page to the top", async () => {
    // A tile already in cache mounts during the navigation itself, and
    // SvelteKit then scrolls to the top: a scroll issued at mount is undone.
    const calls: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {
      calls.push("tile");
    });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {
      calls.push("top");
    });

    renderWithQuery(AchievementTile, {
      group,
      highlighted: true,
      onselect: vi.fn(),
    });
    await tick();
    window.scrollTo(0, 0); // the router's own reset, right after the render
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(calls).toEqual(["top", "tile"]);
  });
});

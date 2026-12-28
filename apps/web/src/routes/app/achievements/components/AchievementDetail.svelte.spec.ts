import type { AchievementDto } from "#lib/api/generated/contracts.js";
import type { AchievementGroup } from "#lib/gamification/achievement-groups.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { rarityLabel } from "../labels";
import AchievementDetail from "./AchievementDetail.svelte";

function tier(
  tierName: "bronze" | "silver" | "gold",
  rarity: AchievementDto["rarity"],
): AchievementDto {
  return {
    key: `cinephile_${tierName}`,
    family: "volume",
    tierOf: "cinephile",
    tier: tierName,
    xpAward: 50,
    secret: false,
    unlocked: false,
    unlockedAt: null,
    progress: { current: 3, target: 10 },
    equipped: false,
    rarity,
  };
}

describe("AchievementDetail", () => {
  it("gives each tier its own share of members, and none where the instance can't say", () => {
    const bronze = { percent: 45, upperBound: false };
    const gold = { percent: 3, upperBound: true };
    const entries = [
      tier("bronze", bronze),
      tier("silver", null),
      tier("gold", gold),
    ];

    renderWithQuery(AchievementDetail, {
      group: {
        entries,
        next: entries[0],
        reachedTier: null,
      } as unknown as AchievementGroup,
      equippedCount: 0,
      onclose: () => {},
    });

    expect(
      screen.getByText(rarityLabel(bronze)!, { exact: false }),
    ).toBeTruthy();
    expect(screen.getByText(rarityLabel(gold)!, { exact: false })).toBeTruthy();
  });
});

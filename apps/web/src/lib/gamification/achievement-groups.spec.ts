import type { AchievementDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import {
  closestGroups,
  equippableEntries,
  groupAchievements,
  metalOf,
  sectionsByFamily,
  splitUnlocks,
  summarize,
} from "./achievement-groups";

function entry(over: Partial<AchievementDto> = {}): AchievementDto {
  return {
    key: "some_key",
    family: "volume",
    tierOf: null,
    tier: null,
    xpAward: 50,
    secret: false,
    unlocked: false,
    unlockedAt: null,
    progress: null,
    equipped: false,
    rarity: null,
    ...over,
  };
}

const CINEPHILE: AchievementDto[] = [
  entry({
    key: "cinephile_bronze",
    tierOf: "cinephile",
    tier: "bronze",
    xpAward: 50,
    unlocked: true,
    unlockedAt: "2026-03-02T00:00:00.000Z",
    progress: { current: 68, target: 10 },
  }),
  entry({
    key: "cinephile_silver",
    tierOf: "cinephile",
    tier: "silver",
    xpAward: 150,
    unlocked: true,
    unlockedAt: "2026-08-14T00:00:00.000Z",
    progress: { current: 68, target: 50 },
  }),
  entry({
    key: "cinephile_gold",
    tierOf: "cinephile",
    tier: "gold",
    xpAward: 400,
    progress: { current: 68, target: 200 },
  }),
];

describe("groupAchievements", () => {
  it("folds a tiered family into a single card", () => {
    const groups = groupAchievements(CINEPHILE);

    expect(groups).toHaveLength(1);
    expect(groups[0].id).toBe("cinephile");
    expect(groups[0].entries.map((e) => e.tier)).toEqual([
      "bronze",
      "silver",
      "gold",
    ]);
  });

  it("rings the medallion with the tier reached, not the family's maximum", () => {
    const [group] = groupAchievements(CINEPHILE);

    expect(group.reachedTier).toBe("silver");
    expect(group.unlockedCount).toBe(2);
    expect(group.next?.key).toBe("cinephile_gold");
    expect(group.xpEarned).toBe(200);
  });

  it("strikes an unlocked untiered achievement in the metal its XP is worth", () => {
    const [group] = groupAchievements([
      entry({ key: "phoenix", unlocked: true, xpAward: 50 }),
    ]);

    expect(group.reachedTier).toBe("silver");
    expect(group.next).toBeNull();
  });

  it("gives every masked secret its own card", () => {
    const masked = entry({
      key: null,
      tierOf: null,
      tier: null,
      xpAward: null,
      secret: true,
      family: "misc",
    });

    const groups = groupAchievements([masked, { ...masked }]);

    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.masked)).toBe(true);
  });
});

describe("sectionsByFamily", () => {
  it("orders families and counts entries, not cards", () => {
    const sections = sectionsByFamily(
      groupAchievements([
        ...CINEPHILE,
        entry({ key: "night_owl", family: "ritual", unlocked: true }),
      ]),
    );

    expect(sections.map((s) => s.family)).toEqual(["volume", "ritual"]);
    expect(sections[0]).toMatchObject({ unlockedEntries: 2, totalEntries: 3 });
  });
});

describe("summarize", () => {
  it("counts entries, XP and secrets, newest unlocks first", () => {
    const summary = summarize([
      ...CINEPHILE,
      entry({
        key: "hidden_gem",
        family: "exploration",
        secret: true,
        xpAward: 400,
        unlocked: true,
        unlockedAt: "2026-09-01T00:00:00.000Z",
      }),
      entry({ key: null, xpAward: null, secret: true, family: "misc" }),
    ]);

    expect(summary).toMatchObject({
      unlocked: 3,
      total: 5,
      xpEarned: 600,
      secretsFound: 1,
      secretsTotal: 2,
    });
    expect(summary.recent.map((e) => e.key)).toEqual([
      "hidden_gem",
      "cinephile_silver",
      "cinephile_bronze",
    ]);
  });
});

describe("closestGroups", () => {
  it("ranks what is under way, leaving out the untouched and the uncounted", () => {
    const at = (key: string, current: number, target: number) =>
      entry({ key, progress: { current, target } });
    const groups = groupAchievements([
      at("far", 1, 10),
      at("untouched", 0, 2),
      entry({ key: "uncounted" }),
      at("near", 9, 10),
      at("half", 5, 10),
      at("third", 3, 10),
    ]);

    expect(closestGroups(groups).map((group) => group.id)).toEqual([
      "near",
      "half",
      "third",
    ]);
  });
});

describe("equippableEntries", () => {
  it("offers the best tier earned of each family, secrets and worn ones aside", () => {
    const groups = groupAchievements([
      ...CINEPHILE,
      entry({ key: "locked" }),
      entry({ key: "secret", unlocked: true, secret: true }),
      entry({ key: "worn", unlocked: true, equipped: true }),
    ]);

    expect(equippableEntries(groups).map((x) => x.key)).toEqual([
      "cinephile_silver",
    ]);
  });

  it("puts the most rewarding first", () => {
    const groups = groupAchievements([
      entry({ key: "small", unlocked: true, xpAward: 15 }),
      entry({ key: "big", unlocked: true, xpAward: 150 }),
    ]);

    expect(equippableEntries(groups).map((x) => x.key)).toEqual([
      "big",
      "small",
    ]);
  });
});

describe("metalOf", () => {
  it("never makes an easy single achievement look like a gold", () => {
    expect(metalOf({ tier: null, xpAward: 15 })).toBe("bronze");
    expect(metalOf({ tier: null, xpAward: 50 })).toBe("silver");
    expect(metalOf({ tier: "platinum", xpAward: 400 })).toBe("platinum");
  });
});

describe("splitUnlocks", () => {
  it("announces only the highest tier of each family", () => {
    const tier = (name: "bronze" | "silver" | "gold") =>
      entry({ key: `marathon_${name}`, tierOf: "marathon", tier: name });
    const list = [
      tier("silver"),
      tier("gold"),
      tier("bronze"),
      entry({ key: "phoenix", tierOf: null, tier: null }),
    ];
    const { announced, silent } = splitUnlocks(
      [...list.map(({ key }) => ({ key: key! })), { key: "unknown" }],
      new Map(list.map((x) => [x.key!, x])),
    );

    expect(announced.map(({ key }) => key)).toEqual([
      "marathon_gold",
      "phoenix",
    ]);
    // Left pending, not marked as seen: this build can't name it yet.
    expect(silent.map(({ key }) => key)).toEqual([
      "marathon_silver",
      "marathon_bronze",
    ]);
  });
});

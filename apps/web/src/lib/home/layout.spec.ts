import type { HomeLayoutBody } from "#lib/api/generated/contracts.js";
import { Domain } from "@loomkeep/shared/enums";
import { describe, expect, it } from "vitest";
import { defaultHomeLayout, hiddenWidgets, resolveHomeLayout } from "./layout";
import { defaultPhoneLayout } from "./phone-layout";
import { HOME_WIDGETS, type HomeGate } from "./widgets";

const gate = (
  domains: Domain[],
  socialEnabled = true,
  gamificationEnabled = false,
): HomeGate => ({
  isDomainEnabled: (d) => domains.includes(d),
  socialEnabled,
  gamificationEnabled,
  chatEnabled: true,
  isAdmin: false,
});
const ALL = [Domain.MEDIA, Domain.GAMES, Domain.BOOKS, Domain.MUSIC];

describe("defaultHomeLayout", () => {
  it("puts the quick links last, without the search nor a year ago", () => {
    const page = defaultHomeLayout(gate(ALL, true, true));

    expect(page.map(({ type, x, y, w }) => [type, x, y, w])).toEqual([
      ["toWatch", 0, 0, 8],
      ["gamesPlaying", 0, 8, 4],
      ["booksReading", 4, 8, 4],
      ["activity", 0, 13, 8],
      ["levelStreak", 8, 0, 4],
      ["thisWeek", 8, 3, 4],
      ["readingGoal", 8, 8, 4],
      ["tonightPick", 8, 11, 4],
      ["musicToListen", 8, 16, 4],
      ["quickLinks", 0, 20, 12],
    ]);
  });

  it("moves the music to the main column when there are no friends to follow", () => {
    const music = defaultHomeLayout(gate(ALL, false, true)).filter(
      (w) => w.type === "musicToListen",
    );

    expect(music).toHaveLength(1);
    expect(music[0]).toMatchObject({ x: 0, w: 8 });
  });

  it("gives podcasts their block, the columns still ending together", () => {
    const page = (social: boolean, domains: Domain[]) =>
      defaultHomeLayout(gate(domains, social, true));
    const bottoms = (social: boolean, domains: Domain[]) =>
      [0, 8].map((x) =>
        Math.max(
          ...page(social, domains)
            .filter((w) => w.type !== "quickLinks" && w.x >= 8 === (x === 8))
            .map((w) => w.y + w.h),
        ),
      );
    const podcasts = [...ALL, Domain.PODCASTS];

    expect(page(true, ALL).map((w) => w.type)).not.toContain(
      "podcastsToListen",
    );
    expect(bottoms(true, podcasts)).toEqual([24, 24]);
    expect(
      page(false, podcasts)
        .filter((w) => w.type.endsWith("ToListen"))
        .map(({ type, x, w }) => [type, x, w]),
    ).toEqual([
      ["musicToListen", 0, 4],
      ["podcastsToListen", 4, 4],
    ]);
  });

  it("keeps every widget within its size bounds, whatever is on", () => {
    const every = [...ALL, Domain.PODCASTS];

    for (let mask = 0; mask < 1 << every.length; mask++) {
      const domains = every.filter((_, i) => mask & (1 << i));

      for (const social of [false, true]) {
        for (const w of defaultHomeLayout(gate(domains, social, true))) {
          const { min, max } = HOME_WIDGETS[w.type];
          expect(w.w, w.type).toBeGreaterThanOrEqual(min.w);
          expect(w.w, w.type).toBeLessThanOrEqual(max.w);
          expect(w.h, w.type).toBeGreaterThanOrEqual(min.h);
          expect(w.h, w.type).toBeLessThanOrEqual(max.h);
        }
      }
    }
  });
});

describe("resolveHomeLayout", () => {
  it("hides a gated-out widget and lets the ones below rise", () => {
    const stored = {
      widgets: [
        { id: "a", type: "gamesPlaying" as const, x: 0, y: 0, w: 6, h: 5 },
        { id: "b", type: "myLists" as const, x: 0, y: 5, w: 6, h: 5 },
      ],
    };

    const out = resolveHomeLayout(stored, gate([Domain.MEDIA]));

    expect(out).toEqual([{ id: "b", type: "myLists", x: 0, y: 0, w: 6, h: 5 }]);
    expect(hiddenWidgets(stored, gate([Domain.MEDIA]))).toEqual([
      stored.widgets[0],
    ]);
  });

  it("drops a kind that no longer exists instead of saving it back", () => {
    const stored = {
      widgets: [
        { id: "a", type: "myLists" as const, x: 0, y: 0, w: 6, h: 5 },
        // Removed since this page was saved: the API would refuse it.
        { id: "b", type: "statsBrief", x: 6, y: 0, w: 6, h: 3 },
      ],
    } as unknown as HomeLayoutBody;

    expect(hiddenWidgets(stored, gate(ALL))).toEqual([]);
  });

  it("pulls a widget back inside its kind's size bounds", () => {
    const out = resolveHomeLayout(
      {
        widgets: [{ id: "g", type: "readingGoal", x: 10, y: 0, w: 12, h: 1 }],
      },
      gate(ALL),
    );

    expect(out[0]).toMatchObject({ x: 8, w: 4, h: 3 });
  });

  it("falls back to the default page when nothing but dividers is left", () => {
    const stored = {
      widgets: [
        {
          id: "d",
          type: "dividerHorizontal" as const,
          x: 0,
          y: 0,
          w: 12,
          h: 1,
        },
        { id: "g", type: "gamesPlaying" as const, x: 0, y: 1, w: 6, h: 5 },
      ],
    };

    const out = resolveHomeLayout(stored, gate([Domain.MEDIA]));

    expect(out.map((w) => w.type)).toContain("toWatch");
    expect(out.map((w) => w.type)).not.toContain("dividerHorizontal");
  });
});

it("features a large work only on a home nobody customised", () => {
  const toWatch = { id: "a", type: "toWatch" as const, x: 0, y: 0, w: 9, h: 6 };
  const display = (page: { type: string; config?: { display?: string } }[]) =>
    page.find((w) => w.type === "toWatch")?.config?.display;

  expect(display(resolveHomeLayout(null, gate(ALL)))).toBe("featured");
  expect(display(defaultPhoneLayout(gate(ALL)))).toBe("featured");
  expect(
    display(resolveHomeLayout({ widgets: [toWatch] }, gate(ALL))),
  ).toBeUndefined();
});

import { applyUiVersion } from "#lib/shell/ui-version.js";
import { Domain } from "@loomkeep/shared/enums";
import { afterEach, beforeEach, expect, it } from "vitest";
import { defaultHomeLayout, resolveHomeLayout } from "./layout";
import {
  defaultPhoneLayout,
  phoneBoxHeight,
  phoneWidgetSize,
} from "./phone-layout";
import { HOME_WIDGETS, type HomeGate } from "./widgets";

const ALL = [Domain.MEDIA, Domain.GAMES, Domain.BOOKS, Domain.MUSIC];
const gate = (
  domains: Domain[] = ALL,
  socialEnabled = true,
  gamificationEnabled = true,
): HomeGate => ({
  isDomainEnabled: (d) => domains.includes(d),
  socialEnabled,
  gamificationEnabled,
  isAdmin: false,
});

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

it("puts the quick links last and leaves a year ago out", () => {
  const page = defaultHomeLayout(gate());

  expect(page.map(({ type, x, y, w }) => [type, x, y, w])).toEqual([
    ["quickSearch", 0, 0, 12],
    ["toWatch", 0, 1, 8],
    ["gamesPlaying", 0, 9, 4],
    ["booksReading", 4, 9, 4],
    ["activity", 0, 14, 8],
    ["levelStreak", 8, 1, 4],
    ["thisWeek", 8, 5, 4],
    ["tonightPick", 8, 9, 4],
    ["readingGoal", 8, 14, 4],
    ["musicToListen", 8, 17, 4],
    ["quickLinks", 0, 21, 12],
  ]);
});

it("moves the music to the main column when there are no friends to follow", () => {
  const music = defaultHomeLayout(gate(ALL, false)).filter(
    (w) => w.type === "musicToListen",
  );

  expect(music).toHaveLength(1);
  expect(music[0]).toMatchObject({ x: 0, w: 8 });
});

it("keeps every widget within its size bounds, whatever is on", () => {
  for (let mask = 0; mask < 1 << ALL.length; mask++) {
    const domains = ALL.filter((_, i) => mask & (1 << i));

    for (const social of [false, true]) {
      for (const w of defaultHomeLayout(gate(domains, social))) {
        const { min, max } = HOME_WIDGETS[w.type];
        expect(w.w, w.type).toBeGreaterThanOrEqual(min.w);
        expect(w.w, w.type).toBeLessThanOrEqual(max.w);
        expect(w.h, w.type).toBeGreaterThanOrEqual(min.h);
        expect(w.h, w.type).toBeLessThanOrEqual(max.h);
      }
    }
  }
});

it("features a large work only on a home nobody customised", () => {
  const toWatch = { id: "a", type: "toWatch" as const, x: 0, y: 0, w: 9, h: 6 };
  const display = (page: { type: string; config?: { display?: string } }[]) =>
    page.find((w) => w.type === "toWatch")?.config?.display;

  expect(display(resolveHomeLayout(null, gate()))).toBe("featured");
  expect(display(defaultPhoneLayout(gate()))).toBe("featured");
  expect(
    display(resolveHomeLayout({ widgets: [toWatch] }, gate())),
  ).toBeUndefined();
});

it("drops a phone block's padding, but not from what never had any", () => {
  const books = { id: "b", type: "booksReading" } as const;
  const search = { id: "s", type: "quickSearch" } as const;

  expect(phoneBoxHeight(books, 360)).toBe(
    phoneWidgetSize(books, 360).height - 36,
  );
  expect(phoneBoxHeight(search, 360)).toBe(phoneWidgetSize(search, 360).height);
});

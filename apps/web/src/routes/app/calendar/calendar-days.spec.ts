import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
import { localDateInput } from "#lib/ui/date.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CalendarFilter,
  calendarBand,
  calendarPlan,
  groupByDay,
  matchesFilter,
  matchesFilters,
  WEEK_DAYS,
} from "./calendar-days";

// Local noon, far from midnight so no timezone pushes it to another day.
const NOW = new Date(2026, 8, 27, 12, 0, 0);

function entry(
  airDate: Date,
  overrides: Partial<CalendarEntryDto> = {},
): CalendarEntryDto {
  return {
    mediaItem: {
      id: "m1",
      type: "SERIES",
      title: "Lanterns",
      coverUrl: null,
      canonicalSource: "TMDB",
      sourceId: "1",
      runtimeMin: null,
      releaseYear: null,
    },
    game: null,
    album: null,
    entryId: "e1",
    episodeAlertsMuted: false,
    episodesBehind: 0,
    seasonNumber: 1,
    episodeNumber: 1,
    episodeTitle: null,
    // A calendar day, sent as its midnight UTC.
    airDate: `${localDateInput(airDate)}T00:00:00.000Z`,
    ...overrides,
  };
}

const at = (dayOffset: number, hour = 20) =>
  new Date(2026, 8, 27 + dayOffset, hour, 0, 0);

describe("groupByDay", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["Europe/Paris", "America/Los_Angeles"])(
    "keeps an episode on its air day in %s",
    (timezone) => {
      vi.stubEnv("TZ", timezone);
      const episode = entry(NOW, { airDate: "2026-12-01T00:00:00.000Z" });

      const days = groupByDay([episode], new Date(2026, 10, 30, 12));

      expect(days.find((d) => d.items.length > 0)?.key).toBe("2026-12-01");
    },
  );

  it("always lays out the coming week, empty days included", () => {
    const days = groupByDay([], NOW);

    expect(days).toHaveLength(WEEK_DAYS);
    expect(days.map((d) => d.offset)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(days[0].key).toBe("2026-09-27");
    expect(days[6].key).toBe("2026-10-03");
  });

  it("buckets entries by local day, in order", () => {
    const a = entry(at(0, 9));
    const b = entry(at(0, 22));
    const c = entry(at(2));
    const days = groupByDay([a, b, c], NOW);

    expect(days[0].items).toEqual([a, b]);
    expect(days[1].items).toEqual([]);
    expect(days[2].items).toEqual([c]);
  });

  it("adds a later day only when something airs on it", () => {
    const later = entry(at(9));
    const days = groupByDay([later], NOW);

    expect(days).toHaveLength(WEEK_DAYS + 1);
    expect(days.at(-1)).toMatchObject({ offset: 9, items: [later] });
  });
});

describe("calendarBand", () => {
  it("calls only the seven days after the strip next week", () => {
    expect(calendarBand(6)).toBe("week");
    expect(calendarBand(7)).toBe("nextWeek");
    expect(calendarBand(13)).toBe("nextWeek");
    expect(calendarBand(46)).toBe("later");
  });
});

describe("matchesFilter", () => {
  const series = entry(at(1));
  const anime = entry(at(1), {
    mediaItem: { ...series.mediaItem!, type: "ANIME" },
  });
  const muted = entry(at(1), { episodeAlertsMuted: true });

  it("splits series from anime", () => {
    expect(matchesFilter(series, "series")).toBe(true);
    expect(matchesFilter(anime, "series")).toBe(false);
    expect(matchesFilter(anime, "anime")).toBe(true);
  });

  it("keeps only muted shows under the muted filter", () => {
    expect(matchesFilter(muted, "muted")).toBe(true);
    expect(matchesFilter(series, "muted")).toBe(false);
  });

  it("keeps only albums under the music filter", () => {
    const album = entry(at(1), {
      mediaItem: null,
      album: {
        id: "m1",
        sourceId: "mbid-1",
        title: "Discovery",
        artists: ["Daft Punk"],
        coverUrl: null,
      },
    });

    expect(matchesFilter(album, "album")).toBe(true);
    expect(matchesFilter(series, "album")).toBe(false);
  });
});

describe("matchesFilters", () => {
  const series = entry(at(1));
  const anime = entry(at(1), {
    mediaItem: { ...series.mediaItem!, type: "ANIME" },
  });
  const muted = entry(at(1), { episodeAlertsMuted: true });
  const kept = (selected: CalendarFilter[]) =>
    [series, anime, muted].filter((e) => matchesFilters(e, new Set(selected)));

  it("keeps everything with no chip on", () => {
    expect(kept([])).toEqual([series, anime, muted]);
  });

  it("adds the kinds up", () => {
    expect(kept(["series", "anime"])).toEqual([series, anime, muted]);
    expect(kept(["anime"])).toEqual([anime]);
  });

  it("narrows the kinds kept to muted shows", () => {
    expect(kept(["muted"])).toEqual([muted]);
    expect(kept(["anime", "muted"])).toEqual([]);
  });
});

describe("calendarPlan", () => {
  it("sets today apart, keeps the week by day and gathers what follows", () => {
    const plan = calendarPlan(
      groupByDay(
        [0, 3, 8, 9, 30].map((offset) =>
          entry(at(offset), { entryId: `in-${offset}` }),
        ),
        NOW,
      ),
    );

    expect(plan.today?.items.map((e) => e.entryId)).toEqual(["in-0"]);
    expect(plan.week.map((day) => day.offset)).toEqual([3]);
    expect(plan.nextWeek.map((e) => e.entryId)).toEqual(["in-8", "in-9"]);
    expect(plan.later.map((e) => e.entryId)).toEqual(["in-30"]);
  });

  it("has no today when nothing comes out", () => {
    expect(calendarPlan(groupByDay([], NOW)).today).toBeNull();
  });
});

import type { PodcastProgressDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { describe, expect, it } from "vitest";
import { barHeights, podcastProgress } from "./podcast-progress";
import { podcastRhythm, silentSince } from "./podcast-rhythm";

const episode = (publishedAt: string, durationSec: number | null = 1800) => ({
  id: publishedAt,
  title: publishedAt,
  publishedAt,
  durationSec,
  heard: false,
  waiting: false,
});
const PROGRESS: PodcastProgressDto = {
  wave: [],
  hasEarlier: false,
  total: 148,
  next: null,
  episodesToListen: 0,
  waitingMin: null,
  waitingEstimated: false,
  heard: 0,
  listenedMin: 0,
  favorites: 0,
};
const LISTENING = { status: "LISTENING" } as const;

describe("podcastProgress", () => {
  it("says what waits and how long it lasts, a guess marked as one", () => {
    expect(
      podcastProgress(
        {
          ...PROGRESS,
          episodesToListen: 5,
          waitingMin: 189,
          waitingEstimated: true,
        },
        LISTENING,
        null,
      ),
    ).toEqual({
      title: m.podcast_to_listen_many({ count: 5 }),
      text: m.podcast_time_ahead({ time: `~${formatRuntime(189)}` }),
      done: false,
    });
  });

  it("is up to date only once nothing is left to offer", () => {
    const heard = { ...PROGRESS, heard: 42 };
    expect(podcastProgress(heard, LISTENING, null)).toEqual({
      title: m.podcast_episodes_caught_up(),
      text: m.podcast_heard_many({ count: 42 }),
      done: true,
    });

    const next = { id: "a" } as PodcastProgressDto["next"];
    expect(podcastProgress({ ...PROGRESS, next }, LISTENING, "Weekly")).toEqual(
      {
        title: m.podcast_episode_total_many({ count: 148 }),
        text: "Weekly",
        done: false,
      },
    );
  });

  it("says a show without an episode is empty, not up to date", () => {
    expect(podcastProgress({ ...PROGRESS, total: 0 }, LISTENING, null)).toEqual(
      { title: m.podcast_episodes_empty(), text: null, done: false },
    );
  });

  it("gives no count for a show the source cuts short", () => {
    expect(
      podcastProgress({ ...PROGRESS, total: null }, null, null).title,
    ).toBe(m.podcast_episodes_latest());
  });
});

describe("barHeights", () => {
  it("keeps the others tall beside a marathon, and gives an unknown length the usual one", () => {
    const [short, usual, unknown, marathon] = barHeights([
      episode("a", 900),
      episode("b", 1800),
      episode("c", null),
      episode("d", 36_000),
    ]);
    expect(marathon).toBe(1);
    expect(unknown).toBe(usual);
    expect(usual).toBeCloseTo(0.59);
    expect(short).toBeLessThan(usual);
  });
});

describe("podcastRhythm", () => {
  const NOW = new Date("2026-12-29T12:00:00Z");
  const every = (days: number, count = 8, last = "2026-12-24T12:00:00Z") =>
    Array.from({ length: count }, (_, i) =>
      episode(
        new Date(
          new Date(last).getTime() - (count - 1 - i) * days * 86_400_000,
        ).toISOString(),
      ),
    );

  it("names the day of a weekly show", () => {
    const rhythm = podcastRhythm(every(7), NOW);
    expect(rhythm?.weekday).toBeTruthy();
    expect(rhythm?.label).toBe(
      m.podcast_rhythm_weekly_on({ day: rhythm!.weekday! }),
    );
  });

  it.each([
    [1, m.podcast_rhythm_daily],
    [3, m.podcast_rhythm_several],
    [14, m.podcast_rhythm_fortnight],
    [30, m.podcast_rhythm_monthly],
  ])("reads an episode every %i days", (days, label) => {
    expect(podcastRhythm(every(days), NOW)?.label).toBe(label());
  });

  it("says nothing of a show too young, too loose or stopped", () => {
    expect(podcastRhythm(every(7, 3), NOW)).toBeNull();
    expect(podcastRhythm(every(60), NOW)).toBeNull();
    expect(podcastRhythm(every(7, 8, "2026-11-01T12:00:00Z"), NOW)).toBeNull();
  });
});

describe("silentSince", () => {
  const now = new Date("2026-12-31T12:00:00Z");

  it("dates the last episode of a show gone quiet for half a year", () => {
    const last = "2026-05-01T12:00:00Z";
    expect(
      silentSince([episode("2026-04-01T12:00:00Z"), episode(last)], now),
    ).toBe(last);
    expect(silentSince([episode("2026-09-01T12:00:00Z")], now)).toBeNull();
    expect(silentSince([], now)).toBeNull();
  });
});

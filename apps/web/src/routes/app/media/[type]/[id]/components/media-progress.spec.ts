import type {
  LibraryEntryDto,
  MediaDetailEpisodeDto,
  MediaDetailSeasonDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { dayLabel } from "#lib/work/stage/progress-words.js";
import { describe, expect, it } from "vitest";
import { movieProgress, seriesProgress } from "./media-progress";

const NOW = new Date("2026-12-23T12:00:00");

function episode(
  number: number,
  { airDate = "2024-01-01", watchedAt = null as string | null } = {},
): MediaDetailEpisodeDto {
  return {
    id: `e${number}`,
    number,
    title: null,
    airDate,
    runtimeMin: 30,
    seen: watchedAt !== null,
    watchCount: watchedAt ? 1 : 0,
    watches: watchedAt ? [{ id: `w${number}`, watchedAt }] : [],
  } as unknown as MediaDetailEpisodeDto;
}

const show = (
  episodes: MediaDetailEpisodeDto[],
  { airingFinished = true, number = 1 } = {},
) => ({
  type: "SERIES" as const,
  runtimeMin: 30,
  airingFinished,
  seasons: [{ number, episodes }] as unknown as MediaDetailSeasonDto[],
});

const entry = (
  status: LibraryEntryDto["status"],
  over: Partial<
    Pick<LibraryEntryDto, "rewatching" | "rewatchStartedAt" | "timesSeen">
  > = {},
) => ({
  status,
  rewatching: false,
  rewatchStartedAt: null,
  timesSeen: 0,
  ...over,
});

describe("seriesProgress", () => {
  it("counts a rewatch over what was seen when it began, a new season apart", () => {
    const began = "2026-12-10T20:00:00Z";
    const before = "2025-01-01T20:00:00Z";
    const seenAgain = episode(1, { watchedAt: before });
    seenAgain.watches.push({
      id: "again",
      episodeId: "e1",
      watchedAt: began,
    });
    const notYet = { ...episode(2, { watchedAt: before }), seen: false };
    const words = seriesProgress(
      show([seenAgain, notYet, episode(3)]),
      entry("REWATCHING", {
        rewatching: true,
        rewatchStartedAt: began,
        timesSeen: 1,
      }),
      null,
      NOW,
    )!;
    expect(words.share).toBe(0.5);
    expect(words.text).toContain(
      m.work_episodes_watched_one({ watched: 1, total: 2 }),
    );
  });

  it("says the time left and when it ends at the viewer's pace", () => {
    const words = seriesProgress(
      show([
        episode(1, { watchedAt: "2026-12-01T20:00:00Z" }),
        episode(2),
        episode(3),
      ]),
      entry("WATCHING"),
      "2027-02-02",
      NOW,
    )!;
    expect(words.title).toBe(m.work_time_left({ time: formatRuntime(60) }));
    expect(words.text).toContain(
      m.work_episodes_watched_one({ watched: 1, total: 3 }),
    );
    expect(words.text).toContain(
      m.work_pace_finish({ date: dayLabel("2027-02-02", NOW) }),
    );
    expect(words.share).toBeCloseTo(1 / 3);
    expect(words.done).toBe(false);
  });

  it("counts the wait once everything out is seen", () => {
    const words = seriesProgress(
      show(
        [
          episode(1, { watchedAt: "2026-12-01T20:00:00Z" }),
          episode(2, { airDate: "2027-01-04" }),
        ],
        { airingFinished: false },
      ),
      entry("UP_TO_DATE"),
      null,
      NOW,
    )!;
    expect(words).toMatchObject({
      title: m.work_caught_up(),
      done: true,
      share: 0.5,
      waiting: 0.5,
    });
    expect(words.text).toBe(
      m.work_next_episode({
        season: 1,
        episode: 2,
        when: m.media_airing_in_days({ days: 12 }).toLowerCase(),
        date: dayLabel("2027-01-04", NOW),
      }),
    );
  });

  it("admits it when what comes next has no date", () => {
    const words = seriesProgress(
      show([episode(1, { watchedAt: "2026-12-01T20:00:00Z" })], {
        airingFinished: false,
      }),
      entry("UP_TO_DATE"),
      null,
      NOW,
    )!;
    expect(words.text).toBe(m.work_next_unknown());
  });

  it("recaps a finished show", () => {
    const words = seriesProgress(
      show([
        episode(1, { watchedAt: "2026-07-01T20:00:00Z" }),
        episode(2, { watchedAt: "2026-12-01T20:00:00Z" }),
      ]),
      entry("COMPLETED"),
      null,
      NOW,
    )!;
    expect(words.title).toBe(m.work_series_finished());
    expect(words.text).toBe(
      `${m.media_season_episode_count({ count: 2 })}, ${formatRuntime(60)}, ${m.work_took_months({ count: 5 })}.`,
    );
    expect(words).toMatchObject({ done: true, share: 1, waiting: 0 });
  });

  it("says how many times the show was already seen", () => {
    const text = (...args: Parameters<typeof entry>) =>
      seriesProgress(
        show([episode(1, { watchedAt: "2026-12-01T20:00:00Z" }), episode(2)]),
        entry(...args),
        null,
        NOW,
      )!.text;

    expect(text("REWATCHING", { rewatching: true, timesSeen: 1 })).toContain(
      m.work_already_seen_one(),
    );
    expect(text("REWATCHING", { rewatching: true, timesSeen: 2 })).toContain(
      m.work_already_seen_many({ count: 2 }),
    );
    const notStarted = seriesProgress(
      show([episode(1), episode(2)]),
      entry("REWATCHING", { rewatching: true, timesSeen: 2 }),
      null,
      NOW,
    )!;
    expect(notStarted.text).toContain(m.work_already_seen_many({ count: 2 }));
    expect(text("WATCHING")).not.toContain(m.work_already_seen_one());

    const finished = seriesProgress(
      show([episode(1, { watchedAt: "2026-12-01T20:00:00Z" })]),
      entry("COMPLETED", { timesSeen: 3 }),
      null,
      NOW,
    )!;
    expect(finished.text).toContain(m.work_seen_times({ count: 3 }));
  });

  it("leaves specials out, and says nothing of a show without episodes", () => {
    expect(
      seriesProgress(
        show([episode(1)], { number: 0 }),
        entry("PLANNED"),
        null,
        NOW,
      ),
    ).toBeNull();
  });
});

describe("movieProgress", () => {
  const film = {
    runtimeMin: 166,
    movieRelease: {
      upcoming: true,
      publicDate: null,
      localDate: "2027-01-14",
      localType: "cinema" as const,
      region: "FR",
    },
  };
  const seen = {
    status: "COMPLETED" as const,
    finishedAt: "2026-04-02T12:00:00",
    lastWatchedAt: "2026-12-03T12:00:00",
    rewatching: false,
    replays: [{ id: "r1", finishedAt: "2026-12-03T12:00:00" }],
  };

  it("counts the days to a release", () => {
    expect(movieProgress(film, null, true, NOW)).toMatchObject({
      title: m.media_airing_in_days({ days: 22 }),
      text: m.work_release_cinema({ date: dayLabel("2027-01-14", NOW) }),
    });
  });

  it("counts the viewings, without a bar", () => {
    expect(movieProgress(film, seen, false, NOW)).toMatchObject({
      title: m.work_seen_times({ count: 2 }),
      text: m.work_last_on_date({ date: dayLabel("2026-12-03", NOW) }),
      share: null,
      done: true,
    });
  });

  it("says how long a film waiting to be seen is", () => {
    expect(
      movieProgress(
        film,
        {
          ...seen,
          status: "PLANNED",
          finishedAt: null,
          lastWatchedAt: null,
          replays: [],
        },
        false,
        NOW,
      ),
    ).toMatchObject({
      title: m.work_time_to_watch({ time: formatRuntime(166) }),
      done: false,
    });
  });
});

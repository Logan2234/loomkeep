import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { dayLabel } from "#lib/work/stage/progress-words.js";
import { describe, expect, it } from "vitest";
import { albumProgress } from "./album-progress";

const NOW = new Date(2026, 11, 23, 12);
const detail = {
  totalDurationMs: 40 * 60_000,
  upcoming: false,
  releaseDate: "2013-05-17",
  releaseDatePrecision: "day" as const,
};
const listened = {
  status: "LISTENED" as const,
  finishedAt: "2026-05-17T12:00:00Z",
  relistens: [
    { id: "b", finishedAt: "2026-12-15T12:00:00Z" },
    { id: "a", finishedAt: "2026-08-02T12:00:00Z" },
  ],
};

describe("albumProgress", () => {
  it("counts the listens and the time they add up to", () => {
    const words = albumProgress(detail, listened, NOW)!;
    expect(words).toMatchObject({
      done: true,
      share: null,
      title: m.work_listened_times({ count: 3 }),
    });
    expect(words.text).toContain(dayLabel("2026-12-15", NOW));
    expect(words.text).toContain(
      m.work_time_with_album({ time: formatRuntime(120) }),
    );
  });

  it("says how long an album not listened to is", () => {
    expect(
      albumProgress(
        detail,
        { status: "TO_LISTEN", finishedAt: null, relistens: [] },
        NOW,
      ),
    ).toMatchObject({
      done: false,
      title: m.work_time_to_listen({ time: formatRuntime(40) }),
      text: null,
    });
    expect(albumProgress(detail, null, NOW)).toBeNull();
  });

  it("counts down to a release, as precisely as it is dated", () => {
    const soon = { ...detail, upcoming: true, releaseDate: "2026-12-30" };
    expect(albumProgress(soon, null, NOW)?.title).toBe(
      m.media_airing_in_days({ days: 7 }),
    );
    expect(
      albumProgress({ ...soon, releaseDatePrecision: "year" }, null, NOW)
        ?.title,
    ).toBe(m.game_release_year({ year: 2026 }));
    expect(
      albumProgress({ ...soon, releaseDate: null }, null, NOW)?.title,
    ).toBe(m.game_release_tbd());
  });
});

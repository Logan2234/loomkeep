import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { gameScale, marksFit } from "#lib/work/stage/work-progress.js";
import { describe, expect, it } from "vitest";
import { gameProgress, minutesPlayed } from "./game-progress";

const NOW = new Date(2026, 11, 23, 12);
const TIME = {
  hastilyMin: 16 * 60,
  normallyMin: 22 * 60,
  completelyMin: 30 * 60,
  submissions: 120,
};
const detail = {
  timeToBeat: TIME,
  releaseDate: "2019-05-28",
  releaseDatePrecision: "DAY" as const,
  upcoming: false,
};
type Entry = NonNullable<Parameters<typeof gameProgress>[1]>;
type Run = Entry["playthroughs"][number];

const run = (number: number, over: Partial<Run> = {}): Run => ({
  id: `p${number}`,
  number,
  status: "ACTIVE",
  startedAt: null,
  finishedAt: null,
  sessionCount: 1,
  trackedMinutes: 60,
  ...over,
});
const entry = (over: Partial<Entry> = {}): Entry => ({
  status: "PLAYING",
  playtimeMinutes: 8 * 60,
  playthroughs: [run(1)],
  ...over,
});

describe("minutesPlayed", () => {
  it("counts what Steam measured in a first playthrough only", () => {
    expect(minutesPlayed(entry())).toBe(480);
    expect(minutesPlayed(entry({ playthroughs: [run(2), run(1)] }))).toBe(60);
  });
});

describe("gameScale", () => {
  it("runs to the longest length known, the others as marks", () => {
    expect(gameScale(TIME)).toEqual({
      fullMinutes: 1800,
      marks: [
        { at: 16 / 30, label: m.work_mark_rushed({ time: "16 h" }) },
        { at: 22 / 30, label: m.work_mark_normal({ time: "22 h" }) },
        { at: 1, label: m.work_mark_complete({ time: "30 h" }) },
      ],
    });
    expect(
      gameScale({ hastilyMin: null, normallyMin: null, completelyMin: null }),
    ).toBeNull();
  });
});

describe("gameProgress", () => {
  it("says what is left of a usual playthrough, then of the whole game", () => {
    const early = gameProgress(detail, entry(), "2027-01-18", NOW)!;
    expect(early.title).toBe(m.work_time_played({ time: "8 h" }));
    expect(early.share).toBeCloseTo(8 / 30);
    expect(early.text).toContain(m.work_time_still({ time: "14 h" }));
    expect(early.text).toContain("2027");

    const late = gameProgress(
      detail,
      entry({ playtimeMinutes: 25 * 60 }),
      null,
      NOW,
    )!;
    expect(late.text).toBe(m.work_time_still_complete({ time: "5 h" }));
  });

  it("has no bar for a game nobody timed", () => {
    const untimed = { ...detail, timeToBeat: null };
    expect(gameProgress(untimed, entry(), null, NOW)).toMatchObject({
      share: null,
      title: m.work_time_played({ time: "8 h" }),
      text: null,
    });
    expect(gameProgress(untimed, null, null, NOW)).toBeNull();
  });

  it("says how long a game not started is", () => {
    expect(gameProgress(detail, null, null, NOW)).toMatchObject({
      share: 0,
      title: m.work_time_to_play({ time: "22 h" }),
    });
  });

  it("congratulates once finished, with what it took", () => {
    const done = entry({
      status: "COMPLETED",
      playthroughs: [
        run(1, {
          status: "COMPLETED",
          startedAt: "2026-09-20T12:00:00Z",
          finishedAt: "2026-12-20T12:00:00Z",
        }),
      ],
    });
    expect(gameProgress(detail, done, null, NOW)).toMatchObject({
      done: true,
      share: 1,
      title: m.work_game_finished(),
      text: `${m.work_time_played({ time: "8 h" })}, ${m.work_took_months({ count: 3 })}.`,
    });
  });

  it("has no end to measure a game without one against, only the week", () => {
    const ongoing = entry({ status: "ONGOING" });
    expect(gameProgress(detail, ongoing, null, NOW, 200)).toMatchObject({
      share: null,
      title: m.work_time_played({ time: "8 h" }),
      text: m.work_played_this_week({ time: formatRuntime(200) }),
    });
    expect(gameProgress(detail, ongoing, null, NOW)?.text).toBeNull();
  });

  it("says what a paused game will have left", () => {
    const paused = gameProgress(
      detail,
      entry({ status: "PAUSED" }),
      null,
      NOW,
    )!;
    expect(paused.title).toBe(m.media_status_paused());
    expect(paused.share).toBeCloseTo(8 / 30);
    expect(paused.text).toBe(
      `${m.work_time_played({ time: "8 h" })}. ${m.work_left_once_resumed({ amount: "14 h" })}`,
    );
  });

  it("counts down to a dated release, and names a vague one", () => {
    const soon = { ...detail, upcoming: true, releaseDate: "2026-12-30" };
    expect(gameProgress(soon, null, null, NOW)?.title).toBe(
      m.media_airing_in_days({ days: 7 }),
    );
    expect(
      gameProgress({ ...soon, releaseDatePrecision: "YEAR" }, null, null, NOW),
    ).toMatchObject({ title: m.game_release_year({ year: 2026 }), text: null });
  });
});

describe("marksFit", () => {
  const at = (...marks: number[]) => marks.map((at) => ({ label: "", at }));

  it("puts each length under its mark when they stand apart", () => {
    expect(marksFit(at(0.53, 0.73, 1), 1000)).toBe(true);
  });

  it("spreads them when two would overlap or one would stick out", () => {
    expect(marksFit(at(0.5, 0.55, 1), 1000)).toBe(false);
    expect(marksFit(at(0.02, 0.4, 1), 1000)).toBe(false);
    expect(marksFit(at(0.5, 0.85, 1), 1000)).toBe(false);
    expect(marksFit(at(0.53, 0.73, 1), 500)).toBe(false);
  });
});

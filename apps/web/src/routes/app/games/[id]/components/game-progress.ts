import type {
  GameDetailDto,
  GameEntryDto,
} from "#lib/api/generated/contracts.js";
import { gameReleaseLabel } from "#lib/games/game-release.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import {
  countdownLabel,
  dayLabel,
  daysUntil,
  sentences,
  spanLabel,
  type WorkProgressWords,
} from "#lib/work/stage/progress-words.js";
import { gameScale } from "#lib/work/stage/work-progress.js";

type Played = Pick<GameEntryDto, "status" | "playtimeMinutes" | "playthroughs">;

/**
 * The time of the playthrough in progress. The first one counts what Steam
 * measured before any session was logged; a later one, its sessions only.
 */
export function minutesPlayed(entry: Played): number {
  const active = entry.playthroughs.find((p) => p.status === "ACTIVE");
  return active && active.number > 1
    ? active.trackedMinutes
    : entry.playtimeMinutes;
}

/** How far the viewer is in a game, against how long it usually takes. */
export function gameProgress(
  detail: Pick<
    GameDetailDto,
    "timeToBeat" | "releaseDate" | "releaseDatePrecision" | "upcoming"
  >,
  entry: Played | null,
  /** At the viewer's pace, YYYY-MM-DD. */
  estimatedEnd: string | null,
  now: Date,
  /** Played since Monday. */
  weekMinutes = 0,
): WorkProgressWords | null {
  const words = { share: null, waiting: 0, done: false, text: null };

  if (detail.upcoming) {
    const label = gameReleaseLabel(
      detail.releaseDate,
      detail.releaseDatePrecision,
    );
    if (!label) return null;

    if (detail.releaseDatePrecision !== "DAY") {
      return { ...words, title: label };
    }

    const date = detail.releaseDate!;
    return {
      ...words,
      title: countdownLabel(daysUntil(date, now)),
      text: m.work_release_on({ date: dayLabel(date, now) }),
    };
  }

  const scale = gameScale(detail.timeToBeat);
  const usual = detail.timeToBeat?.normallyMin ?? null;
  const minutes = entry ? minutesPlayed(entry) : 0;
  const played = m.work_time_played({ time: formatRuntime(minutes) });

  if (entry?.status === "COMPLETED") {
    const last = entry.playthroughs.find((p) => p.status === "COMPLETED");
    const took =
      last?.startedAt && last.finishedAt
        ? spanLabel(last.startedAt, last.finishedAt)
        : null;
    const recap = [entry.playtimeMinutes > 0 && played, took]
      .filter(Boolean)
      .join(", ");
    return {
      ...words,
      done: true,
      share: 1,
      title: m.work_game_finished(),
      text: recap ? `${recap}.` : null,
    };
  }

  if (entry?.status === "DROPPED") {
    return {
      ...words,
      share: scale && Math.min(1, minutes / scale.fullMinutes),
      title: m.work_dropped(),
      text: minutes > 0 ? `${played}.` : null,
    };
  }

  if (entry?.status === "ONGOING") {
    // No end, so nothing to be part of the way through.
    return {
      ...words,
      title: minutes > 0 ? played : m.game_status_ongoing(),
      text:
        weekMinutes > 0
          ? m.work_played_this_week({
              time: formatRuntime(weekMinutes),
            })
          : null,
    };
  }

  if (entry?.status === "PAUSED") {
    return {
      ...words,
      share: scale && Math.min(1, minutes / scale.fullMinutes),
      title: m.media_status_paused(),
      text: sentences(
        minutes > 0 && `${played}.`,
        usual !== null &&
          minutes < usual &&
          m.work_left_once_resumed({ amount: formatRuntime(usual - minutes) }),
      ),
    };
  }

  if (minutes === 0) {
    return scale
      ? {
          ...words,
          share: 0,
          title: m.work_time_to_play({
            time: formatRuntime(usual ?? scale.fullMinutes),
          }),
        }
      : null;
  }

  const full = detail.timeToBeat?.completelyMin ?? null;
  return {
    ...words,
    share: scale && Math.min(1, minutes / scale.fullMinutes),
    title: played,
    text: sentences(
      usual && minutes < usual
        ? m.work_time_still({ time: formatRuntime(usual - minutes) })
        : full && minutes < full
          ? m.work_time_still_complete({ time: formatRuntime(full - minutes) })
          : null,
      estimatedEnd && m.work_pace_finish({ date: dayLabel(estimatedEnd, now) }),
    ),
  };
}

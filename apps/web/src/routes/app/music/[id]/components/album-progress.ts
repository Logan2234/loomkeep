import type {
  MusicDetailDto,
  MusicEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import {
  formatDate,
  formatRuntime,
  MONTH_YEAR_OPTIONS,
} from "#lib/ui/format.js";
import {
  countdownLabel,
  dayLabel,
  daysUntil,
  sentences,
  type WorkProgressWords,
} from "#lib/work/stage/progress-words.js";

/** Every listen of an album, the latest first. */
function listenDates(
  entry: Pick<MusicEntryDto, "finishedAt" | "relistens">,
): string[] {
  return [
    ...entry.relistens.map((relisten) => relisten.finishedAt),
    ...(entry.finishedAt ? [entry.finishedAt] : []),
  ]
    .sort()
    .reverse();
}

/** An album has no bar, as a film: listened to, or how long it is. */
export function albumProgress(
  detail: Pick<
    MusicDetailDto,
    "totalDurationMs" | "upcoming" | "releaseDate" | "releaseDatePrecision"
  >,
  entry: Pick<MusicEntryDto, "status" | "finishedAt" | "relistens"> | null,
  now: Date,
): WorkProgressWords | null {
  const words = { share: null, waiting: 0, done: false, text: null };

  if (detail.upcoming) {
    const { releaseDate: date, releaseDatePrecision: precision } = detail;
    if (!date) return { ...words, title: m.game_release_tbd() };

    if (precision === "day") {
      return {
        ...words,
        title: countdownLabel(daysUntil(date, now)),
        text: m.work_release_on({ date: dayLabel(date, now) }),
      };
    }

    return {
      ...words,
      title:
        precision === "month"
          ? m.game_release_month({
              month: formatDate(`${date.slice(0, 7)}-15`, MONTH_YEAR_OPTIONS),
            })
          : m.game_release_year({ year: date.slice(0, 4) }),
    };
  }

  if (!entry) return null;

  const minutes = Math.round((detail.totalDurationMs ?? 0) / 60_000);
  const length =
    minutes > 0
      ? m.work_time_to_listen({ time: formatRuntime(minutes) })
      : null;

  if (entry.status === "DROPPED") {
    return { ...words, title: m.work_dropped(), text: length && `${length}.` };
  }

  const listens = listenDates(entry);

  if (listens.length > 0) {
    const once = listens.length === 1;
    return {
      ...words,
      done: entry.status === "LISTENED",
      title: once
        ? m.work_listened_once()
        : m.work_listened_times({ count: listens.length }),
      text: sentences(
        (once ? m.work_on_date : m.work_last_on_date)({
          date: dayLabel(new Date(listens[0]), now),
        }),
        !once &&
          minutes > 0 &&
          m.work_time_with_album({
            time: formatRuntime(minutes * listens.length),
          }),
      ),
    };
  }

  return length ? { ...words, title: length } : null;
}

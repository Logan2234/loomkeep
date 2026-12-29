import type { PodcastProgressDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { DAY_MS } from "#lib/ui/date.js";
import { formatDate } from "#lib/ui/format.js";
import { median } from "./podcast-progress";

export interface PodcastRhythm {
  label: string;
  /** "Thursday", when nearly every episode comes out that day. */
  weekday: string | null;
}

/** What a rhythm is read from: enough to see one, recent enough to hold. */
const LATEST = 12;
const FEWEST = 4;

/**
 * How often a show comes out, from its latest episodes; null when it follows
 * no pace, or stopped.
 */
export function podcastRhythm(
  wave: Pick<PodcastProgressDto["wave"][number], "publishedAt">[],
  now: Date,
): PodcastRhythm | null {
  const days = wave
    .slice(-LATEST)
    .map((episode) => new Date(episode.publishedAt));
  if (days.length < FEWEST) return null;

  const gap = median(
    days.slice(1).map((day, i) => (day.getTime() - days[i].getTime()) / DAY_MS),
  )!;
  const silence = (now.getTime() - days.at(-1)!.getTime()) / DAY_MS;
  if (silence > Math.max(gap * 3, 14)) return null;

  if (gap < 1.5) return { label: m.podcast_rhythm_daily(), weekday: null };
  if (gap < 5) return { label: m.podcast_rhythm_several(), weekday: null };

  if (gap <= 9) {
    const weekday = usualWeekday(days);
    return {
      label: weekday
        ? m.podcast_rhythm_weekly_on({ day: weekday })
        : m.podcast_rhythm_weekly(),
      weekday,
    };
  }

  if (gap >= 12 && gap <= 17) {
    return { label: m.podcast_rhythm_fortnight(), weekday: null };
  }

  return gap >= 25 && gap <= 36
    ? { label: m.podcast_rhythm_monthly(), weekday: null }
    : null;
}

function usualWeekday(days: Date[]): string | null {
  const byDay = Map.groupBy(days, (day) =>
    formatDate(day, { weekday: "long" }),
  );
  const [name, same] = [...byDay].sort(
    ([, a], [, b]) => b.length - a.length,
  )[0];
  return same.length >= days.length * 0.75 ? name : null;
}

import type { WatchStaleness } from "@loomkeep/shared/contracts";
import {
  DORMANT_AFTER_DAYS,
  FORGOTTEN_AFTER_DAYS,
} from "@loomkeep/shared/contracts";
import type { MediaType } from "@loomkeep/shared/enums";
import { DAY_MS } from "../common/date.util";
import type { VideoTypeSplitResponseDto } from "./dto/video-stats-response.dto";

export interface TypeSplitInput {
  type: MediaType;
  minutes: number;
}

/** Groups minutes by media type — the movie/series/anime split. */
export function computeTypeSplit(
  rows: TypeSplitInput[],
): VideoTypeSplitResponseDto[] {
  const byType = new Map<MediaType, { count: number; minutes: number }>();

  for (const r of rows) {
    const cur = byType.get(r.type) ?? { count: 0, minutes: 0 };
    cur.count++;
    cur.minutes += r.minutes;
    byType.set(r.type, cur);
  }

  return [...byType.entries()]
    .map(([type, v]) => ({ type, ...v }))
    .sort((a, b) => b.minutes - a.minutes);
}

export interface SeasonProgressInput {
  /** Episodes aired so far (see the "à jour" convention in computeProgress). */
  totalEpisodes: number;
  watchedEpisodes: number;
}

/** A season counts once every episode aired so far has been watched. */
export function countCompletedSeasons(seasons: SeasonProgressInput[]): number {
  return seasons.filter(
    (s) => s.totalEpisodes > 0 && s.watchedEpisodes >= s.totalEpisodes,
  ).length;
}

/** Last-touched timestamp per media item, from raw episode watches. */
export function lastWatchedPerMediaItem(
  watches: { mediaItemId: string; watchedAt: Date }[],
): Map<string, Date> {
  const result = new Map<string, Date>();

  for (const w of watches) {
    const cur = result.get(w.mediaItemId);
    if (!cur || w.watchedAt > cur) result.set(w.mediaItemId, w.watchedAt);
  }

  return result;
}

// Mutually exclusive with the shared `isDormant` window: 30-180 days is
// "paused", 180+ is "forgotten" — `lastTouched` must already be known (a series
// never watched at all is neither).
export function classifyStaleness(
  lastTouched: Date,
  now: Date = new Date(),
): WatchStaleness | null {
  const days = (now.getTime() - lastTouched.getTime()) / DAY_MS;
  if (days >= FORGOTTEN_AFTER_DAYS) return "FORGOTTEN";
  if (days >= DORMANT_AFTER_DAYS) return "PAUSED";
  return null;
}

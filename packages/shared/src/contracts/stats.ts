import { Domain } from "../enums";

/**
 * The domains covered by the stats feature today. A subset of `Domain`:
 * PODCASTS has no listening data yet (shows only) and BOARDGAMES no catalogue,
 * so both stay out of stats aggregation until their own increment.
 */
export const STATS_DOMAINS = [
  Domain.MEDIA,
  Domain.GAMES,
  Domain.BOOKS,
  Domain.MUSIC,
] as const;
export type StatsDomain = (typeof STATS_DOMAINS)[number];

/**
 * Shared status vocabulary every domain's own status enum reduces to, so a
 * cross-domain view can sum counts without knowing each domain's specific
 * states (EntryStatus/GameStatus/BookStatus/MusicStatus all differ).
 */
export const StatsStatusBucket = {
  PLANNED: "PLANNED",
  IN_PROGRESS: "IN_PROGRESS",
  DONE: "DONE",
  DROPPED: "DROPPED",
} as const;
export type StatsStatusBucket =
  (typeof StatsStatusBucket)[keyof typeof StatsStatusBucket];

/** A possession breakdown either has enough opt-in data to show, or doesn't. */
export type PossessionBreakdownDto =
  | { sufficientData: true; byStatus: { status: string; count: number }[] }
  | { sufficientData: false; renseignedRatio: number };

/**
 * Time window for the temporal filters on /stats. Distinct from admin's
 * `TrendPeriod` (a bucket *size* for trend curves) — this is a filter
 * *window* applied to all-time aggregates.
 */
export const STATS_WINDOWS = ["ALL", "YEAR", "MONTH", "WEEK"] as const;
export type StatsWindow = (typeof STATS_WINDOWS)[number];

/** Staleness bucket for a WATCHING series/anime — mutually exclusive. */
export const WATCH_STALENESS = ["PAUSED", "GHOST"] as const;
export type WatchStaleness = (typeof WATCH_STALENESS)[number];

export type RatingVsCommunityDto =
  | {
      sufficientData: true;
      yourAverage: number;
      communityAverage: number;
      sampleSize: number;
    }
  | { sufficientData: false; sampleSize: number };

export type OnThisDayKind = "watched" | "started" | "finished";

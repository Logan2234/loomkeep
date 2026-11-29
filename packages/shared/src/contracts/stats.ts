import { Domain } from "../enums";

/**
 * The domains covered by the stats feature today. A subset of `Domain`:
 * PODCASTS/BOARDGAMES are scaffolded but have no catalogue data yet, so they
 * stay out of stats aggregation until their own increment.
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

/**
 * Ratio of entries with an opt-in ownership status (i.e. not NONE) below
 * which the possession breakdown reads as noise rather than signal — the UI
 * shows a "pas assez de données" guard instead of a near-empty chart.
 */
export const POSSESSION_MIN_RATIO = 0.3;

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

export interface RatingBucketDto {
  /** 1..10, integer. */
  rating: number;
  count: number;
}

/** Staleness bucket for a WATCHING series/anime — mutually exclusive. */
export const WATCH_STALENESS = ["PAUSED", "GHOST"] as const;
export type WatchStaleness = (typeof WATCH_STALENESS)[number];

/**
 * "Your average vs the community" needs enough works rated by both you and
 * at least one other user to mean anything — below the threshold it reads
 * as noise, so the front shows a "pas assez de données" guard instead.
 */
export const RATING_VS_COMMUNITY_MIN_SAMPLE = 10;

export type RatingVsCommunityDto =
  | {
      sufficientData: true;
      yourAverage: number;
      communityAverage: number;
      sampleSize: number;
    }
  | { sufficientData: false; sampleSize: number };

export type OnThisDayKind = "watched" | "started" | "finished";

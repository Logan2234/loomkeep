import type { Prisma } from "@prisma/client";

/**
 * Source airing-status strings that mean "the show is over, no more episodes
 * are coming": TMDB's "Ended" and "Canceled".
 * Anything else (Returning Series, In Production…), and
 * any unknown/absent value, is treated as still airing — fail-safe, since
 * this also feeds the gamification SEASON_COMPLETED/SERIES_COMPLETED XP
 * verifiers, where a false "finished" would credit XP for a season that
 * isn't actually done.
 */
const FINISHED_AIRING_STATUSES = new Set(["ENDED", "CANCELED"]);

/** Normalise a free-form source airing status to "has finished airing". */
export function isAiringFinished(status: string | null | undefined): boolean {
  if (!status) return false;
  return FINISHED_AIRING_STATUSES.has(status.toUpperCase());
}

/** An undated episode counts as aired: the source often never dates old ones. */
export const isAired = (
  episode: { airDate: Date | null },
  now: Date = new Date(),
): boolean => episode.airDate === null || episode.airDate <= now;

/** {@link isAired} as a query condition. */
export const airedWhere = (now: Date = new Date()) =>
  ({
    OR: [{ airDate: null }, { airDate: { lte: now } }],
  }) satisfies Prisma.EpisodeWhereInput;

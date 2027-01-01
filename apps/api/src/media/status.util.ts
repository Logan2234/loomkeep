import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { isAiringFinished } from "./airing-status.util";

// Re-exported under this module's original name; the logic is shared with the
// gamification module's SEASON_COMPLETED/SERIES_COMPLETED
// verifiers so both agree on the same "has finished airing" answer.
export { isAiringFinished as normalizeAiringFinished };

/** What a series' status reads of its regular episodes. */
export interface EpisodeCounts {
  /** Seen at least once. */
  watched: number;
  /** Out and never seen; an announced one isn't left to watch. */
  left: number;
  total: number;
}

/**
 * Effective library status, one at a time. DROPPED is a manual override that
 * wins over everything; every other status is derived from what was watched
 * (+ airing status for series/anime), so it can never drift from it.
 *
 * - Movies have no episodes: their stored status is the source of truth
 *   (COMPLETED = seen, anything else = to watch). One to see again is back to
 *   PLANNED.
 * - Series/anime: nothing watched → PLANNED, an episode out left to see →
 *   WATCHING, none left → COMPLETED if the show is over, else UP_TO_DATE. A
 *   rewatch under way → REWATCHING, until all it covers is seen again.
 */
export function deriveStatus(
  type: MediaType,
  counts: EpisodeCounts | null,
  airingFinished: boolean,
  storedStatus: EntryStatus,
  rewatching = false,
): EntryStatus {
  if (storedStatus === "DROPPED") return storedStatus;

  if (type === "MOVIE") {
    return storedStatus === "COMPLETED" && !rewatching
      ? "COMPLETED"
      : "PLANNED";
  }

  if (rewatching) return "REWATCHING";
  if (!counts || counts.watched === 0) return "PLANNED";
  if (counts.left > 0) return "WATCHING";
  return airingFinished && counts.watched >= counts.total
    ? "COMPLETED"
    : "UP_TO_DATE";
}

/** The columns `entryStatus` reads. */
export const STATUS_SELECT = {
  status: true,
  watchedEpisodes: true,
  rewatchStartedAt: true,
  mediaItem: {
    select: { id: true, type: true, status: true, episodeCount: true },
  },
} satisfies Prisma.MediaEntrySelect;

/**
 * `deriveStatus` from an entry's materialized counts: the status every list,
 * figure and export shows. `announced` comes from `announcedEpisodes`: the
 * materialized total can't tell an episode still to come.
 */
export function entryStatus(
  entry: {
    status: string;
    watchedEpisodes: number;
    rewatchStartedAt: Date | null;
    mediaItem: {
      id: string;
      type: string;
      status: string | null;
      episodeCount: number;
    };
  },
  announced: ReadonlyMap<string, number>,
): EntryStatus {
  const { mediaItem, watchedEpisodes: watched } = entry;
  const total = mediaItem.episodeCount;
  return deriveStatus(
    mediaItem.type as MediaType,
    {
      watched,
      total,
      left: Math.max(0, total - watched - (announced.get(mediaItem.id) ?? 0)),
    },
    isAiringFinished(mediaItem.status),
    entry.status as EntryStatus,
    !!entry.rewatchStartedAt,
  );
}

/**
 * How many regular episodes still to come, and not seen all the same, each
 * series of the user's library has, by media id: only those with some.
 */
export async function announcedEpisodes(
  prisma: PrismaService,
  userId: string,
  mediaItemIds?: string[],
  now = new Date(),
): Promise<Map<string, number>> {
  const announced = await prisma.episode.findMany({
    where: {
      airDate: { gt: now },
      watches: { none: { userId } },
      season: {
        number: { gt: 0 },
        mediaItemId: mediaItemIds && { in: mediaItemIds },
        mediaItem: { entries: { some: { userId } } },
      },
    },
    select: { season: { select: { mediaItemId: true } } },
  });
  const counts = new Map<string, number>();

  for (const { season } of announced)
    counts.set(season.mediaItemId, (counts.get(season.mediaItemId) ?? 0) + 1);

  return counts;
}

import type { PodcastSource } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { canonicalExternalId } from "../common/external-id.util";
import type { PodcastEntryResponseDto } from "./dto/podcast-entry-response.dto";
import type { WaitingEpisodes } from "./podcast-backlog.queries";
import { podcastCoverUrl } from "./podcast-cover.util";

export const ENTRY_INCLUDE = {
  podcastItem: { include: { externalIds: true } },
} satisfies Prisma.PodcastEntryInclude;

export type EntryWithPodcast = Prisma.PodcastEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

export function toEntryDto(
  entry: EntryWithPodcast,
  rating: number | null,
  waiting: WaitingEpisodes | undefined,
): PodcastEntryResponseDto {
  const podcast = entry.podcastItem;
  return {
    id: entry.id,
    podcast: {
      id: podcast.id,
      title: podcast.title,
      author: podcast.author,
      coverUrl: podcastCoverUrl(podcast.coverUrl),
      canonicalSource: podcast.canonicalSource as PodcastSource,
      sourceId: canonicalExternalId(podcast, podcast.externalIds),
    },
    status: entry.status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    episodeAlertsEnabled: entry.episodeAlertsAt !== null,
    episodesToListen: waiting?.count ?? 0,
    waitingMin: toMinutes(waiting),
  };
}

/** How long the waiting episodes last, in whole minutes. */
export const toMinutes = (
  waiting: WaitingEpisodes | null | undefined,
): number | null =>
  typeof waiting?.minutes === "number" ? Math.round(waiting.minutes) : null;

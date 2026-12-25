import type { PodcastSource } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { canonicalExternalId } from "../common/external-id.util";
import type { PodcastEntryResponseDto } from "./dto/podcast-entry-response.dto";

export const ENTRY_INCLUDE = {
  podcastItem: { include: { externalIds: true } },
} satisfies Prisma.PodcastEntryInclude;

export type EntryWithPodcast = Prisma.PodcastEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

export function toEntryDto(
  entry: EntryWithPodcast,
  rating: number | null,
  episodesToListen: number,
): PodcastEntryResponseDto {
  const podcast = entry.podcastItem;
  return {
    id: entry.id,
    podcast: {
      id: podcast.id,
      title: podcast.title,
      author: podcast.author,
      coverUrl: podcast.coverUrl,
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
    episodesToListen,
  };
}

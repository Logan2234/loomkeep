import type { Prisma } from "@prisma/client";
import type { PodcastEpisodeResponseDto } from "./dto/podcast-episode-response.dto";
import type { ProviderPodcastEpisode } from "./providers/podcast-provider.types";

/** A member's own listens of an episode, the latest first. */
export const listensOf = (userId: string) =>
  ({
    listens: {
      where: { userId },
      orderBy: { listenedAt: { sort: "desc", nulls: "last" } },
      select: { listenedAt: true },
    },
  }) satisfies Prisma.PodcastEpisodeInclude;

export type EpisodeWithListens = Prisma.PodcastEpisodeGetPayload<{
  include: ReturnType<typeof listensOf>;
}>;

export function toEpisodeDto(
  episode: EpisodeWithListens,
): PodcastEpisodeResponseDto {
  return {
    id: episode.id,
    title: episode.title,
    type: episode.type,
    publishedAt: episode.publishedAt.toISOString(),
    durationSec: episode.durationSec,
    season: episode.season,
    number: episode.number,
    overview: episode.overview,
    url: episode.url,
    listenCount: episode.listens.length,
    lastListenedAt: episode.listens[0]?.listenedAt?.toISOString() ?? null,
  };
}

/** An episode of a show nobody tracks, straight from the source. */
export function toPreviewEpisodeDto({
  guid,
  publishedAt,
  ...episode
}: ProviderPodcastEpisode): PodcastEpisodeResponseDto {
  return {
    ...episode,
    id: guid,
    publishedAt: publishedAt.toISOString(),
    listenCount: 0,
    lastListenedAt: null,
  };
}

import type { Prisma } from "@prisma/client";
import type { PodcastEpisodeResponseDto } from "./dto/podcast-episode-response.dto";
import type { ProviderPodcastEpisode } from "./providers/podcast-provider.types";

/** What a member did with an episode: their listens, the latest first, and their star. */
export const activityOf = (userId: string) =>
  ({
    listens: {
      where: { userId },
      orderBy: { listenedAt: { sort: "desc", nulls: "last" } },
      select: { listenedAt: true },
    },
    favorites: {
      where: { podcastEntry: { userId } },
      select: { episodeId: true },
    },
  }) satisfies Prisma.PodcastEpisodeInclude;

export type EpisodeWithActivity = Prisma.PodcastEpisodeGetPayload<{
  include: ReturnType<typeof activityOf>;
}>;

export function toEpisodeDto(
  episode: EpisodeWithActivity,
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
    favorite: episode.favorites.length > 0,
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
    favorite: false,
    lastListenedAt: null,
  };
}

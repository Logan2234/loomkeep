import type { PagedResult } from "@loomkeep/shared/contracts";
import type { PodcastEpisodeType } from "@loomkeep/shared/enums";

export class PodcastEpisodeResponseDto {
  /** The feed's own id for a show nobody tracks yet: it can't be listened to. */
  id!: string;
  title!: string;
  type!: PodcastEpisodeType;

  /** When it came out (ISO). */
  publishedAt!: string;
  durationSec!: number | null;

  /** As the feed numbers it; many don't. */
  season!: number | null;
  number!: number | null;

  /** Plain text, shortened by the source. */
  overview!: string | null;

  /** Its page, or its audio file when the feed gives no page. */
  url!: string | null;

  /** How many times the current user listened to it. */
  listenCount!: number;

  /** Starred by the current user, in a show they track. */
  favorite!: boolean;

  /** Their last listen (ISO); null when never, or when its date isn't known. */
  lastListenedAt!: string | null;
}

/** A page of a show's episodes, with where the current user stands in it. */
export class PodcastEpisodesResponseDto implements PagedResult<PodcastEpisodeResponseDto> {
  items!: PodcastEpisodeResponseDto[];
  hasMore!: boolean;

  /** Under the same filter, across every page. */
  total!: number;

  /** The episode to hear next; null when caught up or not following. */
  next!: PodcastEpisodeResponseDto | null;

  /** The source gives only its newest episodes: earlier ones are missing. */
  hasOlderEpisodes!: boolean;
}

import type { ApiV1HistoryEventResponseDto } from "./api-v1-history-event-response.dto";

export class ApiV1HistoryEpisodeResponseDto implements NonNullable<
  ApiV1HistoryEventResponseDto["episode"]
> {
  /**
   * Season number; 0 holds the specials. Null for a podcast that doesn't
   * number them.
   * @example 2
   */
  seasonNumber!: number | null;

  /**
   * Episode number within the season. Null for a podcast that doesn't number
   * them.
   * @example 4
   */
  episodeNumber!: number | null;

  /**
   * The episode's title; null when the catalogue has none.
   * @example "Hide and Seek"
   */
  title!: string | null;
}

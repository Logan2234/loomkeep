import type { ApiV1HistoryEventResponseDto } from "./api-v1-history-event-response.dto";

export class ApiV1HistoryEpisodeResponseDto implements NonNullable<
  ApiV1HistoryEventResponseDto["episode"]
> {
  /**
   * Season number; 0 holds the specials.
   * @example 2
   */
  seasonNumber!: number;

  /**
   * Episode number within the season.
   * @example 4
   */
  episodeNumber!: number;

  /**
   * The episode's title; null when the catalogue has none.
   * @example "Hide and Seek"
   */
  title!: string | null;
}

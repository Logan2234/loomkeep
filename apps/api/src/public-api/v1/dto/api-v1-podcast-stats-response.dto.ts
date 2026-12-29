import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

export class ApiV1PodcastStatsResponseDto implements NonNullable<
  ApiV1StatsSummaryResponseDto["podcasts"]
> {
  /**
   * Episodes listened to, a repeat each time.
   * @example 312
   */
  episodesListened!: number;

  /**
   * Length of the episodes listened to, in minutes, for those whose feed
   * gives one.
   * @example 14820
   */
  listenDurationMin!: number;
}

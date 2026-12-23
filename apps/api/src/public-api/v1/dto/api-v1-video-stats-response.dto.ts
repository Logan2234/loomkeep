import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

export class ApiV1VideoStatsResponseDto implements NonNullable<
  ApiV1StatsSummaryResponseDto["video"]
> {
  /**
   * Time spent watching films and episodes, in minutes.
   * @example 182340
   */
  totalMinutes!: number;

  /**
   * Episodes watched, rewatches included.
   * @example 3214
   */
  episodesWatched!: number;
}

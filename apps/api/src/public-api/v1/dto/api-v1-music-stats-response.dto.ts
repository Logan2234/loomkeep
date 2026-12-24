import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

export class ApiV1MusicStatsResponseDto implements NonNullable<
  ApiV1StatsSummaryResponseDto["music"]
> {
  /**
   * Length of the albums listened to, in minutes.
   * @example 9640
   */
  listenDurationMin!: number;
}

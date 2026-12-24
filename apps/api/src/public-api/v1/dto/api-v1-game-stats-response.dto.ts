import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

export class ApiV1GameStatsResponseDto implements NonNullable<
  ApiV1StatsSummaryResponseDto["games"]
> {
  /**
   * Time spent playing, in minutes.
   * @example 24310
   */
  totalPlaytimeMinutes!: number;
}

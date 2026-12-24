import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

export class ApiV1ReadingGoalResponseDto implements NonNullable<
  NonNullable<ApiV1StatsSummaryResponseDto["books"]>["readingGoal"]
> {
  /**
   * The goal's year.
   * @example 2026
   */
  year!: number;

  /**
   * Books to read that year.
   * @example 24
   */
  target!: number;

  /**
   * Books finished so far that year.
   * @example 17
   */
  completed!: number;
}

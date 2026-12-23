import type { ApiV1StatsSummaryResponseDto } from "./api-v1-stats-summary-response.dto";

import { ApiProperty } from "@nestjs/swagger";
import { ApiV1ReadingGoalResponseDto } from "./api-v1-reading-goal-response.dto";
export class ApiV1BookStatsResponseDto implements NonNullable<
  ApiV1StatsSummaryResponseDto["books"]
> {
  /**
   * Pages read in total.
   * @example 18420
   */
  pagesRead!: number;

  /** This year's reading goal; null when none is set. */
  @ApiProperty({ type: ApiV1ReadingGoalResponseDto, nullable: true })
  readingGoal!: ApiV1ReadingGoalResponseDto | null;
}

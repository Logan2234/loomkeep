import { READING_GOAL_LIMITS } from "@loomkeep/shared/contracts";
import { IsInt, Max, Min } from "class-validator";

/** Body for setting/updating the reading goal for a given year. */
export class UpsertReadingGoalDto {
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @IsInt()
  @Min(READING_GOAL_LIMITS.min)
  @Max(READING_GOAL_LIMITS.max)
  target!: number;
}

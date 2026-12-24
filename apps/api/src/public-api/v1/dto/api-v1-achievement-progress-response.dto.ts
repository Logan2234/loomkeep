import type { ApiV1AchievementResponseDto } from "./api-v1-achievement-response.dto";

export class ApiV1AchievementProgressResponseDto implements NonNullable<
  ApiV1AchievementResponseDto["progress"]
> {
  /**
   * Progress so far.
   * @example 37
   */
  current!: number;

  /**
   * What unlocking takes.
   * @example 50
   */
  target!: number;
}

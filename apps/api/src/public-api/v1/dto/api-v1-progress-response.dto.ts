import { ApiProperty } from "@nestjs/swagger";
export class ApiV1ProgressResponseDto {
  /**
   * How far along: episodes watched or listened to, current page or minutes played.
   * @example 12
   */
  current!: number;

  /**
   * The total, when known: episodes aired or pages; null for a game's length,
   * a book without a page count or a podcast whose catalogue lacks its oldest
   * episodes.
   * @example 19
   */
  total!: number | null;

  /**
   * What `current` and `total` count.
   * @example "episodes"
   */
  @ApiProperty({ enum: ["episodes", "pages", "minutes"] })
  unit!: "episodes" | "pages" | "minutes";
}

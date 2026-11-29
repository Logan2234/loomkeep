import { ApiProperty } from "@nestjs/swagger";
import { LeaderboardEntryResponseDto } from "./leaderboard-entry-response.dto";

/**
 * `entries` is capped at the top 100 without pagination.
 * `viewerOutsideTop` carries the viewer's own row only when it did NOT make
 * that cut — when it did, the viewer's row is already in `entries` (flagged
 * `isViewer`) and this is null, so the UI never shows both at once. Also
 * null when the viewer has zero XP for the period (not ranked yet).
 */
export class LeaderboardResponseDto {
  @ApiProperty({ type: LeaderboardEntryResponseDto, isArray: true })
  entries!: LeaderboardEntryResponseDto[];

  @ApiProperty({ type: LeaderboardEntryResponseDto, nullable: true })
  viewerOutsideTop!: LeaderboardEntryResponseDto | null;
}

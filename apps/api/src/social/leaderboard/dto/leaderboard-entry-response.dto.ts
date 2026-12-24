import { ApiProperty } from "@nestjs/swagger";

/**
 * Deliberately lean, not a `UserSummaryDto`: it carries
 * no `profileAccess`, so a PRIVATE row is never distinguishable from a
 * PUBLIC one — the leaderboard shows a pseudo and nothing else, ever.
 *
 * `level` is never sent — same rule as everywhere else in gamification: the
 * client derives it from `totalXp` via `levelForXp()`, `xp` being only what the
 * period brought.
 *
 * `avatarUrl` is null (client falls back to the identicon) whenever the row
 * is a PRIVATE account the viewer isn't friends with, regardless of whether
 * they uploaded a real photo. This is stricter than the profile page, which
 * shows a PRIVATE stranger's real avatar.
 *
 * `rank` follows SQL `RANK()` semantics: tied rows share the same number and
 * the next distinct rank skips ahead by the tie's size (1, 2, 2, 4 — not
 * 1, 2, 2, 3). The UI shows the number only on the first of a tied group (by
 * account age) and a dash on the rest — recomputed client-side by comparing
 * consecutive entries, not carried as a field.
 */
export class LeaderboardEntryResponseDto {
  id!: string;
  username!: string;
  displayName!: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl!: string | null;

  xp!: number;
  totalXp!: number;
  rank!: number;
  isViewer!: boolean;
}

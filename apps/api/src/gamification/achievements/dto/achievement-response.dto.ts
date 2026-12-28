import type {
  AchievementFamily,
  AchievementTier,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

/**
 * A real class (not an inline object literal in `progress`'s own
 * `@ApiProperty`) so the Swagger CLI plugin infers `current`/`target` as
 * required from their plain, non-optional types — an inline schema has no
 * class fields for the plugin to read, so it generated both as optional,
 * which then made the whole `AchievementResponseDto` un-assignable wherever a
 * stricter callers such as the profile showcase needed the shared type.
 * Deliberately not exported: nothing outside this file references it, and
 * `AchievementResponseDto` below only needs it as a type for `@ApiProperty` —
 * exporting it would fail both the response-DTO `implements` convention test
 * (no matching shared-package interface exists for a bare progress shape)
 * and knip's unused-export check.
 */
class AchievementProgressResponseDto {
  current!: number;
  target!: number;
}

/** Not exported either, for the same reasons as the progress class above. */
export class AchievementRarityResponseDto {
  percent!: number;
  upperBound!: boolean;
}

/**
 * One catalogue entry projected for the current user (GET /achievements).
 * Every nullable field here is null at once for a still-locked secret — see
 * `AchievementResponseDto` for why the masking lives server-side.
 */
export class AchievementResponseDto {
  @ApiProperty({ type: String, nullable: true })
  key!: string | null;

  @ApiProperty({
    enum: [
      "volume",
      "ritual",
      "exploration",
      "completion",
      "seasonal",
      "social",
      "account",
      "misc",
    ],
  })
  family!: AchievementFamily;

  @ApiProperty({ type: String, nullable: true })
  tierOf!: string | null;

  @ApiProperty({
    enum: ["bronze", "silver", "gold", "platinum"],
    nullable: true,
  })
  tier!: AchievementTier | null;

  @ApiProperty({ type: Number, nullable: true })
  xpAward!: number | null;

  secret!: boolean;

  unlocked!: boolean;

  @ApiProperty({ type: String, nullable: true })
  unlockedAt!: string | null;

  @ApiProperty({ type: AchievementProgressResponseDto, nullable: true })
  progress!: { current: number; target: number } | null;

  /**
   * Whether this exact key is currently in the viewer's own showcase.
   * Always false for a masked secret (it can never be equipped — see
   * `MAX_EQUIPPED_BADGES`'s doc) and for anyone else's achievement list, since
   * `GET /achievements` only ever returns the viewer's own.
   */
  equipped!: boolean;

  /**
   * Share of active members holding it, from the last nightly count — shown
   * for a masked secret too. Null on an instance too small for a share to
   * mean anything.
   */
  @ApiProperty({ type: AchievementRarityResponseDto, nullable: true })
  rarity!: { percent: number; upperBound: boolean } | null;
}

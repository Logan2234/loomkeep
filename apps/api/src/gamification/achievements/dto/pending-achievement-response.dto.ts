/**
 * An unlocked achievement not yet shown to the user by the unlock bubble
 * UI (`UserAchievement.displayedAt IS NULL`). `xpAwarded` is looked up from
 * the matching XpEntry (sourceType "UserAchievement", sourceId = this id)
 * rather than stored on `UserAchievement` itself.
 */
export class PendingAchievementResponseDto {
  id!: string;
  key!: string;
  unlockedAt!: string;
  xpAwarded!: number;
}

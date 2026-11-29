import type { ProfileAccess } from "@loomkeep/shared/enums";
import { AchievementResponseDto } from "../../gamification/achievements/dto/achievement-response.dto";
import { ProfileActivityStatsResponseDto } from "./profile-activity-stats-response.dto";
import { ProfileDomainStatResponseDto } from "./profile-domain-stat-response.dto";
import { RelationshipResponseDto } from "./relationship-response.dto";

/** A user's social profile as seen by a given viewer (post-visibility). */
export class SocialProfileResponseDto {
  id!: string;
  username!: string;
  displayName!: string;
  avatarUrl!: string | null;
  bio!: string | null;
  profileAccess!: ProfileAccess;
  createdAt!: string;
  followerCount!: number;
  followingCount!: number;
  relationship!: RelationshipResponseDto;
  domains!: ProfileDomainStatResponseDto[];
  activityStats!: ProfileActivityStatsResponseDto;

  /**
   * Total XP, for the level/progress display (see `LevelCard` on the web —
   * the level itself derives client-side via `levelProgress()`, never sent
   * precomputed). `null` means: gamification disabled on this instance, OR
   * the viewer lacks the right to see it, OR the target has set
   * `hideProgression` — never `null` for the owner viewing their own profile.
   */
  xp!: number | null;

  /**
   * Up to `MAX_EQUIPPED_BADGES` unlocked, non-secret achievements the
   * target chose to show — an empty array both when nothing is equipped and
   * whenever `xp` above would be null (same visibility rule, reused exactly
   * rather than a parallel check: gamification off, viewer not allowed to see
   * progression, or `hideProgression`). Never render a placeholder for the
   * empty case: the showcase has zero footprint when empty.
   */
  equippedBadges!: AchievementResponseDto[];

  /** Reviews with a visibility the viewer may see (own-scope, like List). */
  reviewsCount!: number;

  /** Comments are public by nature — capped only by profile reachability. */
  commentsCount!: number;

  /** Lists with a visibility the viewer may see (own-scope). */
  listsCount!: number;

  /**
   * A PRIVATE profile the viewer can't see yet: only identity + `relationship`
   * are populated (bio/counts/domains withheld server-side). The client shows a
   * locked preview with a follow-request affordance. GHOST/blocked never reach
   * the client — they 404.
   */
  locked!: boolean;
}

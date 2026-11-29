/**
 * The activity streak shown on a profile (header badge, home widget): dated
 * watches, game sessions and reading sessions. Shown whatever the ACTIVITY
 * facets say — only a locked profile withholds it.
 */
export class ProfileActivityStatsResponseDto {
  /** False only on a locked profile, where the streak is withheld. */
  visible!: boolean;

  /** Consecutive days (ending today or yesterday) with at least one activity. */
  streakDays!: number;

  /**
   * Whether today already has an activity counted toward `streakDays` — i.e.
   * the streak needs nothing more before midnight to survive. Lets the badge
   * show a "you still need to do something today" cue near the end of the
   * day without the frontend re-deriving it.
   */
  streakSecuredToday!: boolean;
}

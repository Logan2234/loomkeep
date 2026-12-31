import { DAY_MS } from "../common/date.util";

/** Stable identifiers for the app's scheduled jobs, shared by their owning service and the admin registry. */
export const JOB_KEYS = {
  NOTIFICATIONS_SCAN: "notifications.scan",
  NOTIFICATIONS_DIGEST: "notifications.digest",
  MEDIA_REFRESH_STALE: "media.refreshStale",
  GAMES_REFRESH_STALE: "games.refreshStale",
  BOOKS_REFRESH_STALE: "books.refreshStale",
  MUSIC_REFRESH_STALE: "music.refreshStale",
  PODCASTS_REFRESH_STALE: "podcasts.refreshStale",
  PODCASTS_NEW_EPISODES: "podcasts.newEpisodes",
  REPORTS_DIGEST: "reports.digest",
  BACKUP: "backup.run",
  INACTIVE_ACCOUNTS_SCAN: "users.inactiveAccountsScan",
  GAMIFICATION_RECONCILE: "gamification.reconcile",
  GAMIFICATION_ACHIEVEMENTS_SWEEP: "gamification.achievementsSweep",
  API_KEYS_MAINTENANCE: "apiKeys.maintenance",
  UPDATE_CHECK: "admin.updateCheck",
  SCHEDULED_DELETIONS: "users.scheduledDeletions",
  PAUSED_REMINDER: "notifications.pausedReminder",
  SECURITY_PURGE: "security.purge",
  INVITATIONS_PURGE: "invitations.purge",
  NOTIFICATIONS_PURGE: "notifications.purge",
  ACTIVITY_PURGE: "activity.purge",
} as const;

export type JobKey = (typeof JOB_KEYS)[keyof typeof JOB_KEYS];

/**
 * Jobs the host's cron runs, outside the API (`docker/`). Each writes its own
 * JobRun row when it ends, so Admin › Jobs shows them next to the API's.
 */
export const HOST_JOB_KEYS = {
  MUSIC_CATALOG_IMPORT: "music.catalogImport",
  BACKUP_OFFSITE: "backup.offsite",
} as const;

export type HostJobKey = (typeof HOST_JOB_KEYS)[keyof typeof HOST_JOB_KEYS];

/**
 * How long after its last success a host job is overdue. The weekly catalog
 * import gets a week of slack: the live MusicBrainz API covers the gap.
 */
export const HOST_JOB_MAX_AGE_MS: Partial<Record<HostJobKey, number>> = {
  [HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT]: 14 * DAY_MS,
};

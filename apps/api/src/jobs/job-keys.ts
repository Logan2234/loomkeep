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

/**
 * env var holding this job's Healthchecks.io ping URL (the base one, without
 * a "/fail" suffix). Unset/empty = pinging is disabled for that job — see
 * JobRunService.ping.
 */
export const JOB_HEALTHCHECK_ENV: Record<JobKey, string> = {
  [JOB_KEYS.NOTIFICATIONS_SCAN]: "HEALTHCHECKS_NOTIFICATIONS_SCAN_URL",
  [JOB_KEYS.NOTIFICATIONS_DIGEST]: "HEALTHCHECKS_NOTIFICATIONS_DIGEST_URL",
  [JOB_KEYS.MEDIA_REFRESH_STALE]: "HEALTHCHECKS_MEDIA_REFRESH_STALE_URL",
  [JOB_KEYS.GAMES_REFRESH_STALE]: "HEALTHCHECKS_GAMES_REFRESH_STALE_URL",
  [JOB_KEYS.BOOKS_REFRESH_STALE]: "HEALTHCHECKS_BOOKS_REFRESH_STALE_URL",
  [JOB_KEYS.MUSIC_REFRESH_STALE]: "HEALTHCHECKS_MUSIC_REFRESH_STALE_URL",
  [JOB_KEYS.PODCASTS_REFRESH_STALE]: "HEALTHCHECKS_PODCASTS_REFRESH_STALE_URL",
  [JOB_KEYS.REPORTS_DIGEST]: "HEALTHCHECKS_REPORTS_DIGEST_URL",
  [JOB_KEYS.BACKUP]: "HEALTHCHECKS_BACKUP_URL",
  [JOB_KEYS.INACTIVE_ACCOUNTS_SCAN]: "HEALTHCHECKS_INACTIVE_ACCOUNTS_SCAN_URL",
  [JOB_KEYS.GAMIFICATION_RECONCILE]: "HEALTHCHECKS_GAMIFICATION_RECONCILE_URL",
  [JOB_KEYS.GAMIFICATION_ACHIEVEMENTS_SWEEP]:
    "HEALTHCHECKS_GAMIFICATION_ACHIEVEMENTS_SWEEP_URL",
  [JOB_KEYS.API_KEYS_MAINTENANCE]: "HEALTHCHECKS_API_KEYS_MAINTENANCE_URL",
  [JOB_KEYS.UPDATE_CHECK]: "HEALTHCHECKS_UPDATE_CHECK_URL",
  [JOB_KEYS.SCHEDULED_DELETIONS]: "HEALTHCHECKS_SCHEDULED_DELETIONS_URL",
  [JOB_KEYS.PAUSED_REMINDER]: "HEALTHCHECKS_PAUSED_REMINDER_URL",
  [JOB_KEYS.SECURITY_PURGE]: "HEALTHCHECKS_SECURITY_PURGE_URL",
  [JOB_KEYS.INVITATIONS_PURGE]: "HEALTHCHECKS_INVITATIONS_PURGE_URL",
  [JOB_KEYS.NOTIFICATIONS_PURGE]: "HEALTHCHECKS_NOTIFICATIONS_PURGE_URL",
  [JOB_KEYS.ACTIVITY_PURGE]: "HEALTHCHECKS_ACTIVITY_PURGE_URL",
};

import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { InactiveAccountService } from "../account/inactive-account.service";
import { ScheduledDeletionService } from "../account/scheduled-deletion.service";
import { ApiKeyLifecycleService } from "../api-keys/api-key-lifecycle.service";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import { InvitationService } from "../auth/invitation.service";
import { BookItemService } from "../books/book-item.service";
import { AppException } from "../common/app.exception";
import { GameItemService } from "../games/game-item.service";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { XpService } from "../gamification/xp.service";
import { JobListResponseResponseDto } from "../jobs/dto/job-list-response.dto";
import { JOB_KEYS, type JobKey } from "../jobs/job-keys";
import { JOB_SKIPPED, JobRunService } from "../jobs/job-run.service";
import { MediaItemService } from "../media/media-item.service";
import { MusicItemService } from "../music/music-item.service";
import { NotificationDigestService } from "../notifications/notification-digest.service";
import { NotificationService } from "../notifications/notification.service";
import { PausedReminderService } from "../notifications/paused-reminder.service";
import { ReleaseScanService } from "../notifications/release-scan.service";
import { PodcastItemService } from "../podcasts/podcast-item.service";
import { ReportService } from "../reports/report.service";
import { SecurityEventService } from "../security/security-event.service";
import { ActivityRetentionService } from "../social/activity-retention.service";
import { BackupService } from "./backup.service";
import { UpdateCheckService } from "./update-check.service";

/** Narrows a raw path segment to a known job key, rather than trusting it as an index. */
function isJobKey(key: string): key is JobKey {
  return (Object.values(JOB_KEYS) as string[]).includes(key);
}

/** Scheduled jobs: run history and manual triggering. */
@AdminOnly()
@Controller("admin")
export class AdminJobsController {
  constructor(
    private readonly jobRuns: JobRunService,
    private readonly notifications: NotificationService,
    private readonly releaseScan: ReleaseScanService,
    private readonly notificationDigests: NotificationDigestService,
    private readonly mediaItems: MediaItemService,
    private readonly gameItems: GameItemService,
    private readonly bookItems: BookItemService,
    private readonly musicItems: MusicItemService,
    private readonly podcastItems: PodcastItemService,
    private readonly reports: ReportService,
    private readonly backup: BackupService,
    private readonly inactiveAccount: InactiveAccountService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly apiKeyLifecycle: ApiKeyLifecycleService,
    private readonly updateCheck: UpdateCheckService,
    private readonly scheduledDeletions: ScheduledDeletionService,
    private readonly pausedReminders: PausedReminderService,
    private readonly securityEvents: SecurityEventService,
    private readonly invitations: InvitationService,
    private readonly activityRetention: ActivityRetentionService,
  ) {}

  /** Every known scheduled job, with its recent run history. */
  @Get("jobs")
  @ApiOkResponse({ type: JobListResponseResponseDto })
  async listJobs(): Promise<JobListResponseResponseDto> {
    return { jobs: await this.jobRuns.listJobs() };
  }

  /**
   * What "Lancer maintenant" runs, one entry per {@link JOB_KEYS} member.
   *
   * Typed as a total Record rather than a switch: the admin page offers a
   * button for every key in the registry, so a key with no runner here is a
   * 404 the user meets at the worst possible moment. Three of them
   * (notification digests, XP reconciliation, achievements sweep) had been in
   * exactly that state. As a Record, adding a key to the registry without a
   * runner no longer compiles.
   */
  private get runners(): Record<JobKey, () => Promise<unknown>> {
    return {
      [JOB_KEYS.NOTIFICATIONS_SCAN]: () => this.releaseScan.scanAll(),
      [JOB_KEYS.NOTIFICATIONS_DIGEST]: () =>
        this.notificationDigests.runDigests(),
      [JOB_KEYS.MEDIA_REFRESH_STALE]: () => this.mediaItems.refreshStale(),
      [JOB_KEYS.GAMES_REFRESH_STALE]: () => this.gameItems.refreshStale(),
      [JOB_KEYS.BOOKS_REFRESH_STALE]: () => this.bookItems.refreshStale(),
      [JOB_KEYS.MUSIC_REFRESH_STALE]: () => this.musicItems.refreshStale(),
      [JOB_KEYS.PODCASTS_REFRESH_STALE]: () => this.podcastItems.refreshStale(),
      [JOB_KEYS.PODCASTS_NEW_EPISODES]: () =>
        this.podcastItems.checkNewEpisodes(),
      [JOB_KEYS.REPORTS_DIGEST]: () => this.reports.sendDailyDigest(),
      [JOB_KEYS.BACKUP]: () => this.backup.runScheduled(),
      [JOB_KEYS.INACTIVE_ACCOUNTS_SCAN]: () => this.inactiveAccount.scan(),
      [JOB_KEYS.GAMIFICATION_RECONCILE]: () => this.xp.runReconcileJob(),
      [JOB_KEYS.GAMIFICATION_ACHIEVEMENTS_SWEEP]: () =>
        this.achievements.runAchievementsSweepJob(),
      [JOB_KEYS.API_KEYS_MAINTENANCE]: () =>
        this.apiKeyLifecycle.runMaintenance(),
      [JOB_KEYS.UPDATE_CHECK]: () => this.updateCheck.runScheduled(),
      [JOB_KEYS.SCHEDULED_DELETIONS]: () => this.scheduledDeletions.scan(),
      [JOB_KEYS.PAUSED_REMINDER]: () => this.pausedReminders.runReminders(),
      [JOB_KEYS.SECURITY_PURGE]: () => this.securityEvents.runPurgeJob(),
      [JOB_KEYS.INVITATIONS_PURGE]: () => this.invitations.runPurgeJob(),
      [JOB_KEYS.NOTIFICATIONS_PURGE]: () => this.notifications.runPurgeJob(),
      [JOB_KEYS.ACTIVITY_PURGE]: () => this.activityRetention.runPurgeJob(),
    };
  }

  /** Triggers a job immediately — every one of them is idempotent, so running it outside its cron tick is safe. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("jobs/:key/run")
  async runJob(@Param("key") key: string): Promise<void> {
    // Checked against the registry's own values before it ever indexes
    // `runners`. A plain truthiness test on the lookup wouldn't do: an
    // arbitrary path segment also reaches Object.prototype, so
    // `jobs/constructor/run` would find a callable and dispatch to it.
    if (!isJobKey(key)) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.AdminUnknownJob);
    }

    // Already running, here or on another API process: nothing was started.
    if ((await this.runners[key]()) === JOB_SKIPPED) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AdminJobAlreadyRunning,
      );
    }
  }
}

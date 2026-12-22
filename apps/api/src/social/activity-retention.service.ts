import { ActivityType } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";

/**
 * How long an "episode watched" event stays in the feeds. It is the one
 * event written per episode, so it is most of the table; the library keeps
 * the watches themselves.
 */
const EPISODE_PROGRESS_RETENTION_MONTHS = 24;

/** After the notifications clean-up (7 a.m.). */
const ACTIVITY_PURGE_CRON = "15 7 * * *";

/**
 * Bounds ActivityEvent, written to on every library change and read by the
 * home feed and profile timelines. Only episode progress expires: the
 * milestones (started, finished, rated…) stay for good.
 */
@Injectable()
export class ActivityRetentionService {
  private readonly logger = new Logger(ActivityRetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobRuns: JobRunService,
  ) {}

  @Cron(ACTIVITY_PURGE_CRON, { name: JOB_KEYS.ACTIVITY_PURGE })
  runPurgeJob(): Promise<number | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.ACTIVITY_PURGE,
      () => this.purge(),
      (count) => `${count} activity event(s) purged`,
    );
  }

  async purge(now = new Date()): Promise<number> {
    const cutoff = new Date(now);
    cutoff.setUTCMonth(
      cutoff.getUTCMonth() - EPISODE_PROGRESS_RETENTION_MONTHS,
    );

    // A book or game session also posts PROGRESS, but at the work level:
    // it stays, like the session it shows.
    const { count } = await this.prisma.activityEvent.deleteMany({
      where: {
        type: ActivityType.PROGRESS,
        domain: "MEDIA",
        level: "EPISODE",
        createdAt: { lt: cutoff },
      },
    });

    if (count > 0) this.logger.log(`Purged ${count} activity events`);
    return count;
  }
}

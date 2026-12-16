import { Injectable, Logger } from "@nestjs/common";
import { SchedulerRegistry } from "@nestjs/schedule";
import type { JobRun } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { JobResponseDto } from "../admin/dto/job-list-response.dto";
import type { JobRunResponseDto } from "../admin/dto/job-run-response.dto";
import { HTTP_TIMEOUT_MS } from "../common/http.util";
import { PrismaService } from "../prisma/prisma.service";
import { JobAlertService } from "./job-alert.service";
import {
  HOST_JOB_KEYS,
  HOST_JOB_MAX_AGE_MS,
  JOB_HEALTHCHECK_ENV,
  JOB_KEYS,
  type HostJobKey,
  type JobKey,
} from "./job-keys";
import { JobLockService } from "./job-lock.service";

/** Runs kept per job — bounds the table on a self-host instance running for years. */
const RUNS_KEPT_PER_JOB = 50;

/**
 * What {@link JobRunService.record} returns instead of the job's result when
 * another API process is already running that job: nothing ran, nothing was
 * recorded. A cron tick just ends; "Lancer maintenant" answers 409.
 */
export const JOB_SKIPPED = Symbol("job-skipped");
export type JobSkipped = typeof JOB_SKIPPED;

@Injectable()
export class JobRunService {
  private readonly logger = new Logger(JobRunService.name);
  private readonly startedAt = new Date();
  private readonly running = new Map<JobKey, Set<Date>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: JobAlertService,
    private readonly scheduler: SchedulerRegistry,
    private readonly lock: JobLockService,
  ) {}

  /**
   * Runs `fn`, records the outcome (success/failure + a summary), prunes old
   * runs for this job, then returns `fn`'s result (or rethrows its error).
   * The admins are alerted when the outcome differs from the previous run's.
   * Returns {@link JOB_SKIPPED} without running `fn` when another process
   * (or another run in this one) holds the job — see JobLockService.
   */
  async record<T>(
    jobKey: JobKey,
    fn: () => Promise<T>,
    summarize: (result: T) => string,
  ): Promise<T | JobSkipped> {
    const run = await this.lock.runExclusive(jobKey, () =>
      this.recordRun(jobKey, fn, summarize),
    );
    if (run.ran) return run.value;

    this.logger.log(`Job ${jobKey} skipped: already running elsewhere`);
    return JOB_SKIPPED;
  }

  private async recordRun<T>(
    jobKey: JobKey,
    fn: () => Promise<T>,
    summarize: (result: T) => string,
  ): Promise<T> {
    const startedAt = new Date();
    const active = this.running.get(jobKey) ?? new Set<Date>();
    active.add(startedAt);
    this.running.set(jobKey, active);
    // Short correlation id, generated once per run: the only way to tie a
    // FAILURE row on the admin "Jobs" page back to that run's actual log
    // lines (JobRun.error has no room for a full log excerpt, only the
    // exception itself).
    const runId = randomUUID().split("-")[0];

    try {
      const result = await fn();
      const previous = await this.lastStatus(jobKey);
      await this.persist(jobKey, startedAt, "SUCCESS", summarize(result));
      await this.ping(jobKey, true);
      if (previous === "FAILURE") await this.alerts.jobRecovered(jobKey);
      return result;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.logger.error(`[${runId}] Job ${jobKey} failed`, error.stack);
      const previous = await this.lastStatus(jobKey);
      await this.persist(
        jobKey,
        startedAt,
        "FAILURE",
        undefined,
        // The run id heads the string (ties back to the log line above), and
        // the stack's own first line (the error message) stays first so the
        // admin page can show a one-line summary without parsing the rest.
        `[${runId}] ${error.stack ?? error.message}`,
      );
      await this.ping(jobKey, false);
      if (previous !== "FAILURE") await this.alerts.jobFailed(jobKey, error);
      throw err;
    } finally {
      active.delete(startedAt);
      if (active.size === 0) this.running.delete(jobKey);
    }
  }

  /**
   * Healthchecks.io dead-man's-switch ping: unlike the JobRun row above
   * (only ever written when the job actually runs), Healthchecks.io itself
   * notices when a job *stops* pinging on schedule — a crashed scheduler or
   * a hung job neither of us would otherwise catch. Best-effort: a
   * monitoring hiccup must never affect the job's own outcome.
   */
  private async ping(jobKey: JobKey, success: boolean): Promise<void> {
    const url = process.env[JOB_HEALTHCHECK_ENV[jobKey]];
    if (!url) return;

    try {
      await fetch(success ? url : `${url}/fail`, {
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
    } catch {
      // Ignored — see doc comment above.
    }
  }

  async listJobs(): Promise<JobResponseDto[]> {
    const keys = Object.values(JOB_KEYS);
    const hostKeys = Object.values(HOST_JOB_KEYS);
    const [runsByKey, hostRunsByKey] = await Promise.all([
      Promise.all(keys.map((key) => this.recentRuns(key))),
      Promise.all(hostKeys.map((key) => this.recentRuns(key))),
    ]);

    return [
      ...keys.map((key, i) => ({
        key,
        host: false,
        runs: runsByKey[i].map(toRunDto),
        ...this.scheduleState(key, runsByKey[i][0]?.startedAt),
      })),
      ...hostKeys.map((key, i) => ({
        key,
        host: true,
        runs: hostRunsByKey[i].map(toRunDto),
        runningSince: null,
        timeZone: null,
        nextRunAt: null,
        overdueSince: hostOverdueSince(key, hostRunsByKey[i]),
      })),
    ];
  }

  private recentRuns(jobKey: string): Promise<JobRun[]> {
    return this.prisma.jobRun.findMany({
      where: { jobKey },
      orderBy: { startedAt: "desc" },
      take: RUNS_KEPT_PER_JOB,
    });
  }

  private scheduleState(key: JobKey, lastStartedAt?: Date) {
    const active = this.running.get(key);
    const runningSince = active?.size
      ? new Date(
          Math.min(...Array.from(active, (date) => date.getTime())),
        ).toISOString()
      : null;
    const cron = this.scheduler.getCronJobs().get(key);
    if (!cron)
      return {
        runningSince,
        timeZone: null,
        nextRunAt: null,
        overdueSince: null,
      };
    const next = cron.nextDate();
    const timeZone = cron.cronTime.timeZone ?? next.zoneName;
    const expected = cron.cronTime.getNextDateFrom(
      lastStartedAt ?? this.startedAt,
      timeZone ?? undefined,
    );
    // Allow the scheduled callback to enter record() before flagging a missed run.
    const overdueSince =
      !runningSince && expected.toMillis() < Date.now() - 60_000
        ? expected.toUTC().toISO()
        : null;
    return {
      runningSince,
      timeZone,
      nextRunAt: next.toUTC().toISO(),
      overdueSince,
    };
  }

  private async lastStatus(jobKey: JobKey): Promise<string | undefined> {
    const last = await this.prisma.jobRun.findFirst({
      where: { jobKey },
      orderBy: { startedAt: "desc" },
      select: { status: true },
    });
    return last?.status;
  }

  private async persist(
    jobKey: JobKey,
    startedAt: Date,
    status: "SUCCESS" | "FAILURE",
    summary?: string,
    error?: string,
  ): Promise<void> {
    await this.prisma.jobRun.create({
      data: {
        jobKey,
        startedAt,
        finishedAt: new Date(),
        status,
        summary,
        error,
      },
    });
    await this.prune(jobKey);
  }

  /** Deletes every run for this job beyond the {@link RUNS_KEPT_PER_JOB} most recent. */
  private async prune(jobKey: JobKey): Promise<void> {
    const stale = await this.prisma.jobRun.findMany({
      where: { jobKey },
      orderBy: { startedAt: "desc" },
      skip: RUNS_KEPT_PER_JOB,
      select: { id: true },
    });

    if (stale.length > 0) {
      await this.prisma.jobRun.deleteMany({
        where: { id: { in: stale.map((r) => r.id) } },
      });
    }
  }
}

/**
 * The API can't see the host's crontab: a host job is overdue only once it
 * has succeeded and then gone quiet for longer than its allowance. One never
 * run is simply not set up, which is fine for an optional job.
 */
function hostOverdueSince(key: HostJobKey, runs: JobRun[]): string | null {
  const maxAgeMs = HOST_JOB_MAX_AGE_MS[key];
  const lastSuccess = runs.find((run) => run.status === "SUCCESS");
  if (!maxAgeMs || !lastSuccess) return null;
  const due = lastSuccess.startedAt.getTime() + maxAgeMs;
  return due < Date.now() ? new Date(due).toISOString() : null;
}

function toRunDto(r: JobRun): JobRunResponseDto {
  return {
    id: r.id,
    jobKey: r.jobKey,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt.toISOString(),
    status: r.status as JobRunResponseDto["status"],
    summary: r.summary,
    error: r.error,
  };
}

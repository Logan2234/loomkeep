import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  IMPORT_SOURCE_NAMES,
  RealtimeEvent,
  type ImportJobStatus,
  type ImportProgressEvent,
  type ImportSource,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import { Domain, NotificationType, XpReason } from "@loomkeep/shared/enums";
import { toJsonInput } from "../common/json.util";

import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { AppException } from "../common/app.exception";
import { startOfUtcDay } from "../common/date.util";
import { toPagedResult, type ParsedPage } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";

import type {
  AdminImportRunResponseDto,
  ImportDetailsResponseDto,
} from "../admin/dto/admin-import-run-response.dto";
import { XpService } from "../gamification/xp.service";
import { notificationCopy } from "../notifications/notification-copy";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AnalyzeImportDto } from "./dto/analyze-import.dto";
import type { CommitImportDto } from "./dto/commit-import.dto";
import type { ImportAvailabilityResponseDto } from "./dto/import-availability-response.dto";
import type { ImportHistoryRunResponseDto } from "./dto/import-history-run-response.dto";
import type { ImportJobResponseDto } from "./dto/import-job-response.dto";
import type { ImportLastRunResponseDto } from "./dto/import-last-run-response.dto";
import type { ImportPlanResponseDto } from "./dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "./dto/import-report-response.dto";
import type { ImportReportTileResponseDto } from "./dto/import-report-tile-response.dto";
import { ImportAlertService } from "./import-alert.service";
import {
  IMPORT_SOURCES,
  type CommitDecisions,
  type ImportReq,
  type ProgressReporter,
} from "./import-source";

const JOB_RETENTION_MS = 60 * 60 * 1000;
/**
 * How long a finished analysis stays committable. Its parse model can weigh
 * hundreds of MB, and an analysis left without a commit (the tab closed)
 * would otherwise hold it for the whole retention window.
 */
const ANALYSIS_PAYLOAD_RETENTION_MS = 15 * 60 * 1000;
const MAX_RETAINED_JOBS_PER_USER = 20;
/** Caps how often a live progress push goes out during a hot tick loop (a large CSV can tick thousands of times). */
const PROGRESS_EMIT_THROTTLE_MS = 250;
/**
 * How long a stopping server waits for running commits. Kept under the api
 * service's `stop_grace_period` (docker-compose.yml, 2 minutes), so Prisma
 * still disconnects cleanly before Docker kills the process.
 */
export const SHUTDOWN_DRAIN_MS = 110 * 1000;
/**
 * Analyses one account may start per UTC day, premium or not. One analysis
 * resolves up to every title of an export on TMDB, whose rate limit the whole
 * instance shares.
 */
export const MAX_ANALYSES_PER_DAY = 10;

interface JobRecord {
  id: string;
  userId: string;
  sourceId: ImportSource;
  kind: "analyze" | "commit";
  status: ImportJobStatus;
  progress: { done: number; total: number };
  plan: ImportPlanResponseDto | null;
  report: ImportReportResponseDto | null;
  error: string | null;
  errorCode: ErrorCode | null;
  startedAt: number;
  finishedAt: number | null;
  /** The source's parse model, kept between an analysis and its later commit. */
  parsed: unknown;
  overwrite?: boolean;
  recorded?: boolean;
  details?: ImportDetailsResponseDto;
}

/**
 * What a commit's record says until it finishes: written as a failure before
 * the first write, so a restart mid-way (every merge redeploys) leaves a
 * trace instead of nothing. The final record replaces it.
 */
export const INTERRUPTED_IMPORT_ERROR =
  "Interrupted before it finished: the server restarted";

/**
 * The one async job engine behind every import. It owns the in-memory job
 * store, the analyze → poll → commit → poll lifecycle, progress and ownership
 * guards; each {@link ImportReq} plugs in its own parse/resolve/write. Jobs
 * live in memory (single-instance self-host) and are pruned an hour after they
 * finish.
 */
@Injectable()
export class ImportJobService implements OnModuleDestroy {
  private readonly logger = new Logger(ImportJobService.name);
  private readonly jobs = new Map<string, JobRecord>();
  private readonly sources: Map<ImportSource, ImportReq>;
  /** Each running commit, settled once its final record is written. */
  private readonly commitsInFlight = new Set<Promise<void>>();
  private stopping = false;
  /** Set when the drain gave up: a commit ending later must not touch its record. */
  private abandoned = false;

  constructor(
    @Inject(IMPORT_SOURCES) sources: ImportReq[],
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly events: EventsGateway,
    private readonly notifications: NotificationService,
    private readonly importAlerts: ImportAlertService,
  ) {
    this.sources = new Map(sources.map((s) => [s.id, s]));
  }

  /**
   * Which sources depending on their own optional server config
   * ({@link ImportReq.requiredEnvKeys}) are actually usable right now — a
   * source with none of its own is simply absent from the map (always
   * available). Cheap enough to compute on every call; nothing here changes
   * without a server restart.
   */
  getAvailability(): ImportAvailabilityResponseDto {
    const availability: ImportAvailabilityResponseDto = {};

    for (const source of this.sources.values()) {
      if (!source.requiredEnvKeys) continue;
      availability[source.id] = source.requiredEnvKeys.every((key) =>
        Boolean(this.config.get<string>(key)),
      );
    }

    return availability;
  }

  /**
   * The user's last import attempt, success or failure. Shown at the top of
   * the import screen so coming back answers "did it work?" without opening
   * anything. `null` until they have run one.
   */
  async getLastRun(userId: string): Promise<ImportLastRunResponseDto> {
    const run = await this.prisma.importRun.findFirst({
      where: { userId, id: { notIn: this.unrecordedCommitIds() } },
      orderBy: { finishedAt: "desc" },
      select: {
        sourceId: true,
        domain: true,
        status: true,
        itemCount: true,
        reportTiles: true,
        summary: true,
        finishedAt: true,
      },
    });

    if (!run) return { run: null };

    return {
      run: {
        sourceId: run.sourceId as ImportSource,
        domain: run.domain as Domain | null,
        status: run.status,
        itemCount: run.itemCount,
        tiles: run.reportTiles as ImportReportTileResponseDto[] | null,
        summary: run.summary,
        finishedAt: run.finishedAt.toISOString(),
      },
    };
  }

  async getHistory(
    userId: string,
    page: ParsedPage,
  ): Promise<PagedResult<ImportHistoryRunResponseDto>> {
    const { skip, take, limit } = page;
    const rows = await this.prisma.importRun.findMany({
      where: { userId, id: { notIn: this.unrecordedCommitIds() } },
      orderBy: { finishedAt: "desc" },
      skip,
      take: take + 1,
      select: {
        id: true,
        sourceId: true,
        domain: true,
        status: true,
        itemCount: true,
        overwrite: true,
        reportTiles: true,
        summary: true,
        startedAt: true,
        finishedAt: true,
      },
    });
    const { items: pageRows, hasMore } = toPagedResult(rows, limit);

    return {
      hasMore,
      items: pageRows.map((run) => ({
        id: run.id,
        sourceId: run.sourceId as ImportSource,
        domain: run.domain as Domain | null,
        status: run.status,
        itemCount: run.itemCount,
        overwrite: run.overwrite,
        tiles: run.reportTiles as ImportReportTileResponseDto[] | null,
        summary: run.summary,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt.toISOString(),
      })),
    };
  }

  /**
   * Parse the export and, in the background, resolve it into a review
   * {@link ImportPlanResponseDto} — writing nothing. Returns a pending job to poll.
   */
  async startAnalyze(
    userId: string,
    sourceId: ImportSource,
    dto: AnalyzeImportDto,
  ): Promise<ImportJobResponseDto> {
    this.assertNotStopping();
    this.pruneOldJobs();
    this.assertNoRunningJob(userId);
    this.pruneExcessJobs(userId);
    const source = this.sourceOrThrow(sourceId);

    // Registered before the parse: the running-job check above is only worth
    // anything if the slot is claimed in the same synchronous turn, or two
    // concurrent POSTs both pass it and the user gets two imports.
    const job = this.newJob(userId, sourceId, "analyze", null);
    this.jobs.set(job.id, job);

    let parsed: unknown;

    try {
      parsed = source.parseInput(dto.input);
    } catch (error) {
      // Nothing ran, so the reservation must go — leaving it behind would lock
      // the user out of importing until the retention window expires.
      this.jobs.delete(job.id);

      if (error instanceof AppException) throw error;

      // A malformed export is a client error, not a failed job.
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportMalformedExport,
        undefined,
        error instanceof Error ? error.message : "Could not read the export",
      );
    }

    try {
      await this.countAnalysis(userId);
    } catch (error) {
      this.jobs.delete(job.id);
      throw error;
    }

    // Only the newest analysis can still be committed, so no older one needs
    // to keep its parse model alive. Released once the new file is read, not
    // before: a wrong file mustn't cost the analysis the user already
    // reviewed.
    this.releasePayloads(userId);
    job.parsed = parsed;

    const progress = this.progressFor(job);
    void this.run(job, async () => {
      job.plan = await source.buildPlan(userId, parsed, progress);
    });

    return toDto(job);
  }

  commit(
    userId: string,
    sourceId: ImportSource,
    jobId: string,
    dto: CommitImportDto,
  ): ImportJobResponseDto {
    this.assertNotStopping();
    this.pruneOldJobs();
    this.assertNoRunningJob(userId);
    this.pruneExcessJobs(userId);
    const source = this.sourceOrThrow(sourceId);

    const analyzed = this.jobs.get(jobId);
    if (!analyzed)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ImportJobNotFound);

    if (analyzed.userId !== userId) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.ImportJobForbidden,
      );
    }

    if (analyzed.sourceId !== sourceId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportJobSourceMismatch,
      );
    }

    if (
      analyzed.parsed === null ||
      analyzed.parsed === undefined ||
      !analyzed.plan
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportJobNoAnalysis,
      );
    }

    const decisions: CommitDecisions = {
      include: new Set(dto.include),
      statuses: new Map(Object.entries(dto.statuses ?? {})),
      overrides: new Map(Object.entries(dto.overrides ?? {})),
      overwrite: (dto.overwrite ?? false) && source.supportsOverwrite,
    };

    // Replacing the library with nothing would only empty it.
    if (decisions.overwrite && decisions.include.size === 0) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
      );
    }

    const { parsed, plan } = analyzed;
    const job = this.newJob(userId, sourceId, "commit", null);
    job.progress.total = decisions.include.size;
    job.overwrite = decisions.overwrite;
    job.details = {
      items: plan.groups.flatMap((group) =>
        group.items.map((item) => ({
          title: item.title,
          state: decisions.include.has(item.key)
            ? ("selected" as const)
            : !item.match && !decisions.overrides.has(item.key)
              ? ("unresolved" as const)
              : ("ignored" as const),
        })),
      ),
      report: null,
    };
    this.jobs.set(job.id, job);

    const progress = this.progressFor(job);
    const settled = this.run(job, async () => {
      await this.recordStart(userId, job, decisions.overwrite);
      job.report = await source.commit(
        userId,
        parsed,
        plan,
        decisions,
        progress,
      );
    }).then(() => {
      // The server stopped without it: its record already says
      // "interrupted", which is what happened.
      if (this.abandoned) return;

      // Only on success: a failed commit is still retryable from the same
      // analysis, so its payload has to survive.
      if (job.status === "completed") this.releasePayload(analyzed);

      return this.recordRun(userId, job, decisions.overwrite)
        .catch((err) => {
          // Audit logging must never take the request path down with it.
          this.logger.error(`Failed to record import run ${job.id}`, err);
        })
        .finally(() => {
          job.recorded = true;
        });
    });
    this.commitsInFlight.add(settled);
    const forget = () => this.commitsInFlight.delete(settled);
    settled.then(forget, forget);

    return toDto(job);
  }

  /**
   * Every merge redeploys: a commit cut mid-way leaves a half-written
   * library. Runs before Prisma disconnects (global modules are destroyed
   * last), and the HTTP server still answers meanwhile, hence the refusal of
   * new imports. Analyses are not waited for: they write nothing.
   */
  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.commitsInFlight.size === 0) return;

    this.logger.log(
      `Waiting for ${this.commitsInFlight.size} import(s) before shutting down`,
    );
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), SHUTDOWN_DRAIN_MS);
    });
    const drained = Promise.allSettled(this.commitsInFlight).then(() => false);
    this.abandoned = await Promise.race([drained, timedOut]);
    clearTimeout(timer);

    if (this.abandoned) {
      this.logger.warn("Shutting down with imports still running");
    }
  }

  /**
   * Commits still running: their record so far only says "interrupted"
   * (see INTERRUPTED_IMPORT_ERROR), which the history must not show yet.
   */
  private unrecordedCommitIds(): string[] {
    return [...this.jobs.values()]
      .filter((job) => job.kind === "commit" && !job.recorded)
      .map((job) => job.id);
  }

  listRunningImports(): AdminImportRunResponseDto[] {
    return [...this.jobs.values()]
      .filter((job) =>
        job.kind === "analyze" ? job.status === "running" : !job.recorded,
      )
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((job) => ({
        id: job.id,
        userId: job.userId,
        identifier: null,
        sourceId: job.sourceId,
        status: "RUNNING",
        phase: job.kind,
        itemCount: 0,
        overwrite: job.overwrite ?? false,
        tiles: null,
        summary: null,
        error: null,
        startedAt: new Date(job.startedAt).toISOString(),
        finishedAt: null,
        progress: { ...job.progress },
      }));
  }

  runningImportDetails(id: string): ImportDetailsResponseDto | null {
    const job = this.jobs.get(id);
    return job?.kind === "commit" && !job.recorded
      ? (job.details ?? null)
      : null;
  }

  /**
   * `getJob`, and once the job is gone from memory (a restart), what its
   * record says: an interrupted commit answers as failed, not as unknown.
   */
  async pollJob(userId: string, jobId: string): Promise<ImportJobResponseDto> {
    if (this.jobs.has(jobId)) return this.getJob(userId, jobId);

    const run = await this.prisma.importRun.findFirst({
      where: { id: jobId, userId },
      select: { status: true, error: true, itemCount: true, details: true },
    });
    if (!run)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ImportJobNotFound);

    const succeeded = run.status === "SUCCESS";
    return {
      id: jobId,
      status: succeeded ? "completed" : "failed",
      progress: { done: run.itemCount, total: run.itemCount },
      plan: null,
      // The wizard shows the report of a finished commit: kept in the record.
      report: succeeded
        ? ((run.details as { report?: ImportReportResponseDto | null } | null)
            ?.report ?? null)
        : null,
      errorCode: succeeded
        ? null
        : run.error === INTERRUPTED_IMPORT_ERROR
          ? ErrorCode.ImportInterrupted
          : ErrorCode.InternalError,
    };
  }

  getJob(userId: string, jobId: string): ImportJobResponseDto {
    const job = this.jobs.get(jobId);
    if (!job)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ImportJobNotFound);

    if (job.userId !== userId) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.ImportJobForbidden,
      );
    }

    return toDto(job);
  }

  private sourceOrThrow(sourceId: ImportSource): ImportReq {
    const source = this.sources.get(sourceId);
    if (!source)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ImportUnknownSource,
        { sourceId },
        `Unknown import source: ${sourceId}`,
      );
    return source;
  }

  private newJob(
    userId: string,
    sourceId: ImportSource,
    kind: "analyze" | "commit",
    parsed: unknown,
  ): JobRecord {
    return {
      id: randomUUID(),
      userId,
      sourceId,
      kind,
      status: "running",
      progress: { done: 0, total: 0 },
      plan: null,
      report: null,
      error: null,
      errorCode: null,
      startedAt: Date.now(),
      finishedAt: null,
      parsed,
    };
  }

  /** The interrupted-until-proven-otherwise record, see INTERRUPTED_IMPORT_ERROR. */
  private async recordStart(
    userId: string,
    job: JobRecord,
    overwrite: boolean,
  ): Promise<void> {
    try {
      await this.prisma.importRun.create({
        data: {
          id: job.id,
          userId,
          sourceId: job.sourceId,
          domain: this.sourceOrThrow(job.sourceId).searchDomain,
          status: "FAILURE",
          itemCount: job.progress.total,
          overwrite,
          error: INTERRUPTED_IMPORT_ERROR,
          details: job.details ? toJsonInput(job.details) : undefined,
          startedAt: new Date(job.startedAt),
          finishedAt: new Date(job.startedAt),
        },
      });
    } catch (err) {
      // The import itself matters more than its breadcrumb: the final
      // record is still written (as a create) once it ends.
      this.logger.error(`Failed to record the start of import ${job.id}`, err);
    }
  }

  private async recordRun(
    userId: string,
    job: JobRecord,
    overwrite: boolean,
  ): Promise<void> {
    const domain = this.sourceOrThrow(job.sourceId).searchDomain;
    const outcome = {
      userId,
      sourceId: job.sourceId,
      domain,
      status:
        job.status === "failed" ? ("FAILURE" as const) : ("SUCCESS" as const),
      itemCount: job.progress.total,
      overwrite,
      reportTiles: job.report ? toJsonInput(job.report.tiles) : undefined,
      error: job.error,
      details: job.details
        ? toJsonInput({
            ...job.details,
            report: job.report,
          })
        : undefined,
      startedAt: new Date(job.startedAt),
      finishedAt: new Date(job.finishedAt ?? Date.now()),
    };

    await this.prisma.importRun.upsert({
      where: { id: job.id },
      create: { id: job.id, ...outcome },
      update: outcome,
    });

    job.recorded = true;

    // One-off milestone per domain, deduped by the XpEntry unique
    // constraint (see XP_RULES.IMPORT_COMPLETED) — a re-import or overwrite
    // on the same domain simply no-ops here. Credited even when the run
    // imported zero rows (an empty library, or everything already present):
    // this is a forfeit for connecting the source, not a per-item reward.
    // `commit()` is the single call site for every ImportReq implementation
    // (media/Steam/book-csv), so this is the one place that needs the hook.
    if (job.status === "completed") {
      await this.xp.award(userId, XpReason.IMPORT_COMPLETED, domain);
      // The whole catalogue: imported rows publish no entry or watch event.
      await this.achievements.evaluate(userId);
      // "import" (and often add_title/mark_complete/rate alongside it) is
      // one of the onboarding checklist's steps (see OnboardingService) —
      // this also covers ratings the import itself set via ReviewService,
      // since a full checklist recompute follows any onboarding-updated
      // event rather than one keyed to a specific step.
      this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);
    }
  }

  private progressFor(job: JobRecord): ProgressReporter {
    let lastEmit = 0;

    const emitThrottled = () => {
      const now = Date.now();
      if (now - lastEmit < PROGRESS_EMIT_THROTTLE_MS) return;
      lastEmit = now;
      this.emitProgress(job);
    };

    return {
      setTotal: (total) => {
        job.progress.total = total;
        emitThrottled();
      },
      tick: () => {
        job.progress.done++;
        emitThrottled();
      },
    };
  }

  private emitProgress(job: JobRecord): void {
    this.events.emitToUser(job.userId, RealtimeEvent.IMPORT_PROGRESS, {
      jobId: job.id,
      done: job.progress.done,
      total: job.progress.total,
      status: job.status,
    } satisfies ImportProgressEvent);
  }

  private async run(job: JobRecord, work: () => Promise<void>): Promise<void> {
    try {
      await work();
      job.status = "completed";
    } catch (error) {
      job.status = "failed";
      job.error = error instanceof Error ? error.message : String(error);
      // Media imports wrap failures with the title while preserving the cause.
      const appError =
        error instanceof AppException
          ? error
          : error instanceof Error
            ? error.cause
            : null;
      job.errorCode =
        appError instanceof AppException
          ? appError.code
          : ErrorCode.InternalError;
    } finally {
      job.finishedAt = Date.now();

      if (job.kind === "analyze") {
        setTimeout(
          () => this.releasePayload(job),
          ANALYSIS_PAYLOAD_RETENTION_MS,
        ).unref();
      }

      // Unthrottled: the final status change is rare (once per job) and the
      // client needs it precisely, unlike the tick stream above.
      this.emitProgress(job);
    }

    if (job.kind !== "commit") return;
    await this.notifyIfAway(job);

    if (job.status === "failed") {
      await this.importAlerts.importFailed(job.sourceId, job.error ?? "");
    }
  }

  /**
   * A long import keeps running after its owner closes the app: they get a
   * bell entry (and a push, if they want one) to come back to. Someone still
   * in the app sees the wizard finish and needs neither.
   */
  private async notifyIfAway(job: JobRecord): Promise<void> {
    try {
      if (await this.events.isOnline(job.userId)) return;

      const user = await this.prisma.user.findUnique({
        where: { id: job.userId },
        select: { locale: true },
      });
      const copy = notificationCopy(user?.locale).importFinished;
      const source = IMPORT_SOURCE_NAMES[job.sourceId];
      const failed = job.status === "failed";

      await this.notifications.create({
        userId: job.userId,
        type: NotificationType.IMPORT_FINISHED,
        title: failed ? copy.failedTitle(source) : copy.title(source),
        body: failed ? copy.failedBody : copy.body,
        url: "/app/settings/import",
        dedupeKey: `import:${job.id}`,
        data: { source: job.sourceId, failed },
      });
    } catch (err) {
      this.logger.error(`Import notification failed for job ${job.id}`, err);
    }
  }

  /**
   * Drops a finished job's parse model and plan while keeping the record
   * itself, so the client can still read the outcome.
   *
   * These two are the only large fields: `parsed` is the source's whole
   * export model, which for a media import is bounded only by Fastify's 25 MB
   * body limit. The job record around it is a few hundred bytes, and the
   * report the user comes back for lives there — so the retention window
   * doesn't need shortening, the payload just shouldn't outlive its use
   * (nor ANALYSIS_PAYLOAD_RETENTION_MS for an analysis never committed).
   */
  private releasePayload(job: JobRecord): void {
    job.parsed = null;
    job.plan = null;
  }

  private releasePayloads(userId: string): void {
    for (const job of this.jobs.values()) {
      if (job.userId === userId && job.status !== "running") {
        this.releasePayload(job);
      }
    }
  }

  private pruneOldJobs(): void {
    const cutoff = Date.now() - JOB_RETENTION_MS;

    for (const [id, job] of this.jobs) {
      if (job.finishedAt !== null && job.finishedAt < cutoff) {
        this.jobs.delete(id);
      }
    }
  }

  /** Counted once the file reads: a wrong file costs no TMDB call. */
  private async countAnalysis(userId: string): Promise<void> {
    const day = startOfUtcDay(new Date());
    const { count } = await this.prisma.importAnalysisCounter.upsert({
      where: { userId_day: { userId, day } },
      update: { count: { increment: 1 } },
      create: { userId, day, count: 1 },
      select: { count: true },
    });

    if (count > MAX_ANALYSES_PER_DAY) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.ImportDailyLimitReached,
        { limit: MAX_ANALYSES_PER_DAY },
      );
    }
  }

  private assertNotStopping(): void {
    if (this.stopping) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.ImportServerRestarting,
      );
    }
  }

  private assertNoRunningJob(userId: string): void {
    if (
      [...this.jobs.values()].some(
        (job) => job.userId === userId && job.status === "running",
      )
    ) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.ImportJobAlreadyRunning,
      );
    }
  }

  private pruneExcessJobs(userId: string): void {
    const completed = [...this.jobs.values()]
      .filter((job) => job.userId === userId && job.finishedAt !== null)
      .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));

    while (completed.length >= MAX_RETAINED_JOBS_PER_USER) {
      const oldest = completed.shift();
      if (oldest) this.jobs.delete(oldest.id);
    }
  }
}

function toDto(job: JobRecord): ImportJobResponseDto {
  return {
    id: job.id,
    status: job.status,
    progress: job.progress,
    plan: job.plan,
    report: job.report,
    errorCode: job.errorCode,
  };
}

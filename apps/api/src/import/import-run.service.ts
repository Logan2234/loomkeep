import {
  RealtimeEvent,
  type ImportJobStatus,
  type ImportSource,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import { Domain, XpReason } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import type { ImportDetailsResponseDto } from "../admin/dto/admin-import-run-response.dto";
import { toJsonInput } from "../common/json.util";
import { toPagedResult, type ParsedPage } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { XpService } from "../gamification/xp.service";
import { PrismaService } from "../prisma/prisma.service";
import type { ImportHistoryRunResponseDto } from "./dto/import-history-run-response.dto";
import type { ImportLastRunResponseDto } from "./dto/import-last-run-response.dto";
import type { ImportReportResponseDto } from "./dto/import-report-response.dto";
import type { ImportReportTileResponseDto } from "./dto/import-report-tile-response.dto";

/**
 * What a commit's record says until it finishes: written as a failure before
 * the first write, so a restart mid-way (every merge redeploys) leaves a
 * trace instead of nothing. The final record replaces it.
 */
export const INTERRUPTED_IMPORT_ERROR =
  "Interrupted before it finished: the server restarted";

/** What a run's record reads of its job. */
export interface RecordedJob {
  id: string;
  userId: string;
  sourceId: ImportSource;
  status: ImportJobStatus;
  progress: { total: number };
  report: ImportReportResponseDto | null;
  details?: ImportDetailsResponseDto;
  error: string | null;
  startedAt: number;
  finishedAt: number | null;
}

/** The import history: one row per commit, written before and after it runs. */
@Injectable()
export class ImportRunService {
  private readonly logger = new Logger(ImportRunService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly events: EventsGateway,
  ) {}

  /**
   * The user's last import attempt, success or failure. Shown at the top of
   * the import screen so coming back answers "did it work?" without opening
   * anything. `null` until they have run one.
   */
  async lastRun(
    userId: string,
    stillRunning: string[],
  ): Promise<ImportLastRunResponseDto> {
    const run = await this.prisma.importRun.findFirst({
      where: { userId, id: { notIn: stillRunning } },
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

  async history(
    userId: string,
    page: ParsedPage,
    stillRunning: string[],
  ): Promise<PagedResult<ImportHistoryRunResponseDto>> {
    const { skip, take, limit } = page;
    const rows = await this.prisma.importRun.findMany({
      where: { userId, id: { notIn: stillRunning } },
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

  /** The interrupted-until-proven-otherwise record, see INTERRUPTED_IMPORT_ERROR. */
  async recordStart(
    job: RecordedJob,
    domain: Domain,
    overwrite: boolean,
  ): Promise<void> {
    try {
      await this.prisma.importRun.create({
        data: {
          id: job.id,
          userId: job.userId,
          sourceId: job.sourceId,
          domain,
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

  async recordEnd(
    job: RecordedJob,
    domain: Domain,
    overwrite: boolean,
  ): Promise<void> {
    const outcome = {
      userId: job.userId,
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
  }

  /** Pays what a successful import earns, once its record is written. */
  async reward(job: RecordedJob, domain: Domain): Promise<void> {
    if (job.status !== "completed") return;

    // One-off milestone per domain, deduped by the XpEntry unique
    // constraint (see XP_RULES.IMPORT_COMPLETED) — a re-import or overwrite
    // on the same domain simply no-ops here. Credited even when the run
    // imported zero rows (an empty library, or everything already present):
    // this is a forfeit for connecting the source, not a per-item reward.
    // `commit()` is the single call site for every ImportReq implementation
    // (media/Steam/book-csv), so this is the one place that needs the hook.
    await this.xp.award(job.userId, XpReason.IMPORT_COMPLETED, domain);
    // The whole catalogue: imported rows publish no entry or watch event.
    await this.achievements.evaluate(job.userId);
    // "import" (and often add_title/mark_complete/rate alongside it) is
    // one of the onboarding checklist's steps (see OnboardingService) —
    // this also covers ratings the import itself set via RatingService,
    // since a full checklist recompute follows any onboarding-updated
    // event rather than one keyed to a specific step.
    this.events.emitToUser(job.userId, RealtimeEvent.ONBOARDING_UPDATED);
  }
}

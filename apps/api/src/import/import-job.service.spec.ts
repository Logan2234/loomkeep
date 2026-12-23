import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ImportSource } from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import { HttpStatus } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import { parsePageQuery } from "../common/pagination.util";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import { stubAchievements, stubEvents, stubXp } from "../test-utils/stubs";
import type { ImportAlertService } from "./import-alert.service";
import {
  ImportJobService,
  MAX_ANALYSES_PER_DAY,
  SHUTDOWN_DRAIN_MS,
} from "./import-job.service";
import {
  ImportRunService,
  INTERRUPTED_IMPORT_ERROR,
} from "./import-run.service";
import type { ImportReq } from "./import-source";

function stubNotifications(): NotificationService {
  return { create: vi.fn() } as unknown as NotificationService;
}

function stubImportAlerts(): ImportAlertService {
  return {
    importFailed: vi.fn().mockResolvedValue(undefined),
  } as unknown as ImportAlertService;
}

/** Every analysis counts against the day (MAX_ANALYSES_PER_DAY): the first one, here. */
const analysisCounter = () => ({
  importAnalysisCounter: {
    upsert: vi.fn().mockResolvedValue({ count: 1 }),
  },
});

function fakeSource(id: ImportSource, requiredEnvKeys?: string[]): ImportReq {
  return {
    id,
    searchDomain: Domain.MEDIA,
    supportsOverwrite: false,
    requiredEnvKeys,
    parseInput: () => ({}),
    buildPlan: async () => ({
      groups: [],
      counts: { total: 0, matched: 0, unresolved: 0, apiErrors: 0 },
      searchDomain: Domain.MEDIA,
    }),
    commit: async () => ({ overwrite: false, tiles: [] }),
  };
}

describe("ImportJobService translatable failures", () => {
  it("exposes an analysis only while it is running", async () => {
    let finish!: () => void;
    const source = fakeSource("steam");
    source.buildPlan = () =>
      new Promise((resolve) => {
        finish = () =>
          resolve({
            groups: [],
            counts: { total: 0, matched: 0, unresolved: 0, apiErrors: 0 },
            searchDomain: Domain.MEDIA,
          });
      });
    const service = new ImportJobService(
      [source],
      analysisCounter() as unknown as PrismaService,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        analysisCounter() as unknown as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );

    const analysis = await service.startAnalyze("u1", "steam", { input: "" });
    expect(service.listRunningImports()).toEqual([
      expect.objectContaining({
        id: analysis.id,
        status: "RUNNING",
        phase: "analyze",
      }),
    ]);
    finish();
    await vi.waitFor(() =>
      expect(service.listRunningImports()).toHaveLength(0),
    );
  });

  it.each([
    [
      new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportSteamLibraryPrivate,
      ),
      ErrorCode.ImportSteamLibraryPrivate,
    ],
    [
      new Error("Title: provider failure", {
        cause: new AppException(
          HttpStatus.BAD_GATEWAY,
          ErrorCode.ImportSourceUnavailable,
        ),
      }),
      ErrorCode.ImportSourceUnavailable,
    ],
    [new Error("Internal diagnostic"), ErrorCode.InternalError],
  ])(
    "preserves a stable code for background failures",
    async (failure, code) => {
      const source = fakeSource("steam");
      source.buildPlan = vi.fn().mockRejectedValue(failure);
      const service = new ImportJobService(
        [source],
        analysisCounter() as unknown as PrismaService,
        {} as ConfigService,
        stubEvents(),
        stubNotifications(),
        stubImportAlerts(),
        new ImportRunService(
          analysisCounter() as unknown as PrismaService,
          stubXp(),
          stubAchievements(),
          stubEvents(),
        ),
      );
      const started = await service.startAnalyze("u1", "steam", { input: "" });
      await vi.waitFor(() => {
        expect(service.getJob("u1", started.id)).toMatchObject({
          status: "failed",
          errorCode: code,
        });
      });
    },
  );
});

describe("ImportJobService.getAvailability", () => {
  it("omits sources with no required env keys, and reports configured/unconfigured ones", () => {
    const config = {
      get: vi.fn((key: string) => (key === "SET_KEY" ? "value" : undefined)),
    };
    const service = new ImportJobService(
      [
        fakeSource("tvtime"), // no config of its own
        fakeSource("trakt", ["SET_KEY"]),
        fakeSource("simkl", ["SET_KEY", "MISSING_KEY"]),
      ],
      {} as PrismaService,
      config as unknown as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        {} as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );

    const availability = service.getAvailability();

    expect(availability).toEqual({
      trakt: true,
      simkl: false,
    });
    expect(availability.tvtime).toBeUndefined();
  });
});

describe("ImportJobService.startAnalyze — imports are free", () => {
  it("lets any account re-import into a domain it has already imported into", async () => {
    const prisma = {
      ...analysisCounter(),
      importRun: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ status: "SUCCESS", itemCount: 5 }),
      },
    } as unknown as PrismaService;
    const service = new ImportJobService(
      [fakeSource("tvtime")],
      prisma,
      {} as unknown as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(prisma, stubXp(), stubAchievements(), stubEvents()),
    );

    await expect(
      service.startAnalyze("u1", "tvtime", { input: "" }),
    ).resolves.toMatchObject({ status: "running" });
  });

  it("rejects a second concurrent import for the same user", async () => {
    const source = fakeSource("tvtime");
    source.buildPlan = vi.fn(() => new Promise<never>(() => undefined));
    const service = new ImportJobService(
      [source],
      {
        ...analysisCounter(),
        importRun: { findFirst: vi.fn().mockResolvedValue(null) },
      } as unknown as PrismaService,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        {
          ...analysisCounter(),
          importRun: { findFirst: vi.fn().mockResolvedValue(null) },
        } as unknown as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );

    await service.startAnalyze("u1", "tvtime", { input: "" });

    await expect(
      service.startAnalyze("u1", "tvtime", { input: "" }),
    ).rejects.toBeInstanceOf(AppException);
  });
});

describe("ImportJobService.commit — IMPORT_COMPLETED", () => {
  function makeCommitService(
    commitImpl: ImportReq["commit"],
    { online = true } = {},
  ) {
    const source = fakeSource("tvtime");
    source.commit = commitImpl;
    // The final record; the placeholder written at start goes through create.
    const importRunCreate = vi.fn().mockResolvedValue({});
    const importRunStart = vi.fn().mockResolvedValue({});
    const prisma = {
      importRun: { create: importRunStart, upsert: importRunCreate },
      user: { findUnique: vi.fn().mockResolvedValue({ locale: "fr" }) },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();
    const events = stubEvents(online);
    const notifications = stubNotifications();
    const importAlerts = stubImportAlerts();
    const service = new ImportJobService(
      [source],
      prisma,
      {} as unknown as ConfigService,
      events,
      notifications,
      importAlerts,
      new ImportRunService(prisma, xp, achievements, events),
    );
    return {
      service,
      achievements,
      xp,
      events,
      importRunCreate,
      importRunStart,
      notifications,
      importAlerts,
    };
  }

  // commit() only accepts a jobId that already has an analyzed plan attached
  // (set by startAnalyze) — seeded directly into the service's private job
  // map here rather than driving a full analyze pass through each test.
  function seedAnalyzedJob(service: ImportJobService, jobId: string): void {
    (service as unknown as { jobs: Map<string, unknown> }).jobs.set(jobId, {
      id: jobId,
      userId: "u1",
      sourceId: "tvtime",
      kind: "analyze",
      status: "completed",
      progress: { done: 0, total: 0 },
      plan: { groups: [] },
      report: null,
      error: null,
      errorCode: null,
      startedAt: Date.now(),
      finishedAt: Date.now(),
      parsed: {},
    });
  }

  it("exposes a running commit, persists its selection and report, then removes the active entry", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const report = {
      overwrite: false,
      tiles: [{ id: "movies" as const, value: 1 }],
    };
    const { service, importRunCreate } = makeCommitService(async () => {
      await pending;
      return report;
    });
    seedAnalyzedJob(service, "analysis");
    const jobMap = (
      service as unknown as {
        jobs: Map<string, { plan: { groups: unknown[] } }>;
      }
    ).jobs;
    jobMap.get("analysis")!.plan.groups = [
      {
        items: [
          { key: "a", title: "Selected", match: {} },
          { key: "b", title: "Skipped", match: {} },
          { key: "c", title: "Unmatched", match: null },
        ],
      },
    ];
    const job = service.commit("u1", "tvtime", "analysis", { include: ["a"] });
    expect(service.listRunningImports()).toEqual([
      expect.objectContaining({
        id: job.id,
        status: "RUNNING",
        finishedAt: null,
      }),
    ]);
    expect(service.runningImportDetails(job.id)?.items).toEqual([
      { title: "Selected", state: "selected" },
      { title: "Skipped", state: "ignored" },
      { title: "Unmatched", state: "unresolved" },
    ]);
    finish();
    await vi.waitFor(() =>
      expect(service.listRunningImports()).toHaveLength(0),
    );
    expect(importRunCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: job.id },
        create: expect.objectContaining({
          id: job.id,
          // Figures the web labels itself: no English text stored.
          reportTiles: report.tiles,
          details: {
            items: [
              { title: "Selected", state: "selected" },
              { title: "Skipped", state: "ignored" },
              { title: "Unmatched", state: "unresolved" },
            ],
            report,
          },
        }),
      }),
    );
  });

  it("awards IMPORT_COMPLETED once a commit succeeds, even with zero items imported", async () => {
    const { service, xp } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(xp.award).toHaveBeenCalledWith(
        "u1",
        "IMPORT_COMPLETED",
        Domain.MEDIA,
      );
    });
    expect(service.getJob("u1", job.id).status).toBe("completed");
  });

  it("re-evaluates the whole catalogue once a commit succeeds", async () => {
    const { service, achievements } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    // Imported rows publish no entry event: this is their only live check.
    await vi.waitFor(() => {
      expect(achievements.evaluate).toHaveBeenCalledExactlyOnceWith("u1");
    });
  });

  it("does not award IMPORT_COMPLETED when the commit fails", async () => {
    const { service, xp, importRunCreate } = makeCommitService(async () => {
      throw new Error("boom");
    });
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      // recordRun (which would call xp.award) has finished once the audit
      // log write it always makes has happened, success or failure.
      expect(importRunCreate).toHaveBeenCalled();
    });
    expect(service.getJob("u1", job.id).status).toBe("failed");
    expect(xp.award).not.toHaveBeenCalled();
  });

  // The raw failure text can name tables, columns or internal URLs: it is
  // kept for the import history, never sent to the browser (audit
  // 2026-11-14, SEC-06).
  it("keeps the raw failure text out of the job it returns", async () => {
    const { service, importRunCreate } = makeCommitService(async () => {
      throw new Error('relation "MediaEntry" does not exist');
    });
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);
    await vi.waitFor(() => expect(importRunCreate).toHaveBeenCalled());

    const returned = service.getJob("u1", job.id);
    expect(returned.status).toBe("failed");
    expect(returned.errorCode).toBe(ErrorCode.InternalError);
    expect(JSON.stringify(returned)).not.toContain("MediaEntry");
    expect(importRunCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          error: 'relation "MediaEntry" does not exist',
        }),
      }),
    );
  });

  // A restart (every merge redeploys) kills the commit mid-way: a record
  // written up front, as a failure, is what's left to tell (audit
  // 2026-11-17, BUG-06). The final write replaces it.
  it("records the commit as interrupted before it starts writing", async () => {
    let recordedBeforeWriting: boolean | null = null;
    const { service, importRunStart } = makeCommitService(async () => {
      recordedBeforeWriting = importRunStart.mock.calls.length > 0;
      return { overwrite: false, tiles: [] };
    });
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => expect(recordedBeforeWriting).toBe(true));
    expect(importRunStart).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: job.id,
        userId: "u1",
        status: "FAILURE",
        error: INTERRUPTED_IMPORT_ERROR,
      }),
    });
  });

  it("still commits when the up-front record can't be written", async () => {
    const { service, importRunStart, importRunCreate } = makeCommitService(
      async () => ({ overwrite: false, tiles: [] }),
    );
    importRunStart.mockRejectedValue(new Error("db hiccup"));
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => expect(importRunCreate).toHaveBeenCalled());
    expect(service.getJob("u1", job.id).status).toBe("completed");
  });

  it("answers a job lost to a restart as interrupted, not as unknown", async () => {
    const { service } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    const findFirst = vi.fn().mockResolvedValue({
      status: "FAILURE",
      error: INTERRUPTED_IMPORT_ERROR,
      itemCount: 12,
    });
    (
      service as unknown as { prisma: { importRun: Record<string, unknown> } }
    ).prisma.importRun.findFirst = findFirst;

    await expect(service.pollJob("u1", "lost-job")).resolves.toMatchObject({
      id: "lost-job",
      status: "failed",
      errorCode: ErrorCode.ImportInterrupted,
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "lost-job", userId: "u1" } }),
    );
  });

  it("answers a job pruned from memory with the report it recorded", async () => {
    const { service } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    const report = { overwrite: false, tiles: [] };
    (
      service as unknown as { prisma: { importRun: Record<string, unknown> } }
    ).prisma.importRun.findFirst = vi.fn().mockResolvedValue({
      status: "SUCCESS",
      error: null,
      itemCount: 3,
      details: { items: [], report },
    });

    await expect(service.pollJob("u1", "old-job")).resolves.toMatchObject({
      status: "completed",
      report,
      errorCode: null,
    });
  });

  it("still answers not found for a job nobody recorded", async () => {
    const { service } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    (
      service as unknown as { prisma: { importRun: Record<string, unknown> } }
    ).prisma.importRun.findFirst = vi.fn().mockResolvedValue(null);

    await expect(service.pollJob("u1", "nope")).rejects.toMatchObject({
      code: ErrorCode.ImportJobNotFound,
    });
  });

  it("alerts the administrators when a commit fails", async () => {
    const { service, importAlerts } = makeCommitService(async () => {
      throw new Error("TMDB request failed\nstack…");
    });
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    await vi.waitFor(() =>
      expect(importAlerts.importFailed).toHaveBeenCalledWith(
        "tvtime",
        "TMDB request failed\nstack…",
      ),
    );
  });

  it("leaves the administrators alone when a commit succeeds", async () => {
    const { service, events, importAlerts } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    await vi.waitFor(() => expect(events.isOnline).toHaveBeenCalled());
    expect(importAlerts.importFailed).not.toHaveBeenCalled();
  });

  it("pushes a final live progress update to the job's owner once it settles", async () => {
    const { service, events } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(events.emitToUser).toHaveBeenCalledWith(
        "u1",
        "import-progress",
        expect.objectContaining({ jobId: job.id, status: "completed" }),
      );
    });
  });

  it("leaves a bell entry for an owner who closed the app meanwhile", async () => {
    const { service, notifications } = makeCommitService(
      async () => ({ overwrite: false, tiles: [] }),
      { online: false },
    );
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    await vi.waitFor(() => {
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "u1",
          type: "IMPORT_FINISHED",
          title: "Import TV Time terminé",
          data: { source: "tvtime", failed: false },
        }),
      );
    });
  });

  it("says nothing to an owner still in the app, who watched it finish", async () => {
    const { service, events, notifications } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    await vi.waitFor(() => expect(events.isOnline).toHaveBeenCalled());
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it("pushes onboarding-updated once a commit succeeds — the import step, and often others alongside it", async () => {
    const { service, events } = makeCommitService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    seedAnalyzedJob(service, "analyzed-1");

    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);

    await vi.waitFor(() => {
      expect(events.emitToUser).toHaveBeenCalledWith(
        "u1",
        "onboarding-updated",
      );
    });
  });

  it("pushes no onboarding-updated when the commit fails", async () => {
    const { service, events } = makeCommitService(async () => {
      throw new Error("boom");
    });
    seedAnalyzedJob(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(events.emitToUser).toHaveBeenCalledWith(
        "u1",
        "import-progress",
        expect.objectContaining({ jobId: job.id, status: "failed" }),
      );
    });
    expect(events.emitToUser).not.toHaveBeenCalledWith(
      "u1",
      "onboarding-updated",
    );
  });
});

describe("ImportJobService — retained payloads", () => {
  type JobMap = Map<string, { parsed: unknown; plan: unknown; status: string }>;

  function jobs(service: ImportJobService): JobMap {
    return (service as unknown as { jobs: JobMap }).jobs;
  }

  function makeService(
    commitImpl?: ImportReq["commit"],
    parseInput?: ImportReq["parseInput"],
  ) {
    const source = fakeSource("tvtime");
    if (commitImpl) source.commit = commitImpl;
    if (parseInput) source.parseInput = parseInput;
    const prisma = {
      ...analysisCounter(),
      importRun: {
        create: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;

    return new ImportJobService(
      [source],
      prisma,
      {} as unknown as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(prisma, stubXp(), stubAchievements(), stubEvents()),
    );
  }

  function seedAnalyzed(
    service: ImportJobService,
    jobId: string,
    over: Record<string, unknown> = {},
  ): void {
    jobs(service).set(jobId, {
      id: jobId,
      userId: "u1",
      sourceId: "tvtime",
      kind: "analyze",
      status: "completed",
      progress: { done: 0, total: 0 },
      plan: { groups: [] },
      report: null,
      error: null,
      errorCode: null,
      startedAt: Date.now(),
      finishedAt: Date.now(),
      // Stands in for a full export model — bounded only by Fastify's 25 MB
      // body limit in production.
      parsed: { rows: "a big parse model" },
      ...over,
    } as never);
  }

  it("drops the parse model once its commit has succeeded", async () => {
    const service = makeService(async () => ({ overwrite: false, tiles: [] }));
    seedAnalyzed(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(service.getJob("u1", job.id).status).toBe("completed");
    });
    await vi.waitFor(() => {
      expect(jobs(service).get("analyzed-1")!.parsed).toBeNull();
    });
    expect(jobs(service).get("analyzed-1")!.plan).toBeNull();
  });

  it("keeps it when the commit failed, so the analysis stays retryable", async () => {
    const service = makeService(async () => {
      throw new Error("boom");
    });
    seedAnalyzed(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(service.getJob("u1", job.id).status).toBe("failed");
    });
    expect(jobs(service).get("analyzed-1")!.parsed).not.toBeNull();
  });

  // The older analyses were released before the new file was even read: a
  // wrong file lost the one already reviewed, matches included (audit
  // 2026-11-17, BUG-71).
  it("keeps the previous analysis when the new file can't be read", async () => {
    const service = makeService(undefined, () => {
      throw new Error("not a TV Time export");
    });
    seedAnalyzed(service, "old-1");

    await expect(
      service.startAnalyze("u1", "tvtime", { input: {} } as never),
    ).rejects.toMatchObject({ code: ErrorCode.ImportMalformedExport });

    expect(jobs(service).get("old-1")!.parsed).not.toBeNull();
    expect(jobs(service).get("old-1")!.plan).not.toBeNull();
  });

  it("keeps only the newest analysis loaded when a new one starts", async () => {
    const service = makeService();
    seedAnalyzed(service, "old-1");
    seedAnalyzed(service, "old-2");

    await service.startAnalyze("u1", "tvtime", { input: {} } as never);

    expect(jobs(service).get("old-1")!.parsed).toBeNull();
    expect(jobs(service).get("old-2")!.parsed).toBeNull();
  });

  it("leaves a running job's payload alone", () => {
    // Releasing under a commit still reading it would break that import.
    // Driven directly: startAnalyze refuses outright while a job is running,
    // so that path can never reach a running job — this is the helper's own
    // invariant, for whoever calls it next.
    const service = makeService();
    seedAnalyzed(service, "running-1", { status: "running" });
    seedAnalyzed(service, "done-1");

    (
      service as unknown as { releasePayloads: (userId: string) => void }
    ).releasePayloads("u1");

    expect(jobs(service).get("running-1")!.parsed).not.toBeNull();
    expect(jobs(service).get("done-1")!.parsed).toBeNull();
  });

  // An analysis left without a commit (the tab closed) kept its parse model
  // in memory for the whole hour of retention (audit 2026-11-17, PRF-23).
  describe("an analysis left without a commit", () => {
    afterEach(() => vi.useRealTimers());

    async function analyzed() {
      vi.useFakeTimers();
      const service = makeService();
      const { id } = await service.startAnalyze("u1", "tvtime", {
        input: {},
      } as never);
      await vi.waitFor(() => {
        expect(service.getJob("u1", id).status).toBe("completed");
      });
      return { service, id };
    }

    it("stays committable for a quarter of an hour", async () => {
      const { service, id } = await analyzed();

      vi.advanceTimersByTime(14 * 60 * 1000);

      expect(jobs(service).get(id)!.parsed).not.toBeNull();
    });

    it("drops its parse model after that, and asks for a new analysis", async () => {
      const { service, id } = await analyzed();

      vi.advanceTimersByTime(15 * 60 * 1000);

      expect(jobs(service).get(id)!.parsed).toBeNull();
      expect(() =>
        service.commit("u1", "tvtime", id, { include: [] } as never),
      ).toThrow(
        expect.objectContaining({ code: ErrorCode.ImportJobNoAnalysis }),
      );
    });
  });

  it("keeps the job record itself, so its report stays readable", async () => {
    const service = makeService(async () => ({
      overwrite: false,
      tiles: [{ id: "series" as const, value: 3 }],
    }));
    seedAnalyzed(service, "analyzed-1");

    const job = service.commit("u1", "tvtime", "analyzed-1", {
      include: [],
    } as never);

    await vi.waitFor(() => {
      expect(service.getJob("u1", job.id).report).not.toBeNull();
    });
    expect(jobs(service).has("analyzed-1")).toBe(true);
  });
});

describe("ImportJobService.getLastRun", () => {
  function makeService(findFirst: ReturnType<typeof vi.fn>) {
    return new ImportJobService(
      [],
      { importRun: { findFirst } } as unknown as PrismaService,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        { importRun: { findFirst } } as unknown as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );
  }

  it("reports an absent run rather than an empty body", async () => {
    const service = makeService(vi.fn().mockResolvedValue(null));

    await expect(service.getLastRun("u1")).resolves.toEqual({ run: null });
  });

  it("returns the caller's most recent run, failures included", async () => {
    const findFirst = vi.fn().mockResolvedValue({
      sourceId: "tvtime",
      domain: Domain.MEDIA,
      status: "FAILURE",
      itemCount: 0,
      reportTiles: null,
      summary: null,
      finishedAt: new Date("2026-09-12T08:30:00.000Z"),
    });

    await expect(makeService(findFirst).getLastRun("u1")).resolves.toEqual({
      run: {
        sourceId: "tvtime",
        domain: Domain.MEDIA,
        status: "FAILURE",
        itemCount: 0,
        tiles: null,
        summary: null,
        finishedAt: "2026-09-12T08:30:00.000Z",
      },
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "u1", id: { notIn: [] } },
        orderBy: { finishedAt: "desc" },
      }),
    );
  });
});

describe("ImportJobService.getHistory", () => {
  it("returns the caller's import runs in reverse chronological order", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: "run-1",
        sourceId: "tvtime",
        domain: Domain.MEDIA,
        status: "SUCCESS",
        itemCount: 12,
        overwrite: true,
        reportTiles: [{ id: "series", value: 3 }],
        summary: null,
        startedAt: new Date("2026-09-12T08:00:00.000Z"),
        finishedAt: new Date("2026-09-12T08:30:00.000Z"),
      },
    ]);
    const service = new ImportJobService(
      [],
      { importRun: { findMany } } as unknown as PrismaService,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        { importRun: { findMany } } as unknown as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );

    await expect(
      service.getHistory("u1", parsePageQuery("1", "20", 20)),
    ).resolves.toEqual({
      items: [
        {
          id: "run-1",
          sourceId: "tvtime",
          domain: Domain.MEDIA,
          status: "SUCCESS",
          itemCount: 12,
          overwrite: true,
          tiles: [{ id: "series", value: 3 }],
          summary: null,
          startedAt: "2026-09-12T08:00:00.000Z",
          finishedAt: "2026-09-12T08:30:00.000Z",
        },
      ],
      hasMore: false,
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "u1", id: { notIn: [] } },
        orderBy: { finishedAt: "desc" },
        skip: 0,
        take: 21,
      }),
    );
  });
});

describe("ImportJobService shutdown drain", () => {
  function makeDrainService(commitImpl: ImportReq["commit"]) {
    const source = fakeSource("tvtime");
    source.commit = commitImpl;
    const importRunUpsert = vi.fn().mockResolvedValue({});
    const prisma = {
      importRun: {
        create: vi.fn().mockResolvedValue({}),
        upsert: importRunUpsert,
      },
    } as unknown as PrismaService;
    const service = new ImportJobService(
      [source],
      prisma,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(prisma, stubXp(), stubAchievements(), stubEvents()),
    );
    (service as unknown as { jobs: Map<string, unknown> }).jobs.set(
      "analyzed-1",
      {
        id: "analyzed-1",
        userId: "u1",
        sourceId: "tvtime",
        kind: "analyze",
        status: "completed",
        progress: { done: 0, total: 0 },
        plan: { groups: [] },
        report: null,
        error: null,
        errorCode: null,
        startedAt: Date.now(),
        finishedAt: Date.now(),
        parsed: {},
      },
    );
    return { service, importRunUpsert };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a running commit to finish and be recorded before letting the app stop", async () => {
    let finish!: () => void;
    const { service, importRunUpsert } = makeDrainService(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ overwrite: false, tiles: [] });
        }),
    );
    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);
    await vi.waitFor(() => expect(finish).toBeDefined());

    let stopped = false;
    const stopping = service.onModuleDestroy().then(() => {
      stopped = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stopped).toBe(false);

    finish();
    await stopping;
    expect(importRunUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ status: "SUCCESS" }),
      }),
    );
  });

  it("refuses a new analysis or commit once the server is stopping", async () => {
    const { service } = makeDrainService(async () => ({
      overwrite: false,
      tiles: [],
    }));
    await service.onModuleDestroy();

    await expect(
      service.startAnalyze("u2", "tvtime", { input: "" }),
    ).rejects.toMatchObject({ code: ErrorCode.ImportServerRestarting });
    expect(() =>
      service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never),
    ).toThrow(
      expect.objectContaining({ code: ErrorCode.ImportServerRestarting }),
    );
  });

  it("gives up after the grace period and leaves the interrupted record alone", async () => {
    vi.useFakeTimers();
    let fail!: () => void;
    const { service, importRunUpsert } = makeDrainService(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error("Database connection closed"));
        }),
    );
    service.commit("u1", "tvtime", "analyzed-1", { include: [] } as never);
    await vi.waitFor(() => expect(fail).toBeDefined());

    const stopping = service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(SHUTDOWN_DRAIN_MS);
    await stopping;

    // Prisma is disconnected next: the commit then fails on its own, and
    // its record must keep saying "interrupted".
    fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(importRunUpsert).not.toHaveBeenCalled();
  });
});

describe("ImportJobService.startAnalyze daily limit", () => {
  function makeCountedService(countAfter: number) {
    const upsert = vi.fn().mockResolvedValue({ count: countAfter });
    const source = fakeSource("tvtime");
    source.buildPlan = vi.fn(() => new Promise<never>(() => undefined));
    const service = new ImportJobService(
      [source],
      {
        importAnalysisCounter: { upsert },
      } as unknown as PrismaService,
      {} as ConfigService,
      stubEvents(),
      stubNotifications(),
      stubImportAlerts(),
      new ImportRunService(
        {
          importAnalysisCounter: { upsert },
        } as unknown as PrismaService,
        stubXp(),
        stubAchievements(),
        stubEvents(),
      ),
    );
    return { service, source, upsert };
  }

  it("counts each analysis against the account's day", async () => {
    const { service, upsert } = makeCountedService(1);

    await service.startAnalyze("u1", "tvtime", { input: "" });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_day: {
            userId: "u1",
            day: new Date(new Date().toISOString().slice(0, 10)),
          },
        },
        update: { count: { increment: 1 } },
      }),
    );
  });

  it("refuses the analysis past the daily limit, and frees the slot", async () => {
    const { service } = makeCountedService(MAX_ANALYSES_PER_DAY + 1);

    await expect(
      service.startAnalyze("u1", "tvtime", { input: "" }),
    ).rejects.toMatchObject({
      code: ErrorCode.ImportDailyLimitReached,
      params: { limit: MAX_ANALYSES_PER_DAY },
    });
    expect(service.listRunningImports()).toHaveLength(0);
  });

  it("does not count a file it could not read", async () => {
    const { service, source, upsert } = makeCountedService(1);

    source.parseInput = () => {
      throw new Error("not a CSV");
    };

    await expect(
      service.startAnalyze("u1", "tvtime", { input: "" }),
    ).rejects.toMatchObject({ code: ErrorCode.ImportMalformedExport });
    expect(upsert).not.toHaveBeenCalled();
  });
});

import { ErrorCode } from "@loomkeep/shared/catalog";
import { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import { MediaItemService } from "../../../media/media-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import type { QuotaTrackerService } from "../../../quota/quota-tracker.service";
import { mockFetchByUrl } from "../../../test-utils/mock-fetch";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import { ImportJobService } from "../../import-job.service";
import { ImportReviewWriter } from "../../import-review.writer";
import { ImportRunService } from "../../import-run.service";
import { MediaMatchResolver } from "../media/media-match-resolver";
import { SimklImportSource } from "./simkl.source";

// Its own spec covers what it computes, and the rewatch e2e what it writes.
vi.mock("../../../media/series-state.writer", () => ({
  changeSeriesState: vi.fn().mockResolvedValue(true),
}));

const originalFetch = global.fetch;

function makeService(env: Record<string, string> = {}) {
  const prisma = {
    season: { findMany: vi.fn().mockResolvedValue([]) },
    episodeWatch: {
      count: vi.fn().mockResolvedValue(0),
      createMany: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    mediaExternalId: { findUnique: vi.fn() },
    // Nothing tracked yet, and every title already out.
    mediaItem: { findUnique: vi.fn().mockResolvedValue(null) },
    mediaEntry: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: "test@example.com" }),
    },
    importRun: { create: vi.fn(), upsert: vi.fn() },
    importAnalysisCounter: {
      upsert: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const mediaItemService = {
    upsertFromSource: vi.fn().mockResolvedValue({ id: "media-1" }),
  };
  const tmdb = {
    getSeriesSummaryByTmdbId: vi.fn().mockRejectedValue(new Error("404")),
    getMovieSummaryByTmdbId: vi.fn().mockRejectedValue(new Error("404")),
    findSeriesSummaryByTvdbId: vi.fn().mockResolvedValue(null),
    findSeriesSummaryByImdbId: vi.fn().mockResolvedValue(null),
    findMovieSummaryByImdbId: vi.fn().mockResolvedValue(null),
    search: vi.fn().mockResolvedValue([]),
  };
  const config = {
    getOrThrow: vi.fn().mockReturnValue("simkl-client-id"),
    get: vi.fn((key: string) => env[key]),
  };
  const quota = { record: vi.fn() };
  const matchResolver = new MediaMatchResolver(tmdb as never);
  const source = new SimklImportSource(
    prisma as never,
    mediaItemService as unknown as MediaItemService,
    matchResolver,
    new ImportReviewWriter(prisma as never, {} as never, {} as never),
    config as unknown as ConfigService,
    quota as unknown as QuotaTrackerService,
  );
  const service = new ImportJobService(
    [source],
    prisma as unknown as PrismaService,
    {} as never,
    {
      emitToUser: vi.fn(),
      isOnline: vi.fn().mockResolvedValue(true),
    } as never,
    { create: vi.fn() } as never,
    { importFailed: vi.fn() } as never,
    new ImportRunService(
      prisma as unknown as PrismaService,
      { award: vi.fn(), awardMany: vi.fn(), revokeBySource: vi.fn() } as never,
      { evaluate: vi.fn() } as never,
      {
        emitToUser: vi.fn(),
        isOnline: vi.fn().mockResolvedValue(true),
      } as never,
    ),
  );
  return { prisma, mediaItemService, tmdb, service };
}

async function runToEnd(
  service: ImportJobService,
  userId: string,
  jobId: string,
) {
  for (let i = 0; i < 100; i++) {
    if (service.getJob(userId, jobId).status !== "running") break;
    await new Promise((resolve) => setImmediate(resolve));
  }

  return service.getJob(userId, jobId);
}

function items(plan: ImportPlanResponseDto): ImportPlanItemResponseDto[] {
  return plan.groups.flatMap((g) => g.items);
}

function byKey(
  plan: ImportPlanResponseDto,
  key: string,
): ImportPlanItemResponseDto | undefined {
  return items(plan).find((it) => it.key === key);
}

describe("SimklImportSource (via ImportJobService)", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("exchanges the code, then resolves watched shows/movies via TMDB", async () => {
    const { service, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1396",
      type: "SERIES",
      title: "Breaking Bad",
      year: 2008,
      coverUrl: null,
    });
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "238",
      type: "MOVIE",
      title: "The Godfather",
      year: 1972,
      coverUrl: null,
    });

    mockFetchByUrl({
      "oauth/token": { access_token: "abc123" },
      "sync/all-items": {
        shows: [
          {
            status: "watching",
            show: {
              title: "Breaking Bad",
              year: 2008,
              ids: { simkl: 1, tmdb: "1396" },
            },
            seasons: [
              {
                number: 1,
                episodes: [
                  { number: 1, watched_at: "2014-10-15T22:24:29.000Z" },
                ],
              },
            ],
          },
        ],
        movies: [
          {
            status: "completed",
            movie: {
              title: "The Godfather",
              year: 1972,
              ids: { simkl: 2, tmdb: "238" },
            },
          },
        ],
      },
    });

    const started = await service.startAnalyze("u1", "simkl", {
      input: "the-oauth-code",
    });
    const job = await runToEnd(service, "u1", started.id);

    expect(job.status).toBe("completed");
    expect(job.plan!.counts).toEqual({
      total: 2,
      matched: 2,
      unresolved: 0,
      apiErrors: 0,
    });
    expect(byKey(job.plan!, "tmdb-tv:1396")).toMatchObject({
      title: "Breaking Bad",
      context: { kind: "series", episodesWatched: 1 },
      include: true,
    });
    expect(byKey(job.plan!, "tmdb:238")).toMatchObject({
      title: "The Godfather",
      include: true,
    });
  });

  it("fails the job with a clear error when the code exchange fails", async () => {
    const { service } = makeService();
    mockFetchByUrl({ "oauth/token": new Response(null, { status: 400 }) });

    const started = await service.startAnalyze("u1", "simkl", {
      input: "stale-code",
    });
    const job = await runToEnd(service, "u1", started.id);

    expect(job.status).toBe("failed");
    expect(job.errorCode).toBe(ErrorCode.ImportSimklConnectionFailed);
  });

  it("sends the first web origin as the redirect URI when WEB_ORIGIN lists several", async () => {
    const { service } = makeService({
      WEB_ORIGIN: "http://localhost:5173,https://dev.loomkeep.app",
    });
    const fetchMock = mockFetchByUrl({
      "oauth/token": new Response(null, { status: 400 }),
    });

    const started = await service.startAnalyze("u1", "simkl", {
      input: "code",
    });
    await runToEnd(service, "u1", started.id);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body)).redirect_uri).toBe(
      "http://localhost:5173/app/settings/import/simkl/callback",
    );
  });

  it("commit writes episode watches and library entries", async () => {
    const { service, prisma, mediaItemService, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1396",
      type: "SERIES",
      title: "Breaking Bad",
      year: 2008,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "ep-1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-1",
    });

    mockFetchByUrl({
      "oauth/token": { access_token: "abc123" },
      "sync/all-items": {
        shows: [
          {
            status: "watching",
            show: {
              title: "Breaking Bad",
              year: 2008,
              ids: { simkl: 1, tmdb: "1396" },
            },
            seasons: [
              {
                number: 1,
                episodes: [
                  { number: 1, watched_at: "2014-10-15T22:24:29.000Z" },
                ],
              },
            ],
          },
        ],
      },
    });

    const analyzed = await service.startAnalyze("u1", "simkl", {
      input: "the-oauth-code",
    });
    await runToEnd(service, "u1", analyzed.id);

    const committed = service.commit("u1", "simkl", analyzed.id, {
      include: ["tmdb-tv:1396"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    expect(mediaItemService.upsertFromSource).toHaveBeenCalledWith(
      "TMDB",
      "1396",
      "SERIES",
    );
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: "u1",
          episodeId: "ep-1",
          watchedAt: new Date("2014-10-15T22:24:29.000Z"),
        },
      ],
    });
  });
});

describe("SimklImportSource commit writes", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("writes a series' episode watches in one pass, not one round-trip per episode", async () => {
    const { service, prisma, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1396",
      type: "SERIES",
      title: "Breaking Bad",
      year: 2008,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      {
        number: 1,
        episodes: [
          { id: "ep-1", number: 1 },
          { id: "ep-2", number: 2 },
          { id: "ep-3", number: 3 },
        ],
      },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-1",
    });
    // ep-2 was already watched here: an import never adds to it.
    prisma.episodeWatch.findMany.mockImplementation(
      (args: { where: { episodeId?: unknown } }) =>
        Promise.resolve(args.where.episodeId ? [{ episodeId: "ep-2" }] : []),
    );

    mockFetchByUrl({
      "oauth/token": { access_token: "abc123" },
      "sync/all-items": {
        shows: [
          {
            status: "watching",
            show: {
              title: "Breaking Bad",
              year: 2008,
              ids: { simkl: 1, tmdb: "1396" },
            },
            seasons: [
              {
                number: 1,
                episodes: [
                  { number: 1, watched_at: "2014-10-15T22:24:29.000Z" },
                  { number: 2, watched_at: "2014-10-16T22:24:29.000Z" },
                  { number: 3, watched_at: "2014-10-17T22:24:29.000Z" },
                ],
              },
            ],
          },
        ],
      },
    });

    const analyzed = await service.startAnalyze("u1", "simkl", {
      input: "the-oauth-code",
    });
    await runToEnd(service, "u1", analyzed.id);
    const committed = service.commit("u1", "simkl", analyzed.id, {
      include: ["tmdb-tv:1396"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    expect(prisma.episodeWatch.count).not.toHaveBeenCalled();
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: "u1",
          episodeId: "ep-1",
          watchedAt: new Date("2014-10-15T22:24:29.000Z"),
        },
        {
          userId: "u1",
          episodeId: "ep-3",
          watchedAt: new Date("2014-10-17T22:24:29.000Z"),
        },
      ],
    });
  });
});

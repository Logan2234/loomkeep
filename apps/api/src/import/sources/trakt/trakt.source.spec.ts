import { vi } from "vitest";
import { makeZip } from "../../../../test/make-zip";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import { ImportJobService } from "../../import-job.service";
import { ImportReviewWriter } from "../../import-review.writer";
import { ImportRunService } from "../../import-run.service";
import { MediaMatchResolver } from "../media/media-match-resolver";
import { TraktImportSource } from "./trakt.source";

// Its own spec covers what it computes, and the rewatch e2e what it writes.
vi.mock("../../../media/series-state.writer", () => ({
  changeSeriesState: vi.fn().mockResolvedValue(true),
}));

const HISTORY = JSON.stringify([
  {
    watched_at: "2026-07-01T20:49:00.000Z",
    type: "episode",
    episode: { title: "Good vs. Evil", season: 2, number: 1 },
    show: {
      title: "Record of Ragnarok",
      year: 2021,
      ids: { trakt: 171086, tmdb: 114868 },
    },
  },
  {
    watched_at: "2026-06-27T17:46:00.000Z",
    type: "movie",
    movie: {
      title: "Backrooms",
      year: 2026,
      ids: { trakt: 870815, tmdb: 1083381 },
    },
  },
]);

function zipBase64(files: { name: string; content: string }[]): string {
  return makeZip(files).toString("base64");
}

function makeService() {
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
    review: { findUnique: vi.fn().mockResolvedValue(null) },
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
  const matchResolver = new MediaMatchResolver(tmdb as never);
  const reviews = { setRating: vi.fn() };
  const source = new TraktImportSource(
    prisma as never,
    mediaItemService as never,
    matchResolver,
    new ImportReviewWriter(prisma as never, reviews as never, reviews as never),
  );
  const service = new ImportJobService(
    [source],
    prisma as never,
    {} as never,
    {
      emitToUser: vi.fn(),
      isOnline: vi.fn().mockResolvedValue(true),
    } as never,
    { create: vi.fn() } as never,
    { importFailed: vi.fn() } as never,
    new ImportRunService(
      prisma as never,
      { award: vi.fn(), awardMany: vi.fn(), revokeBySource: vi.fn() } as never,
      { evaluate: vi.fn() } as never,
      {
        emitToUser: vi.fn(),
        isOnline: vi.fn().mockResolvedValue(true),
      } as never,
    ),
  );
  return { prisma, mediaItemService, tmdb, reviews, service };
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

describe("TraktImportSource (via ImportJobService)", () => {
  it("reads a single unsplit watched-history.json and resolves via TMDB", async () => {
    const { service, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "114868",
      type: "SERIES",
      title: "Record of Ragnarok",
      year: 2021,
      coverUrl: null,
    });
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1083381",
      type: "MOVIE",
      title: "Backrooms",
      year: 2026,
      coverUrl: null,
    });

    const input = zipBase64([
      { name: "watched-history.json", content: HISTORY },
    ]);
    const started = await service.startAnalyze("u1", "trakt", { input });
    const job = await runToEnd(service, "u1", started.id);

    expect(job.status).toBe("completed");
    expect(job.plan!.counts).toEqual({
      total: 2,
      matched: 2,
      unresolved: 0,
      apiErrors: 0,
    });
    expect(byKey(job.plan!, "tmdb-tv:114868")).toMatchObject({
      title: "Record of Ragnarok",
      context: { kind: "series", episodesWatched: 1 },
    });
    expect(byKey(job.plan!, "tmdb:1083381")).toMatchObject({
      title: "Backrooms",
    });
  });

  // Trakt writes `null` for an id it lacks: read as one, every such title
  // shares a key and the review screen cannot draw them.
  it("gives each title its own key when the export has null ids", async () => {
    const { service } = makeService();
    const show = (trakt: number) => ({
      watched_at: "2024-01-01T00:00:00.000Z",
      type: "episode",
      show: {
        title: `Show ${trakt}`,
        year: 2020,
        ids: { trakt, tvdb: null, tmdb: null, imdb: null },
      },
      episode: { title: null, season: 1, number: 1 },
    });
    const movie = (trakt: number) => ({
      watched_at: "2024-01-01T00:00:00.000Z",
      type: "movie",
      movie: {
        title: `Movie ${trakt}`,
        year: 2020,
        ids: { trakt, tmdb: null, imdb: null },
      },
    });
    const input = zipBase64([
      {
        name: "watched-history.json",
        content: JSON.stringify([show(1), show(2), movie(3), movie(4)]),
      },
    ]);

    const started = await service.startAnalyze("u1", "trakt", { input });
    const job = await runToEnd(service, "u1", started.id);

    expect(items(job.plan!).map((item) => item.key)).toEqual([
      "show:show 1",
      "show:show 2",
      "movie:movie 3:2020",
      "movie:movie 4:2020",
    ]);
  });

  it("concatenates paginated watched-history-N.json parts", async () => {
    const { service, tmdb } = makeService();
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1083381",
      type: "MOVIE",
      title: "Backrooms",
      year: 2026,
      coverUrl: null,
    });

    const movieOnly = JSON.stringify([JSON.parse(HISTORY)[1]]);
    const episodeOnly = JSON.stringify([JSON.parse(HISTORY)[0]]);
    const input = zipBase64([
      { name: "watched-history-1.json", content: movieOnly },
      { name: "watched-history-2.json", content: episodeOnly },
    ]);

    const started = await service.startAnalyze("u1", "trakt", { input });
    const job = await runToEnd(service, "u1", started.id);

    expect(job.status).toBe("completed");
    expect(job.plan!.counts.total).toBe(2);
  });

  it("throws immediately when the archive has no history file", async () => {
    const { service } = makeService();
    const input = zipBase64([{ name: "user-profile.json", content: "{}" }]);

    await expect(
      service.startAnalyze("u1", "trakt", { input }),
    ).rejects.toThrow(/watched-history/i);
  });

  it("commit writes episode watches and library entries", async () => {
    const { service, prisma, mediaItemService, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "114868",
      type: "SERIES",
      title: "Record of Ragnarok",
      year: 2021,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 2, episodes: [{ id: "ep-1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-1",
    });

    const episodeOnly = JSON.stringify([JSON.parse(HISTORY)[0]]);
    const input = zipBase64([
      { name: "watched-history.json", content: episodeOnly },
    ]);

    const analyzed = await service.startAnalyze("u1", "trakt", { input });
    await runToEnd(service, "u1", analyzed.id);

    const committed = service.commit("u1", "trakt", analyzed.id, {
      include: ["tmdb-tv:114868"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    expect(mediaItemService.upsertFromSource).toHaveBeenCalledWith(
      "TMDB",
      "114868",
      "SERIES",
    );
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: "u1",
          episodeId: "ep-1",
          watchedAt: new Date("2026-07-01T20:49:00.000Z"),
        },
      ],
    });
  });

  it("commit keeps the ratings of a movie and an episode never watched, and of a season", async () => {
    const { service, prisma, tmdb, reviews } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "114868",
      type: "SERIES",
      title: "Record of Ragnarok",
      year: 2021,
      coverUrl: null,
    });
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "762504",
      type: "MOVIE",
      title: "Nope",
      year: 2022,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      {
        id: "season-2",
        number: 2,
        episodes: [
          { id: "ep-1", number: 1 },
          { id: "ep-2", number: 2 },
        ],
      },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-1",
    });

    const show = JSON.parse(HISTORY)[0].show;
    const input = zipBase64([
      {
        name: "watched-history.json",
        content: JSON.stringify([JSON.parse(HISTORY)[0]]),
      },
      {
        name: "ratings-movies.json",
        content: JSON.stringify([
          {
            rated_at: "2026-08-17T17:13:58.000Z",
            rating: 8,
            type: "movie",
            movie: {
              title: "Nope",
              year: 2022,
              ids: { trakt: 1, tmdb: 762504 },
            },
          },
        ]),
      },
      {
        name: "ratings-seasons.json",
        content: JSON.stringify([
          {
            rated_at: "2026-08-17T17:13:58.000Z",
            rating: 7,
            type: "season",
            season: { number: 2 },
            show,
          },
        ]),
      },
      {
        name: "ratings-episodes.json",
        content: JSON.stringify([
          {
            rated_at: "2026-08-17T17:13:58.000Z",
            rating: 9,
            type: "episode",
            episode: { title: null, season: 2, number: 2 },
            show,
          },
        ]),
      },
    ]);

    const analyzed = await service.startAnalyze("u1", "trakt", { input });
    await runToEnd(service, "u1", analyzed.id);
    const committed = service.commit("u1", "trakt", analyzed.id, {
      include: ["tmdb-tv:114868", "tmdb:762504"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    expect(prisma.mediaEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "PLANNED" }),
      }),
    );
    expect(reviews.setRating).toHaveBeenCalledWith(
      "u1",
      "MEDIA",
      "media-1",
      8,
      {
        imported: true,
      },
    );
    expect(reviews.setRating).toHaveBeenCalledWith(
      "u1",
      "SEASON",
      "season-2",
      7,
      { imported: true },
    );
    expect(reviews.setRating).toHaveBeenCalledWith("u1", "EPISODE", "ep-2", 9, {
      imported: true,
    });
    const watched = prisma.episodeWatch.createMany.mock.calls.flatMap(
      ([args]) => args.data.map((w: { episodeId: string }) => w.episodeId),
    );
    expect(watched).toEqual(["ep-1"]);
  });

  it("a re-import fills only what the entry lacks: the user's dates and rating stay", async () => {
    const { service, prisma, tmdb, reviews } = makeService();
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1083381",
      type: "MOVIE",
      title: "Backrooms",
      year: 2026,
      coverUrl: null,
    });
    const corrected = new Date("2026-06-20T21:00:00.000Z");
    prisma.mediaEntry.findUnique.mockResolvedValue({
      status: "COMPLETED",
      notes: null,
      startedAt: corrected,
      finishedAt: corrected,
    });
    prisma.review.findUnique.mockResolvedValue({ rating: 9, text: null });

    const input = zipBase64([
      {
        name: "watched-history.json",
        content: JSON.stringify([JSON.parse(HISTORY)[1]]),
      },
      {
        name: "ratings-movies.json",
        content: JSON.stringify([
          {
            rated_at: "2026-08-17T17:13:58.000Z",
            rating: 6,
            type: "movie",
            movie: JSON.parse(HISTORY)[1].movie,
          },
        ]),
      },
    ]);

    const analyzed = await service.startAnalyze("u1", "trakt", { input });
    await runToEnd(service, "u1", analyzed.id);
    const committed = service.commit("u1", "trakt", analyzed.id, {
      include: ["tmdb:1083381"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    const [[{ update }]] = prisma.mediaEntry.upsert.mock.calls;
    expect(update.startedAt).toBeUndefined();
    expect(update.finishedAt).toBeUndefined();
    expect(reviews.setRating).not.toHaveBeenCalled();
  });

  it("a title that fails to write is reported, and the next ones still are written", async () => {
    const { service, prisma, mediaItemService, tmdb } = makeService();
    tmdb.getSeriesSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "114868",
      type: "SERIES",
      title: "Record of Ragnarok",
      year: 2021,
      coverUrl: null,
    });
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1083381",
      type: "MOVIE",
      title: "Backrooms",
      year: 2026,
      coverUrl: null,
    });
    mediaItemService.upsertFromSource.mockImplementation(
      async (_source: string, _id: string, type: string) => {
        if (type === "SERIES") throw new Error("TMDB refused the series");
        return { id: "movie-1" };
      },
    );

    const input = zipBase64([
      { name: "watched-history.json", content: HISTORY },
    ]);
    const analyzed = await service.startAnalyze("u1", "trakt", { input });
    await runToEnd(service, "u1", analyzed.id);
    const committed = service.commit("u1", "trakt", analyzed.id, {
      include: ["tmdb-tv:114868", "tmdb:1083381"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("completed");
    expect(prisma.mediaEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_mediaItemId: { userId: "u1", mediaItemId: "movie-1" } },
      }),
    );
    expect(job.report!.tiles).toContainEqual({ id: "failed", value: 1 });
  });

  it("fails the import when no title could be written at all", async () => {
    const { service, mediaItemService, tmdb } = makeService();
    tmdb.getMovieSummaryByTmdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "1083381",
      type: "MOVIE",
      title: "Backrooms",
      year: 2026,
      coverUrl: null,
    });
    mediaItemService.upsertFromSource.mockRejectedValue(new Error("db down"));

    const input = zipBase64([
      {
        name: "watched-history.json",
        content: JSON.stringify([JSON.parse(HISTORY)[1]]),
      },
    ]);
    const analyzed = await service.startAnalyze("u1", "trakt", { input });
    await runToEnd(service, "u1", analyzed.id);
    const committed = service.commit("u1", "trakt", analyzed.id, {
      include: ["tmdb:1083381"],
    });
    const job = await runToEnd(service, "u1", committed.id);

    expect(job.status).toBe("failed");
  });
});

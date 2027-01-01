import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi } from "vitest";
import { makeZip } from "../../../../test/make-zip";
import type { AnalyzeImportDto } from "../../dto/analyze-import.dto";
import type { CommitImportDto } from "../../dto/commit-import.dto";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import { ImportJobService } from "../../import-job.service";
import { ImportListWriter } from "../../import-list.writer";
import { ImportReviewWriter } from "../../import-review.writer";
import { ImportRunService } from "../../import-run.service";
import { MediaMatchResolver } from "../media/media-match-resolver";
import { TvTimeImportSource } from "./tvtime.source";

// Its own spec covers what it computes, and the rewatch e2e what it writes.
vi.mock("../../../media/series-state.writer", () => ({
  changeSeriesState: vi.fn().mockResolvedValue(true),
}));

// Two watched episodes of one show (TVDB 100), plus a never-started show (200).
const EPISODES_CSV = [
  "series_name,episode_id,season_number,episode_number,s_id,bulk_type,created_at",
  "My Show,900,1,1,100,,2024-01-01 10:00:00",
  "My Show,901,1,2,100,,2024-01-02 10:00:00",
].join("\n");
const UNDATED_EPISODES_CSV = [
  "series_name,episode_id,season_number,episode_number,s_id,bulk_type,created_at",
  "My Show,900,1,1,100,,",
].join("\n");
const SHOWS_CSV = [
  "tv_show_name,tv_show_id,nb_episodes_seen,is_followed",
  "My Show,100,2,1",
  "Planned Show,200,0,1",
].join("\n");
const EMPTY_SHOWS = "tv_show_name,tv_show_id,nb_episodes_seen,is_followed";
const EMPTY_EPISODES =
  "series_name,episode_id,season_number,episode_number,s_id,bulk_type,created_at";

/** Pack the given CSVs into a base64 TV Time archive for the `input` field. */
function zipBase64(files: {
  episodesCsv?: string;
  showsCsv?: string;
  recordsCsv?: string;
  rewatchedCsv?: string;
  episodeVotesCsv?: string;
  listsCsv?: string;
}): string {
  const names: Record<string, string> = {
    episodesCsv: "tracking-prod-records-v2.csv",
    showsCsv: "user_tv_show_data.csv",
    recordsCsv: "tracking-prod-records.csv",
    rewatchedCsv: "rewatched_episode.csv",
    episodeVotesCsv: "ratings-3-prod-episode_votes.csv",
    listsCsv: "lists-prod-lists.csv",
  };
  const entries = Object.entries(files)
    .filter(([, content]) => content !== undefined)
    .map(([field, content]) => ({ name: names[field], content: content! }));
  return makeZip(entries).toString("base64");
}

function analyzeDto(files: Parameters<typeof zipBase64>[0]): AnalyzeImportDto {
  return { input: zipBase64(files) };
}

function makeService() {
  const createWatches =
    vi.fn<(args: { data: { episodeId: string }[] }) => void>();
  const prisma = {
    season: { findMany: vi.fn() },
    review: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    episode: { count: vi.fn() },
    episodeWatch: {
      count: vi.fn().mockResolvedValue(0),
      createMany: createWatches,
      // The watches the commit wrote, read back as the series' progress.
      findMany: vi.fn(async () =>
        [
          ...new Set(
            createWatches.mock.calls.flatMap(([args]) =>
              args.data.map((watch) => watch.episodeId),
            ),
          ),
        ].map((episodeId) => ({ episodeId })),
      ),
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
    list: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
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
    upsertFromSource: vi.fn().mockResolvedValue({ id: "media-100" }),
  };
  const tmdb = {
    findSeriesSummaryByTvdbId: vi.fn().mockResolvedValue(null),
    search: vi.fn().mockResolvedValue([]),
  };
  const matchResolver = new MediaMatchResolver(tmdb as never);
  const reviews = { setRating: vi.fn() };
  const lists = {
    create: vi.fn().mockResolvedValue({ id: "list-1" }),
    addImportedItems: vi.fn(),
  };
  const source = new TvTimeImportSource(
    prisma as never,
    mediaItemService as never,
    matchResolver,
    new ImportReviewWriter(prisma as never, reviews as never, reviews as never),
    new ImportListWriter(prisma as never, lists as never, lists as never),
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
  return { prisma, mediaItemService, tmdb, reviews, lists, service };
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

/** All plan items flattened, plus a group lookup by id. */
function group(
  plan: ImportPlanResponseDto,
  id: string,
): ImportPlanItemResponseDto[] {
  return plan.groups.find((g) => g.id === id)?.items ?? [];
}

describe("TvTimeImportSource (via ImportJobService)", () => {
  it("analyze builds a reconciliation plan without writing anything", async () => {
    const { prisma, tmdb, service } = makeService();
    // Only TVDB 100 resolves; the watchlist show (200) stays unresolved.
    tmdb.findSeriesSummaryByTvdbId.mockImplementation((tvdbId: string) =>
      Promise.resolve(
        tvdbId === "100"
          ? {
              source: "TMDB",
              sourceId: "500",
              type: "SERIES",
              title: "My Show",
              year: 2024,
              coverUrl: null,
            }
          : null,
      ),
    );

    const { id } = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    const job = await runToEnd(service, "u1", id);

    expect(job.status).toBe("completed");
    expect(job.plan).not.toBeNull();
    const tracked = group(job.plan!, "seriesTracked");
    expect(tracked).toHaveLength(1);
    expect(tracked[0]).toMatchObject({
      key: "tvdb:100",
      title: "My Show",
      context: {
        kind: "series",
        episodesWatched: 2,
        rating: null,
        favorite: false,
      },
      include: true,
      match: { sourceId: "500", source: "TMDB" },
    });
    const watchlist = group(job.plan!, "seriesWatchlist");
    expect(watchlist).toHaveLength(1);
    expect(watchlist[0]).toMatchObject({
      key: "tvdb:200",
      match: null,
      include: false,
    });
    expect(job.plan!.counts).toEqual({
      total: 2,
      matched: 1,
      unresolved: 1,
      apiErrors: 0,
    });
    expect(prisma.mediaEntry.upsert).not.toHaveBeenCalled();
    expect(prisma.episodeWatch.createMany).not.toHaveBeenCalled();
  });

  it("analyze tells the shows TMDB didn't answer for from the ones it doesn't know", async () => {
    const { tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockImplementation((tvdbId: string) =>
      tvdbId === "100"
        ? Promise.reject(new Error("TMDB down"))
        : Promise.resolve(null),
    );

    const { id } = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    const job = await runToEnd(service, "u1", id);

    expect(job.status).toBe("completed");
    expect(job.plan!.counts).toEqual({
      total: 2,
      matched: 0,
      unresolved: 2,
      apiErrors: 1,
    });
    expect(group(job.plan!, "seriesTracked")[0]).toMatchObject({
      match: null,
      apiError: true,
    });
    expect(group(job.plan!, "seriesWatchlist")[0].apiError).toBeUndefined();
  });

  it("analyze resolves movies and flags the unmatched ones", async () => {
    const { tmdb, service } = makeService();
    tmdb.search.mockImplementation((title: string) =>
      Promise.resolve(
        title === "Seen Film"
          ? [
              {
                source: "TMDB",
                sourceId: "m1",
                type: "MOVIE",
                title: "Seen Film",
                year: 2020,
                coverUrl: null,
                originalTitle: null,
              },
            ]
          : [],
      ),
    );

    const recordsCsv = [
      "type,entity_type,movie_name,release_date",
      "watch,movie,Seen Film,2020-01-01 00:00:00",
      "towatch,movie,Later Film,2021-01-01 00:00:00",
    ].join("\n");

    const { id } = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({
        episodesCsv: EMPTY_EPISODES,
        showsCsv: EMPTY_SHOWS,
        recordsCsv,
      }),
    );
    const job = await runToEnd(service, "u1", id);

    const watched = group(job.plan!, "moviesWatched");
    expect(watched).toHaveLength(1);
    expect(watched[0]).toMatchObject({
      title: "Seen Film",
      include: true,
      match: { sourceId: "m1" },
    });
    const watchlist = group(job.plan!, "moviesWatchlist");
    expect(watchlist[0]).toMatchObject({
      title: "Later Film",
      match: null,
      include: false,
    });
    expect(job.plan!.counts).toMatchObject({ total: 2, unresolved: 1 });
  });

  it("commit writes only the included items", async () => {
    const { prisma, mediaItemService, tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockImplementation((tvdbId: string) =>
      Promise.resolve(
        tvdbId === "100"
          ? {
              source: "TMDB",
              sourceId: "500",
              type: "SERIES",
              title: "My Show",
              year: 2024,
              coverUrl: null,
            }
          : null,
      ),
    );
    prisma.season.findMany.mockResolvedValue([
      {
        number: 1,
        episodes: [
          { id: "e1", number: 1 },
          { id: "e2", number: 2 },
        ],
      },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    await runToEnd(service, "u1", analyze.id);

    // Keep only the resolved tracked show; the unresolved watchlist one (200)
    // is left out, so nothing is written for it.
    const commitDto: CommitImportDto = { include: ["tvdb:100"] };
    const commit = service.commit("u1", "tvtime", analyze.id, commitDto);
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(mediaItemService.upsertFromSource).toHaveBeenCalledWith(
      "TMDB",
      "500",
      "SERIES",
    );
    // Both watched episodes of the one series, in a single insert.
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.episodeWatch.createMany.mock.calls[0][0].data).toHaveLength(
      2,
    );
    const tile = (id: string) => job.report!.tiles.find((t) => t.id === id);
    expect(tile("series")!.value).toBe(1);
    expect(tile("episodes")!.value).toBe(2);
    expect(job.report!.tiles).toMatchObject([
      { id: "series", watchlistCount: 0 },
      { id: "episodes" },
      { id: "movies", watchlistCount: 0 },
    ]);
  });

  it("commit rates episodes and recreates a list whose series is tracked as one item", async () => {
    const { prisma, tmdb, reviews, lists, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      {
        number: 1,
        episodes: [
          { id: "e1", number: 1 },
          { id: "e2", number: 2 },
        ],
      },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });
    const episodeVotesCsv = [
      "user_id,vote_key,episode_id,series_name,season_number,episode_number",
      "1,900-1-3,900,My Show,1,1",
    ].join("\n");
    const listsCsv = [
      "lists,user_id,s_key,is_public,objects,name,type,created_at,description,ordering",
      ",1,list-1,false,[map[created_at:1.7e+09 id:100 type:series]],To rewatch,list,,,0",
    ].join("\n");

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({
        episodesCsv: EPISODES_CSV,
        showsCsv: SHOWS_CSV,
        episodeVotesCsv,
        listsCsv,
      }),
    );
    const analyzed = await runToEnd(service, "u1", analyze.id);
    expect(group(analyzed.plan!, "listFilms")).toEqual([]);
    expect(group(analyzed.plan!, "seriesTracked")[0].context).toMatchObject({
      ratedSeasons: 0,
      ratedEpisodes: 1,
    });
    expect(analyzed.plan!.lists).toEqual([
      { name: "To rewatch", itemCount: 1 },
    ]);

    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:100"],
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(reviews.setRating).toHaveBeenCalledWith("u1", "EPISODE", "e1", 10, {
      imported: true,
    });
    expect(lists.create).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ title: "To rewatch" }),
    );
    expect(lists.addImportedItems).toHaveBeenCalledWith("u1", "list-1", [
      { targetId: "media-100", note: null, targetType: "MEDIA" },
    ]);
  });

  it("analyze leaves out of the plan a list whose title the user already has", async () => {
    const { prisma, service } = makeService();
    prisma.list.findMany.mockResolvedValue([{ title: "To rewatch" }]);
    const listsCsv = [
      "lists,user_id,s_key,is_public,objects,name,type,created_at,description,ordering",
      ",1,list-1,false,[map[created_at:1.7e+09 id:100 type:series]],To rewatch,list,,,0",
    ].join("\n");

    const { id } = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV, listsCsv }),
    );
    const job = await runToEnd(service, "u1", id);

    expect(prisma.list.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", title: { in: ["To rewatch"] } },
      select: { title: true },
    });
    expect(job.plan!.lists).toBeUndefined();
  });

  it("keeps an episode watch date null when the export does not provide one", async () => {
    const { prisma, tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "e1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({
        episodesCsv: UNDATED_EPISODES_CSV,
        showsCsv: SHOWS_CSV,
      }),
    );
    await runToEnd(service, "u1", analyze.id);

    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:100"],
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(prisma.episodeWatch.createMany).toHaveBeenCalledWith({
      data: [{ userId: "u1", episodeId: "e1", watchedAt: null }],
    });
  });

  it("caps an absurd rewatch count instead of allocating one row per watch", async () => {
    const { prisma, tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "e1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({
        episodesCsv: UNDATED_EPISODES_CSV,
        showsCsv: SHOWS_CSV,
        rewatchedCsv: ["episode_id,cpt", "900,50000000"].join("\n"),
      }),
    );
    await runToEnd(service, "u1", analyze.id);

    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:100"],
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    const [{ data }] = prisma.episodeWatch.createMany.mock.calls[0] as [
      { data: unknown[] },
    ];
    expect(data).toHaveLength(100);
  });

  it("commit applies a manual override for an unresolved movie", async () => {
    const { mediaItemService, service } = makeService(); // tmdb.search → [] (all unresolved)

    const recordsCsv = [
      "type,entity_type,movie_name,release_date",
      "towatch,movie,Later Film,2021-01-01 00:00:00",
    ].join("\n");
    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({
        episodesCsv: EMPTY_EPISODES,
        showsCsv: EMPTY_SHOWS,
        recordsCsv,
      }),
    );
    await runToEnd(service, "u1", analyze.id);

    const key = "movie:later film:2021";
    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: [key],
      overrides: { [key]: { source: "TMDB", sourceId: "m2", type: "MOVIE" } },
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(mediaItemService.upsertFromSource).toHaveBeenCalledWith(
      "TMDB",
      "m2",
      "MOVIE",
    );
    const films = job.report!.tiles.find((t) => t.id === "movies");
    expect(films!.value).toBe(0);
    expect(films!.watchlistCount).toBe(1);
  });

  // Overwrite used to empty the whole library before the first write: one
  // failing title, or a restart, left it amputated of every title not yet
  // rewritten (audit 2026-11-17, BUG-04).
  it("commit with overwrite replaces each title just before writing it, and the rest once all are in", async () => {
    const { prisma, tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "e1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    await runToEnd(service, "u1", analyze.id);

    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:100"],
      overwrite: true,
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(job.report!.overwrite).toBe(true);
    expect(prisma.mediaEntry.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", mediaItemId: "media-100" },
    });
    expect(prisma.episodeWatch.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: "u1",
        episode: { season: { mediaItemId: "media-100" } },
      },
    });
    // Its old row goes before its new one is written.
    expect(
      prisma.mediaEntry.deleteMany.mock.invocationCallOrder[0],
    ).toBeLessThan(prisma.mediaEntry.upsert.mock.invocationCallOrder[0]);
    expect(prisma.mediaEntry.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: "u1", mediaItemId: { notIn: ["media-100"] } },
    });
    expect(prisma.episodeWatch.deleteMany).toHaveBeenLastCalledWith({
      where: {
        userId: "u1",
        episode: { season: { mediaItemId: { notIn: ["media-100"] } } },
      },
    });
  });

  it("commit with overwrite that fails on a title leaves the titles not yet rewritten alone", async () => {
    const { prisma, tmdb, mediaItemService, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "e1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    await runToEnd(service, "u1", analyze.id);
    mediaItemService.upsertFromSource.mockRejectedValue(new Error("TMDB down"));

    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:100"],
      overwrite: true,
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("failed");
    expect(prisma.mediaEntry.deleteMany).not.toHaveBeenCalled();
    expect(prisma.episodeWatch.deleteMany).not.toHaveBeenCalled();
  });

  it("commit with overwrite that writes no title leaves the library alone", async () => {
    const { prisma, service } = makeService();
    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    await runToEnd(service, "u1", analyze.id);

    // Selected, but nothing of it resolves to a work: nothing gets written.
    const commit = service.commit("u1", "tvtime", analyze.id, {
      include: ["tvdb:unknown"],
      overwrite: true,
    });
    const job = await runToEnd(service, "u1", commit.id);

    expect(job.status).toBe("completed");
    expect(prisma.mediaEntry.deleteMany).not.toHaveBeenCalled();
    expect(prisma.episodeWatch.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses an overwrite with nothing selected, which would only empty the library", async () => {
    const { prisma, tmdb, service } = makeService();
    tmdb.findSeriesSummaryByTvdbId.mockResolvedValue({
      source: "TMDB",
      sourceId: "500",
      type: "SERIES",
      title: "My Show",
      year: 2024,
      coverUrl: null,
    });
    prisma.season.findMany.mockResolvedValue([
      { number: 1, episodes: [{ id: "e1", number: 1 }] },
    ]);
    prisma.mediaExternalId.findUnique.mockResolvedValue({
      mediaItemId: "media-100",
    });

    const analyze = await service.startAnalyze(
      "u1",
      "tvtime",
      analyzeDto({ episodesCsv: EPISODES_CSV, showsCsv: SHOWS_CSV }),
    );
    await runToEnd(service, "u1", analyze.id);

    expect(() =>
      service.commit("u1", "tvtime", analyze.id, {
        include: [],
        overwrite: true,
      }),
    ).toThrow(expect.objectContaining({ code: ErrorCode.ValidationFailed }));
  });

  it("rejects an archive missing a required file", async () => {
    const { service } = makeService();
    // No user_tv_show_data.csv → required file absent.
    await expect(
      service.startAnalyze(
        "u1",
        "tvtime",
        analyzeDto({ episodesCsv: EPISODES_CSV }),
      ),
    ).rejects.toThrow(/user_tv_show_data\.csv/);
  });
});

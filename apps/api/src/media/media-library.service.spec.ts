import { ErrorCode } from "@loomkeep/shared/catalog";
import { MediaType } from "@loomkeep/shared/enums";
import { HttpStatus } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "../gamification/achievements/registry";
import type { PrismaService } from "../prisma/prisma.service";
import type { ReviewService } from "../reviews/review.service";
import type { ActivityService } from "../social/activity.service";
import { mediaFacade, mediaServices } from "../test-utils/media-services";
import { stubAchievements, stubEvents, stubXp } from "../test-utils/stubs";
import { AgeGateService } from "../users/age-gate.service";
import { compareMediaEntries } from "./media-entries.util";
import type { MediaItemService } from "./media-item.service";

// Its own spec covers what it computes, and the rewatch e2e what it writes.
vi.mock("./series-state.writer", () => ({
  changeSeriesState: vi.fn().mockResolvedValue(true),
}));

function makeRow(overrides: Partial<Record<string, unknown>> = {}) {
  const id = (overrides.id as string) ?? "entry-1";
  return {
    id,
    userId: "user-1",
    mediaItemId: `media-${id}`,
    status: overrides.status ?? "PLANNED",
    rating: overrides.rating ?? null,
    notes: null,
    favorite: overrides.favorite ?? false,
    startedAt: null,
    finishedAt: overrides.finishedAt ?? null,
    ownershipStatus: "NONE",
    loans: [],
    ownershipSource: null,
    watchedEpisodes: overrides.watchedEpisodes ?? 0,
    rewatchStartedAt: null,
    createdAt: overrides.createdAt ?? new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: overrides.updatedAt ?? new Date("2026-01-01T00:00:00.000Z"),
    mediaItem: {
      id: `media-${id}`,
      type: overrides.type ?? "MOVIE",
      title: overrides.title ?? "Arrival",
      coverUrl: null,
      canonicalSource: "TMDB",
      status: overrides.airingStatus ?? "Ended",
      episodeCount: overrides.episodeCount ?? 0,
      externalIds: [{ source: "TMDB", externalId: `tmdb-${id}` }],
    },
    replays: overrides.replays ?? [],
    rewatches: overrides.rewatches ?? [],
  };
}

/** A viewing as the progress query reads it. */
const watchOf = <T extends { episodeId: string }>(watch: T) => ({
  watchedAt: null as Date | null,
  ...watch,
  episode: { season: { mediaItemId: "media-1", number: 1 } },
});

describe("MediaLibraryService — finishedAt sync (comment-masking gate)", () => {
  it("sets finishedAt when a movie's status is patched to COMPLETED", async () => {
    const entryRow = makeRow({ id: "e1", type: "MOVIE", status: "PLANNED" });

    const findUnique = vi
      .fn()
      // assertEntryOwnership
      .mockResolvedValueOnce({
        id: "e1",
        userId: "user-1",
        status: "PLANNED",
        favorite: false,
      })
      // syncFinishedAt's lookup, post-write
      .mockResolvedValueOnce({ status: "COMPLETED", finishedAt: null });
    const update = vi
      .fn()
      // the main entry write
      .mockResolvedValueOnce({ ...entryRow, status: "COMPLETED" })
      // syncFinishedAt's finishedAt-only write
      .mockResolvedValueOnce({});

    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, update },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as ReviewService;
    const activity = { emit: vi.fn() } as unknown as ActivityService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      reviews,
      activity,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    const result = await service.updateEntry("user-1", "e1", {
      status: "COMPLETED",
    });

    expect(result.finishedAt).not.toBeNull();
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ data: { finishedAt: expect.any(Date) } }),
    );
  });

  it("does not override finishedAt when the caller sets it explicitly", async () => {
    const entryRow = makeRow({ id: "e1", type: "MOVIE", status: "PLANNED" });
    const explicit = "2026-01-15T00:00:00.000Z";

    const findUnique = vi.fn().mockResolvedValueOnce({
      id: "e1",
      userId: "user-1",
      status: "PLANNED",
      favorite: false,
    });
    const update = vi.fn().mockResolvedValueOnce({
      ...entryRow,
      status: "COMPLETED",
      finishedAt: new Date(explicit),
    });

    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, update },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as ReviewService;
    const activity = { emit: vi.fn() } as unknown as ActivityService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      reviews,
      activity,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    const result = await service.updateEntry("user-1", "e1", {
      status: "COMPLETED",
      finishedAt: explicit,
    });

    expect(result.finishedAt).toBe(explicit);
    // Only the main write happens — no extra syncFinishedAt write.
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("sets finishedAt once the last episode of a series is watched", async () => {
    const episode = {
      id: "ep2",
      airDate: null as Date | null,
      season: { mediaItemId: "media-1", mediaItem: { type: "SERIES" } },
    };

    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      episode: {
        findUnique: vi.fn().mockResolvedValue(episode),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "ep1",
            number: 1,
            airDate: null,
            season: { number: 1, mediaItemId: "media-1" },
            watches: [],
          },
          {
            id: "ep2",
            number: 2,
            airDate: null,
            season: { number: 1, mediaItemId: "media-1" },
            watches: [],
          },
        ]),
      },
      // watchEpisode's replay check runs in a transaction: nothing logged yet.
      $transaction: vi.fn((write: (tx: unknown) => unknown) => write(prisma)),
      $executeRaw: vi.fn(),
      episodeWatch: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: "w1",
          episodeId: "ep2",
          watchedAt: new Date(),
        }),
        findMany: vi
          .fn()
          .mockResolvedValue([
            watchOf({ episodeId: "ep1" }),
            watchOf({ episodeId: "ep2" }),
          ]),
      },
      // syncSeasonAndSeriesXp's own lookup — no seasons found is enough to
      // short-circuit it for this test, which isn't exercising completion.
      season: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ status: "WATCHING", finishedAt: null }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const activity = { emit: vi.fn() } as unknown as ActivityService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      activity,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.watchEpisode("user-1", "ep2", {});

    expect(prisma.mediaEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { finishedAt: expect.any(Date) } }),
    );
    expect(activity.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: "PROGRESS", targetId: "media-1" }),
    );
  });
});

describe("MediaLibraryService.unwatchSeason", () => {
  it("clears every watch for the season's episodes and re-syncs finishedAt", async () => {
    const seasonEpisodes = [{ id: "ep1" }, { id: "ep2" }];
    const progressEpisodes = [
      {
        id: "ep1",
        number: 1,
        airDate: null,
        season: { number: 1, mediaItemId: "media-1" },
      },
      {
        id: "ep2",
        number: 2,
        airDate: null,
        season: { number: 1, mediaItemId: "media-1" },
      },
    ];

    const deleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      season: {
        findUnique: vi.fn().mockResolvedValue({
          mediaItemId: "media-1",
          mediaItem: { type: "SERIES" },
        }),
        // syncSeasonAndSeriesXp's own lookup — no seasons found is enough to
        // short-circuit it for this test, which isn't exercising completion.
        findMany: vi.fn().mockResolvedValue([]),
      },
      episode: {
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi
          .fn()
          // unwatchSeason's own lookup (season's episode ids)
          .mockImplementationOnce(() => Promise.resolve(seasonEpisodes))
          // computeProgress, via syncFinishedAt
          .mockImplementationOnce(() => Promise.resolve(progressEpisodes)),
      },
      episodeWatch: {
        deleteMany,
        findMany: vi.fn().mockResolvedValue([]), // nothing left watched
      },
      mediaEntry: {
        findUnique: vi.fn().mockResolvedValue({
          status: "COMPLETED",
          finishedAt: new Date(),
          rewatches: [],
        }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;

    const activity = { emit: vi.fn() } as unknown as ActivityService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      activity,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.unwatchSeason("user-1", "season-1");

    expect(deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", episodeId: { in: ["ep1", "ep2"] } },
    });
    // The entry was COMPLETED with finishedAt set, but progress is now 0/2
    // watched, so syncFinishedAt should clear it back to null.
    expect(prisma.mediaEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { finishedAt: null } }),
    );
  });

  it("returns the viewings it removed, with their dates, so they can be restored", async () => {
    const watchedAt = new Date("2026-03-01T20:00:00.000Z");
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      season: {
        findUnique: vi.fn().mockResolvedValue({
          mediaItemId: "media-1",
          mediaItem: { type: "SERIES" },
        }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      episode: {
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: "ep1", season: { number: 1, mediaItemId: "media-1" } },
          ]),
      },
      episodeWatch: {
        deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            { id: "w1", episodeId: "ep1", watchedAt },
            { id: "w2", episodeId: "ep1", watchedAt: null },
          ])
          .mockResolvedValue([]),
      },
      mediaEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ status: "WATCHING", rewatches: [] }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(service.unwatchSeason("user-1", "season-1")).resolves.toEqual({
      removed: [
        { episodeId: "ep1", watchedAt: watchedAt.toISOString() },
        { episodeId: "ep1", watchedAt: null },
      ],
    });
  });

  it("returns the one viewing unwatching an episode removed", async () => {
    const watchedAt = new Date("2026-03-01T20:00:00.000Z");
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      season: { findMany: vi.fn().mockResolvedValue([]) },
      episode: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      episodeWatch: {
        findFirst: vi.fn().mockResolvedValue({
          id: "w1",
          episodeId: "ep1",
          watchedAt,
          episode: {
            seasonId: "season-1",
            season: { mediaItemId: "media-1", mediaItem: { type: "SERIES" } },
          },
        }),
        delete: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
      },
      mediaEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ status: "WATCHING", rewatches: [] }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(service.unwatchEpisode("user-1", "ep1")).resolves.toEqual({
      removed: [{ episodeId: "ep1", watchedAt: watchedAt.toISOString() }],
    });
  });

  it("throws when the season doesn't exist", async () => {
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      season: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(service.unwatchSeason("user-1", "missing")).rejects.toThrow(
      "Season not found",
    );
  });
});

describe("MediaLibraryService.deleteEntry", () => {
  it("wipes watches, reviews, and comments for the removed work, not just the entry row", async () => {
    const seasons = [
      { id: "s1", episodes: [{ id: "e1" }, { id: "e2" }] },
      { id: "s2", episodes: [{ id: "e3" }] },
    ];
    const episodeWatchDeleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const reviewDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const commentUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const mediaEntryDelete = vi.fn().mockResolvedValue({});

    const prisma = {
      mediaEntry: {
        findUnique: vi.fn().mockResolvedValue({
          id: "entry-1",
          userId: "user-1",
          mediaItemId: "media-1",
        }),
        delete: mediaEntryDelete,
      },
      season: { findMany: vi.fn().mockResolvedValue(seasons) },
      episodeWatch: {
        // Loaded before the transaction (see deleteEntry) so revokeBySource
        // has ids to work with — same rows the transaction below deletes.
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: "w1" }, { id: "w2" }, { id: "w3" }]),
        deleteMany: episodeWatchDeleteMany,
      },
      review: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: reviewDeleteMany,
      },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
      comment: { updateMany: commentUpdateMany },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.deleteEntry("user-1", "entry-1");

    const allTargetIds = ["media-1", "s1", "s2", "e1", "e2", "e3"];
    const allTargetTypes = ["MEDIA", "SEASON", "EPISODE"];

    expect(episodeWatchDeleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", episodeId: { in: ["e1", "e2", "e3"] } },
    });
    expect(reviewDeleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        targetType: { in: allTargetTypes },
        targetId: { in: allTargetIds },
      },
    });
    expect(commentUpdateMany).toHaveBeenCalledWith({
      where: {
        authorId: "user-1",
        targetType: { in: allTargetTypes },
        targetId: { in: allTargetIds },
        deletedAt: null,
      },
      data: { text: null, deletedAt: expect.any(Date) },
    });
    expect(mediaEntryDelete).toHaveBeenCalledWith({
      where: { id: "entry-1" },
    });
  });

  it("still works for a movie entry with no seasons/episodes, and revokes its rewatches' XP", async () => {
    const xp = stubXp();
    const prisma = {
      mediaEntry: {
        findUnique: vi.fn().mockResolvedValue({
          id: "entry-2",
          userId: "user-1",
          mediaItemId: "media-2",
        }),
        delete: vi.fn().mockResolvedValue({}),
      },
      season: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      review: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      // Cascades with the entry, so its MOVIE_REPLAYED XP is revoked by id.
      movieReplay: {
        findMany: vi.fn().mockResolvedValue([{ id: "r1" }, { id: "r2" }]),
      },
      comment: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(
      service.deleteEntry("user-1", "entry-2"),
    ).resolves.toBeUndefined();
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "MovieReplay", [
      "r1",
      "r2",
    ]);
  });
});

describe("MediaLibraryService — XP wiring", () => {
  function entryRow(overrides: Partial<Record<string, unknown>> = {}) {
    return {
      id: "entry-1",
      mediaItemId: "media-1",
      status: overrides.status ?? "PLANNED",
      notes: null,
      favorite: false,
      loans: [],
      startedAt: null,
      finishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      mediaItem: {
        id: "media-1",
        type: overrides.type ?? "MOVIE",
        title: "Arrival",
        coverUrl: null,
        canonicalSource: "TMDB",
        status: "Ended",
        externalIds: [],
      },
      replays: [],
      rewatches: [],
      ...overrides,
    };
  }

  it("adopts the row a concurrent add created instead of failing on the unique key", async () => {
    const findUnique = vi.fn().mockResolvedValueOnce(null); // before: null -> creation
    const upsert = vi
      .fn()
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
        }),
      )
      .mockResolvedValue(entryRow({ status: "COMPLETED", type: "MOVIE" }));
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, upsert, count },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();
    const events = stubEvents();

    const service = mediaFacade(
      prisma,
      {
        upsertFromSource: vi
          .fn()
          .mockResolvedValue({ id: "media-1", type: "MOVIE" }),
      } as unknown as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      events,
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.upsertEntry("user-1", {
      source: "TMDB",
      sourceId: "1",
      type: "MOVIE",
      status: "COMPLETED",
    } as never);

    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it("refuses to track an 18+ title for an account without adult content", async () => {
    const upsert = vi.fn();
    const prisma = {
      mediaEntry: { findUnique: vi.fn(), upsert },
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {
        upsertFromSource: vi
          .fn()
          .mockResolvedValue({ id: "media-1", type: "MOVIE", isAdult: true }),
      } as unknown as MediaItemService,
      new AgeGateService({
        user: {
          findUnique: vi.fn().mockResolvedValue({
            allowAdultContent: false,
            birthDate: null,
          }),
        },
      } as unknown as PrismaService),
      {} as ReviewService,
      {} as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(
      service.upsertEntry("user-1", {
        source: "TMDB",
        sourceId: "1",
        type: "MOVIE",
        status: "PLANNED",
      } as never),
    ).rejects.toMatchObject({ code: ErrorCode.UserAdultContentDisabled });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("awards WORK_ADDED + DOMAIN_STARTED only on true first creation, and MOVIE_WATCHED on the COMPLETED transition", async () => {
    const findUnique = vi.fn().mockResolvedValueOnce(null); // before: null -> creation
    const upsert = vi
      .fn()
      .mockResolvedValue(entryRow({ status: "COMPLETED", type: "MOVIE" }));
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, upsert, count },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();
    const events = stubEvents();

    const service = mediaFacade(
      prisma,
      {
        upsertFromSource: vi
          .fn()
          .mockResolvedValue({ id: "media-1", type: "MOVIE" }),
      } as unknown as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      events,
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.upsertEntry("user-1", {
      source: "TMDB",
      sourceId: "1",
      type: "MOVIE",
      status: "COMPLETED",
    } as never);

    expect(xp.award).toHaveBeenCalledWith("user-1", "WORK_ADDED", "entry-1");
    expect(xp.award).toHaveBeenCalledWith("user-1", "DOMAIN_STARTED", "MEDIA");
    expect(xp.award).toHaveBeenCalledWith("user-1", "MOVIE_WATCHED", "entry-1");
    expect(achievements.evaluate).toHaveBeenCalledWith(
      "user-1",
      ACHIEVEMENT_KEYS_BY_XP_REASON.MOVIE_WATCHED,
    );
    expect(events.emitToUser).toHaveBeenCalledWith(
      "user-1",
      "onboarding-updated",
    );
  });

  it("awards MOVIE_WATCHED and evaluates achievements on updateEntry's COMPLETED transition", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      userId: "user-1",
      status: "PLANNED",
      favorite: false,
    });
    const update = vi
      .fn()
      .mockResolvedValue(entryRow({ status: "COMPLETED", type: "MOVIE" }));
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, update },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.updateEntry("user-1", "entry-1", {
      status: "COMPLETED",
      finishedAt: "2026-08-01T00:00:00.000Z",
    } as never);

    expect(xp.award).toHaveBeenCalledWith("user-1", "MOVIE_WATCHED", "entry-1");
    expect(achievements.evaluate).toHaveBeenCalledWith(
      "user-1",
      ACHIEVEMENT_KEYS_BY_XP_REASON.MOVIE_WATCHED,
    );
  });

  it("takes MOVIE_WATCHED back as soon as a film is no longer marked seen", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      userId: "user-1",
      status: "COMPLETED",
      favorite: false,
    });
    const update = vi
      .fn()
      .mockResolvedValue(entryRow({ status: "PLANNED", type: "MOVIE" }));
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, update },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.updateEntry("user-1", "entry-1", {
      status: "PLANNED",
    } as never);

    expect(xp.award).not.toHaveBeenCalled();
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "MediaEntry",
      ["entry-1"],
    );
  });

  it("does not award WORK_ADDED/DOMAIN_STARTED on an update (before !== null)", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce({ status: "PLANNED", favorite: false })
      .mockResolvedValueOnce({ status: "PLANNED", finishedAt: null });
    const upsert = vi.fn().mockResolvedValue(entryRow({ status: "PLANNED" }));
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: { findUnique, upsert, count: vi.fn() },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();

    const service = mediaFacade(
      prisma,
      {
        upsertFromSource: vi
          .fn()
          .mockResolvedValue({ id: "media-1", type: "MOVIE" }),
      } as unknown as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.upsertEntry("user-1", {
      source: "TMDB",
      sourceId: "1",
      type: "MOVIE",
      status: "PLANNED",
    } as never);

    expect(xp.award).not.toHaveBeenCalledWith(
      "user-1",
      "WORK_ADDED",
      expect.anything(),
    );
    expect(xp.award).not.toHaveBeenCalledWith(
      "user-1",
      "DOMAIN_STARTED",
      expect.anything(),
    );
  });

  it("awards MOVIE_REPLAYED on addReplay and revokes it on deleteReplay", async () => {
    const prisma = {
      mediaEntry: {
        findUnique: vi.fn().mockResolvedValue({
          ...entryRow({ status: "COMPLETED" }),
          userId: "user-1",
        }),
      },
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      movieReplay: {
        create: vi.fn().mockResolvedValue({ id: "replay-1" }),
        findUnique: vi.fn().mockResolvedValue({
          id: "replay-1",
          mediaEntry: { userId: "user-1" },
        }),
        delete: vi.fn().mockResolvedValue({}),
      },
      seriesRewatch: { findUnique: vi.fn().mockResolvedValue(null) },
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.addReplay("user-1", "entry-1", {} as never);
    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "MOVIE_REPLAYED",
      "replay-1",
    );

    expect(prisma.mediaEntry.findUnique).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ include: expect.any(Object) }),
    );

    await service.deleteReplay("user-1", "replay-1");
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "MovieReplay", [
      "replay-1",
    ]);
  });

  it("awards SEASON_COMPLETED once every aired episode of the season has been watched", async () => {
    const episode = {
      id: "ep2",
      seasonId: "season-1",
      airDate: null as Date | null,
      season: { mediaItemId: "media-1", mediaItem: { type: "SERIES" } },
    };
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      episode: {
        findUnique: vi.fn().mockResolvedValue(episode),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "ep1",
            number: 1,
            airDate: null,
            season: { number: 1, mediaItemId: "media-1" },
            watches: [],
          },
          {
            id: "ep2",
            number: 2,
            airDate: null,
            season: { number: 1, mediaItemId: "media-1" },
            watches: [],
          },
        ]),
        count: vi.fn().mockResolvedValue(2),
      },
      // watchEpisode's replay check runs in a transaction: nothing logged yet.
      $transaction: vi.fn((write: (tx: unknown) => unknown) => write(prisma)),
      $executeRaw: vi.fn(),
      episodeWatch: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: "w1",
          episodeId: "ep2",
          watchedAt: new Date(),
        }),
        findMany: vi
          .fn()
          .mockResolvedValue([
            watchOf({ episodeId: "ep1" }),
            watchOf({ episodeId: "ep2" }),
          ]),
      },
      season: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: "season-1", mediaItemId: "media-1", number: 1 },
          ]),
        findUnique: vi.fn().mockResolvedValue({
          number: 1,
          episodes: [
            { id: "ep1", airDate: null },
            { id: "ep2", airDate: null },
          ],
        }),
      },
      mediaEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ status: "WATCHING", finishedAt: null }),
        findMany: vi.fn().mockResolvedValue([]), // no matching entry -> no SERIES_COMPLETED check
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const achievements = stubAchievements();

    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      achievements,
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await service.watchEpisode("user-1", "ep2", {} as never);

    // Paid by its episodes: a two-episode season gets the floor.
    expect(xp.award).toHaveBeenCalledWith(
      "user-1",
      "SEASON_COMPLETED",
      "season-1",
      10,
    );
    expect(achievements.evaluate).toHaveBeenCalledWith(
      "user-1",
      ACHIEVEMENT_KEYS_BY_XP_REASON.EPISODE_WATCHED,
    );
  });
});

describe("MediaLibraryService — watch endpoints require a tracked entry", () => {
  const episode = {
    id: "ep1",
    seasonId: "season-1",
    number: 1,
    airDate: null as Date | null,
    season: {
      number: 1,
      mediaItemId: "media-1",
      mediaItem: { type: "SERIES" },
    },
  };

  // Everything the media side needs exists in cache; only the caller's
  // MediaEntry is missing, which is exactly the drive-by case.
  function makeUntrackedService() {
    const prisma = {
      episode: {
        findUnique: vi.fn().mockResolvedValue(episode),
        findMany: vi.fn().mockResolvedValue([episode]),
      },
      season: {
        findUnique: vi.fn().mockResolvedValue({
          mediaItemId: "media-1",
          mediaItem: { type: "SERIES" },
        }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      episodeWatch: {
        create: vi.fn(),
        createMany: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
        findFirst: vi.fn().mockResolvedValue({ id: "watch-1", episode }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      mediaEntry: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
    } as unknown as PrismaService;
    const xp = stubXp();
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      xp,
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );
    return { service, prisma, xp };
  }

  async function expectForbidden(promise: Promise<unknown>) {
    const error: unknown = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).code).toBe(ErrorCode.LibraryEntryForbidden);
    expect((error as AppException).getStatus()).toBe(HttpStatus.FORBIDDEN);
  }

  it("refuses watchEpisode on a media the caller doesn't track", async () => {
    const { service, prisma, xp } = makeUntrackedService();

    await expectForbidden(service.watchEpisode("intruder", "ep1", {}));

    expect(prisma.episodeWatch.create).not.toHaveBeenCalled();
    expect(xp.award).not.toHaveBeenCalled();
  });

  it("refuses watchSeason on a media the caller doesn't track", async () => {
    const { service, prisma, xp } = makeUntrackedService();

    await expectForbidden(service.watchSeason("intruder", "season-1"));

    expect(prisma.episodeWatch.createMany).not.toHaveBeenCalled();
    expect(xp.awardMany).not.toHaveBeenCalled();
  });

  it("refuses watchThrough on a media the caller doesn't track", async () => {
    const { service, prisma, xp } = makeUntrackedService();

    await expectForbidden(service.watchThrough("intruder", "ep1"));

    expect(prisma.episodeWatch.createMany).not.toHaveBeenCalled();
    expect(xp.awardMany).not.toHaveBeenCalled();
  });

  it("refuses unwatchEpisode on a media the caller doesn't track", async () => {
    const { service, prisma } = makeUntrackedService();

    await expectForbidden(service.unwatchEpisode("intruder", "ep1"));

    expect(prisma.episodeWatch.delete).not.toHaveBeenCalled();
  });

  it("refuses unwatchSeason on a media the caller doesn't track", async () => {
    const { service, prisma } = makeUntrackedService();

    await expectForbidden(service.unwatchSeason("intruder", "season-1"));

    expect(prisma.episodeWatch.deleteMany).not.toHaveBeenCalled();
  });
});

describe("MediaLibraryService — bulk episode watches", () => {
  const OLD = new Date("2024-03-03T00:00:00.000Z");
  const row = (id: string, airDate: Date | null = OLD) => ({
    id,
    airDate,
    seasonId: "season-1",
    watches: [],
    season: { mediaItemId: "media-1", mediaItem: { type: "SERIES" } },
  });

  function makeService({
    episodes,
    watches = [],
    tracked = true,
  }: {
    episodes: ReturnType<typeof row>[];
    watches?: {
      id: string;
      userId?: string;
      episodeId: string;
      watchedAt: Date | null;
    }[];
    tracked?: boolean;
  }) {
    const created = vi.fn(({ data }: { data: { episodeId: string }[] }) =>
      Promise.resolve(
        data.map((d, i) => ({ id: `new-${i}`, episodeId: d.episodeId })),
      ),
    );
    const prisma = {
      seriesRewatch: { findMany: vi.fn().mockResolvedValue([]) },
      episode: {
        findMany: vi.fn().mockResolvedValue(episodes),
        count: vi.fn().mockResolvedValue(1),
      },
      season: { findMany: vi.fn().mockResolvedValue([]) },
      episodeWatch: {
        findMany: vi.fn().mockResolvedValue(watches.map(watchOf)),
        createManyAndReturn: created,
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      mediaEntry: {
        findUnique: vi
          .fn()
          .mockResolvedValue(tracked ? { id: "e", rewatches: [] } : null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;
    const xp = stubXp();
    const activity = { emit: vi.fn() };
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      activity as unknown as ActivityService,
      xp,
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );
    return { service, prisma, xp, activity, created };
  }

  it("watch skips what's watched or not aired, one XP batch and no per-episode activity", async () => {
    const future = new Date(Date.now() + 86_400_000);
    const { service, xp, activity, created } = makeService({
      episodes: [row("a"), row("b"), row("c", future)],
      watches: [{ id: "w1", episodeId: "a", watchedAt: OLD }],
    });

    const result = await service.batchEpisodeWatches("user-1", "watch", [
      "a",
      "b",
      "c",
    ]);

    expect(result).toEqual({
      created: [{ id: "new-0", episodeId: "b" }],
      removed: [],
    });
    expect(created.mock.calls[0][0].data).toEqual([
      { userId: "user-1", episodeId: "b" },
    ]);
    expect(xp.awardMany).toHaveBeenCalledTimes(1);
    expect(activity.emit).not.toHaveBeenCalled();
  });

  it("rewatch only adds a viewing to what's watched", async () => {
    const { service, created } = makeService({
      episodes: [row("a"), row("b")],
      watches: [{ id: "w1", episodeId: "a", watchedAt: OLD }],
    });

    await service.batchEpisodeWatches("user-1", "rewatch", ["a", "b"]);

    expect(created.mock.calls[0][0].data).toEqual([
      { userId: "user-1", episodeId: "a" },
    ]);
  });

  it("unwatch removes every viewing, revokes their XP and returns their dates", async () => {
    const { service, prisma, xp } = makeService({
      episodes: [row("a")],
      watches: [
        { id: "w1", episodeId: "a", watchedAt: OLD },
        { id: "w2", episodeId: "a", watchedAt: null },
      ],
    });

    const result = await service.batchEpisodeWatches("user-1", "unwatch", [
      "a",
    ]);

    expect(result.removed).toEqual([
      { episodeId: "a", watchedAt: OLD.toISOString() },
      { episodeId: "a", watchedAt: null },
    ]);
    expect(prisma.episodeWatch.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["w1", "w2"] } },
    });
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "EpisodeWatch", [
      "w1",
      "w2",
    ]);
  });

  it("refuses more episodes than the limit", async () => {
    const { service } = makeService({ episodes: [] });
    const ids = Array.from({ length: 501 }, (_, i) => `e${i}`);

    await expect(
      service.batchEpisodeWatches("user-1", "watch", ids),
    ).rejects.toMatchObject({ response: ErrorCode.LibraryWatchBatchTooLarge });
  });

  it("refuses episodes of a work the caller doesn't track", async () => {
    const { service, created } = makeService({
      episodes: [row("a")],
      tracked: false,
    });

    await expect(
      service.batchEpisodeWatches("intruder", "watch", ["a"]),
    ).rejects.toThrow(AppException);
    expect(created).not.toHaveBeenCalled();
  });

  it("undo refuses someone else's viewing", async () => {
    const { service, prisma } = makeService({
      episodes: [row("a")],
      watches: [{ id: "w1", userId: "other", episodeId: "a", watchedAt: OLD }],
    });

    await expect(
      service.undoEpisodeWatches("user-1", { deleteWatchIds: ["w1"] }),
    ).rejects.toThrow(AppException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("undo restores viewings with their dates, an unknown one staying unknown", async () => {
    const { service, created, xp } = makeService({ episodes: [row("a")] });

    await service.undoEpisodeWatches("user-1", {
      restore: [
        { episodeId: "a", watchedAt: OLD.toISOString() },
        { episodeId: "a", watchedAt: null },
      ],
    });

    expect(created.mock.calls[0][0].data).toEqual([
      { userId: "user-1", episodeId: "a", watchedAt: OLD },
      { userId: "user-1", episodeId: "a", watchedAt: null },
    ]);
    expect(xp.awardMany).toHaveBeenCalledTimes(1);
  });
});

describe("MediaBrowseService.getPile", () => {
  function makePileService() {
    const rows = [
      makeRow({ id: "arrival", type: "MOVIE", status: "PLANNED" }),
      makeRow({
        id: "severance",
        type: "SERIES",
        status: "WATCHING",
        title: "Severance",
        watchedEpisodes: 1,
        episodeCount: 3,
      }),
      makeRow({
        id: "dune",
        type: "MOVIE",
        status: "COMPLETED",
        title: "Dune",
      }),
    ];
    const runtimes: Record<string, number | null> = {
      "media-arrival": null,
      "media-severance": 45,
      "media-dune": 155,
    };
    const findMany = vi.fn(
      (args: {
        where: { id?: { in: string[] }; mediaItem?: unknown };
        select: object;
      }) => {
        if (!args.where.id) return Promise.resolve(rows);
        return Promise.resolve(
          rows
            .filter((r) => args.where.id!.in.includes(r.id))
            .map((r) => ({
              mediaItemId: r.mediaItemId,
              mediaItem: {
                type: r.mediaItem.type,
                runtimeMin: runtimes[r.mediaItemId],
              },
            })),
        );
      },
    );
    const episodeFindMany = vi
      .fn()
      // announcedEpisodes
      .mockResolvedValueOnce([])
      .mockResolvedValue([
        { runtimeMin: 50, season: { mediaItemId: "media-severance" } },
        { runtimeMin: null, season: { mediaItemId: "media-severance" } },
      ]);
    const prisma = {
      mediaEntry: { findMany },
      episode: { findMany: episodeFindMany },
      userPreferences: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ watchRegion: null, watchProviderIds: [8, 337] }),
      },
      $queryRaw: vi.fn().mockResolvedValue([
        {
          mediaItemId: "media-severance",
          total: 3n,
          watched: 1n,
          lastWatchedAt: null,
        },
      ]),
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      {} as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );
    return { service, episodeFindMany, findMany };
  }

  it("adds planned titles in full and the unwatched episodes of what's in progress", async () => {
    const { service, episodeFindMany } = makePileService();

    const pile = await service.getPile("user-1", {});

    // Arrival: no known length, so the 110-minute film default (estimated).
    // Severance: 50 + the title's 45-minute average. Dune is finished.
    expect(pile).toEqual({
      unit: "MINUTES",
      amount: 205,
      entries: 2,
      counted: 2,
      estimated: true,
    });
    const [, [query]] = episodeFindMany.mock.calls;
    expect(query.where.season).toEqual({
      number: { not: 0 },
      mediaItemId: { in: ["media-severance"] },
    });
    expect(query.where.watches).toEqual({ none: { userId: "user-1" } });
  });

  it("only counts what the list shows under the same filters", async () => {
    const { service } = makePileService();

    const pile = await service.getPile("user-1", { q: "arri" });

    expect(pile).toMatchObject({ amount: 110, entries: 1 });
  });

  it("keeps to the user's services, offered in the browser's country", async () => {
    const { service, findMany } = makePileService();

    await service.getPile("user-1", {
      types: [MediaType.SERIES],
      onMyServices: true,
      acceptLanguage: "fr-BE,fr;q=0.9",
    });

    const [[query]] = findMany.mock.calls;
    expect(query.where.mediaItem).toEqual({
      type: { in: [MediaType.SERIES] },
      streamingOffers: {
        some: { region: "BE", providerId: { in: [8, 337] } },
      },
    });
  });
});

describe("MediaLibraryService.bulkUpdate", () => {
  type OnePass = {
    markWatchedIfNew: (...args: unknown[]) => Promise<void>;
    syncFinishedAt: (...args: unknown[]) => Promise<Date | null>;
    publishFinishedSeasons: (...args: unknown[]) => Promise<void>;
  };

  function serviceWith(entries: object[], episodes: object[]) {
    const prisma = {
      mediaItem: {
        findUnique: vi.fn().mockResolvedValue(null),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "MOVIE" }),
      },
      mediaEntry: {
        findMany: vi
          .fn()
          // bulkTargetIds: the picks the user owns
          .mockResolvedValueOnce(
            entries.map((e) => ({ id: (e as { id: string }).id })),
          )
          // the targeted entries themselves
          .mockResolvedValueOnce(entries),
        // rewatchStartedAt
        findUnique: vi.fn().mockResolvedValue({ rewatchStartedAt: null }),
      },
      episode: {
        findMany: vi
          .fn()
          // announcedEpisodes
          .mockResolvedValueOnce([])
          .mockResolvedValue(episodes),
      },
      // watchedEpisodeIds: nothing watched yet
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const services = mediaServices(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      {} as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );
    const service = services.library;
    const updateEntry = vi
      .spyOn(service, "updateEntry")
      .mockResolvedValue({} as never);
    const watchSeason = vi.spyOn(services.episodes, "watchSeason");
    const episodeWatches = services.episodes as unknown as OnePass;
    const progress = services.progress as unknown as OnePass;
    const markWatched = vi
      .spyOn(episodeWatches, "markWatchedIfNew")
      .mockResolvedValue(undefined);
    const syncFinished = vi
      .spyOn(progress, "syncFinishedAt")
      .mockResolvedValue(null);
    const milestones = vi
      .spyOn(episodeWatches, "publishFinishedSeasons")
      .mockResolvedValue(undefined);
    return {
      service,
      updateEntry,
      watchSeason,
      markWatched,
      syncFinished,
      milestones,
    };
  }

  const entry = (
    id: string,
    type: string,
    status: string,
    watchedEpisodes = 0,
  ) => ({
    id,
    mediaItemId: `${id}-item`,
    status,
    watchedEpisodes,
    rewatchStartedAt: null,
    favorite: false,
    ownershipStatus: "NONE",
    loans: [],
    mediaItem: { id: `${id}-item`, type, status: null, episodeCount: 1 },
  });

  // Season by season, a long series cost a full watch-and-sync round per
  // season: a selection of them ran past the proxy's timeout (audit
  // 2026-11-14, PRF-02).
  it("completes a movie through its status, and a series in one pass over its aired episodes", async () => {
    const {
      service,
      updateEntry,
      watchSeason,
      markWatched,
      syncFinished,
      milestones,
    } = serviceWith(
      [entry("movie", "MOVIE", "PLANNED"), entry("show", "SERIES", "WATCHING")],
      [
        { id: "e1", airDate: new Date("2020-01-01T00:00:00Z") },
        { id: "e2", airDate: null },
        { id: "e3", airDate: new Date("2999-01-01T00:00:00Z") },
      ],
    );

    const result = await service.bulkUpdate("user-1", {
      ids: ["movie", "show"],
      status: "COMPLETED",
    });

    expect(updateEntry).toHaveBeenCalledWith("user-1", "movie", {
      status: "COMPLETED",
    });
    expect(watchSeason).not.toHaveBeenCalled();
    // One mark for every aired episode, the future one left out.
    expect(markWatched).toHaveBeenCalledOnce();
    expect(markWatched).toHaveBeenCalledWith("user-1", ["e1", "e2"], null);
    expect(syncFinished).toHaveBeenCalledOnce();
    expect(syncFinished).toHaveBeenCalledWith("user-1", "show-item", "SERIES");
    expect(milestones).toHaveBeenCalledWith(
      "user-1",
      "show-item",
      ["e1", "e2", "e3"],
      new Set(),
    );
    expect(result).toEqual({ updated: 2, skipped: 0, next: null });
  });

  it("passes over a movie not out yet, and completes the others", async () => {
    const upcoming = entry("soon", "MOVIE", "PLANNED");
    const { service, updateEntry } = serviceWith(
      [
        {
          ...upcoming,
          mediaItem: {
            ...upcoming.mediaItem,
            status: "Planned",
            movieReleaseDates: [],
          },
        },
        entry("movie", "MOVIE", "PLANNED"),
      ],
      [],
    );

    const result = await service.bulkUpdate("user-1", {
      ids: ["soon", "movie"],
      status: "COMPLETED",
    });

    expect(updateEntry).toHaveBeenCalledOnce();
    expect(updateEntry).toHaveBeenCalledWith("user-1", "movie", {
      status: "COMPLETED",
    });
    expect(result).toEqual({ updated: 1, skipped: 1, next: null });
  });

  it("skips a series with no regular episode", async () => {
    const { service, markWatched } = serviceWith(
      [entry("show", "SERIES", "WATCHING")],
      [],
    );

    const result = await service.bulkUpdate("user-1", {
      ids: ["show"],
      status: "COMPLETED",
    });

    expect(markWatched).not.toHaveBeenCalled();
    expect(result).toEqual({ updated: 0, skipped: 1, next: null });
  });

  it("leaves a series already caught up alone", async () => {
    const { service, markWatched } = serviceWith(
      [entry("show", "ANIME", "WATCHING", 1)],
      [{ id: "e1", airDate: null }],
    );

    const result = await service.bulkUpdate("user-1", {
      ids: ["show"],
      status: "COMPLETED",
    });

    expect(markWatched).not.toHaveBeenCalled();
    expect(result).toEqual({ updated: 0, skipped: 1, next: null });
  });

  it("puts back in progress a dropped series it completes", async () => {
    const { service, updateEntry, markWatched } = serviceWith(
      [entry("show", "SERIES", "DROPPED")],
      [{ id: "e1", airDate: null }],
    );

    await service.bulkUpdate("user-1", { ids: ["show"], status: "COMPLETED" });

    expect(updateEntry).toHaveBeenCalledWith("user-1", "show", {
      status: "WATCHING",
    });
    expect(markWatched).toHaveBeenCalledOnce();
  });

  it("rewatches the series caught up with alone, films passed over", async () => {
    const { service, updateEntry } = serviceWith(
      [
        entry("seen", "SERIES", "WATCHING", 1),
        entry("started", "ANIME", "WATCHING"),
        entry("dropped", "SERIES", "DROPPED", 1),
        entry("movie", "MOVIE", "COMPLETED"),
      ],
      [],
    );

    const result = await service.bulkUpdate("user-1", {
      ids: ["seen", "started", "dropped", "movie"],
      status: "REWATCHING",
    });

    expect(updateEntry).toHaveBeenCalledExactlyOnceWith("user-1", "seen", {
      status: "REWATCHING",
    });
    expect(result).toEqual({ updated: 1, skipped: 3, next: null });
  });
});

describe("MediaBrowseService.trackedStatuses", () => {
  it("lists every tracked work by catalogue id with its effective status, from its stored progress", async () => {
    const queryRaw = vi.fn().mockResolvedValue([]);
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            status: "COMPLETED",
            watchedEpisodes: 0,
            mediaItem: {
              type: "MOVIE",
              status: "Released",
              episodeCount: 0,
              canonicalSource: "TMDB",
              externalIds: [
                { source: "IMDB", externalId: "tt1" },
                { source: "TMDB", externalId: "603" },
              ],
            },
          },
          {
            // No id for its canonical source: nothing a search result could match.
            status: "PLANNED",
            watchedEpisodes: 0,
            mediaItem: {
              type: "MOVIE",
              status: "Released",
              episodeCount: 0,
              canonicalSource: "TMDB",
              externalIds: [],
            },
          },
          {
            // Every regular episode watched: the derived status, from the
            // counts stored on the row.
            status: "WATCHING",
            watchedEpisodes: 10,
            mediaItem: {
              type: "SERIES",
              status: "Ended",
              episodeCount: 10,
              canonicalSource: "TMDB",
              externalIds: [{ source: "TMDB", externalId: "1399" }],
            },
          },
        ]),
      },
      $queryRaw: queryRaw,
    } as unknown as PrismaService;
    const service = mediaFacade(
      prisma,
      {} as MediaItemService,
      {} as AgeGateService,
      {} as ReviewService,
      { emit: vi.fn() } as unknown as ActivityService,
      stubXp(),
      stubAchievements(),
      stubEvents(),
      {} as import("../lists/list-item.service").ListItemService,
    );

    await expect(service.trackedStatuses("user-1")).resolves.toEqual([
      { type: "MOVIE", sourceId: "603", status: "COMPLETED" },
      { type: "SERIES", sourceId: "1399", status: "COMPLETED" },
    ]);
    expect(queryRaw).not.toHaveBeenCalled();
  });
});

describe("compareMediaEntries — recent", () => {
  const row = (
    id: string,
    createdAt: string,
    lastWatchedAt: string | null,
    releaseDate: string | null = null,
  ) => ({
    id,
    status: "WATCHING" as const,
    rating: null,
    startedAt: null,
    finishedAt: null,
    createdAt,
    lastWatchedAt,
    mediaItem: { title: id, releaseDate },
    progress: null,
  });

  it("puts a title never watched where it was added, among the ones being watched", () => {
    const paused = row(
      "paused",
      "2026-01-01T00:00:00Z",
      "2026-02-01T00:00:00Z",
    );
    const plannedMovie = row("movie", "2026-03-01T00:00:00Z", null);
    const watching = row(
      "watching",
      "2025-12-01T00:00:00Z",
      "2026-04-01T00:00:00Z",
    );

    const sorted = [paused, plannedMovie, watching].sort((a, b) =>
      compareMediaEntries("recent", a, b, undefined),
    );

    expect(sorted.map((r) => r.id)).toEqual(["watching", "movie", "paused"]);
  });

  it("ranks the newest release first, one from before 1970 above an unknown one", () => {
    const added = "2026-01-01T00:00:00Z";
    const sorted = [
      row("unknown", added, null),
      row("psycho", added, null, "1960-09-08T00:00:00.000Z"),
      row("arrival", added, null, "2016-11-11T00:00:00.000Z"),
    ].sort((a, b) => compareMediaEntries("released", a, b, undefined));

    expect(sorted.map((r) => r.id)).toEqual(["arrival", "psycho", "unknown"]);
  });
});

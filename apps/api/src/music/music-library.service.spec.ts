import { Prisma } from "@prisma/client";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { entryEventBus } from "../test-utils/entry-event-bus";
import { stubEvents, stubXp } from "../test-utils/stubs";
import type { MusicItemService } from "./music-item.service";
import { MusicLibraryService } from "./music-library.service";
import { RelistenService } from "./relisten.service";

function makeRow(overrides: Partial<Record<string, unknown>> = {}) {
  const id = (overrides.id as string) ?? "entry-1";
  return {
    id,
    userId: "user-1",
    musicItemId: `album-${id}`,
    status: overrides.status ?? "TO_LISTEN",
    rating: overrides.rating ?? null,
    notes: null,
    favorite: overrides.favorite ?? false,
    startedAt: null,
    finishedAt: overrides.finishedAt ?? null,
    relistens: [],
    favoriteTracks: overrides.favoriteTracks ?? [],
    ownershipStatus: "NONE",
    loans: [],
    ownershipSource: null,
    releaseReminderAt: overrides.releaseReminderAt ?? null,
    createdAt: overrides.createdAt ?? new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    musicItem: {
      id: `album-${id}`,
      title: overrides.title ?? "Discovery",
      artists: overrides.artists ?? ["Daft Punk"],
      coverUrl: null,
      albumType: "Album",
      canonicalSource: "MUSICBRAINZ",
      externalIds: [{ source: "MUSICBRAINZ", externalId: `mbid-${id}` }],
    },
  };
}

describe("MusicLibraryService.deleteEntry", () => {
  it("wipes the user's reviews and comments for the album, not just the entry row", async () => {
    const reviewDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const commentUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const musicEntryDelete = vi.fn().mockResolvedValue({});

    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: {
        findUnique: vi.fn().mockResolvedValue({
          id: "entry-1",
          userId: "user-1",
          musicItemId: "album-1",
        }),
        delete: musicEntryDelete,
      },
      review: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: reviewDeleteMany,
      },
      musicRelisten: { findMany: vi.fn().mockResolvedValue([]) },
      comment: { updateMany: commentUpdateMany },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;
    const xp = stubXp();

    const service = new MusicLibraryService(
      prisma,
      {} as MusicItemService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: xp }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.deleteEntry("user-1", "entry-1");

    expect(reviewDeleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        targetType: { in: ["MUSIC"] },
        targetId: { in: ["album-1"] },
      },
    });
    expect(commentUpdateMany).toHaveBeenCalledWith({
      where: {
        authorId: "user-1",
        targetType: { in: ["MUSIC"] },
        targetId: { in: ["album-1"] },
        deletedAt: null,
      },
      data: { text: null, deletedAt: expect.any(Date) },
    });
    expect(musicEntryDelete).toHaveBeenCalledWith({
      where: { id: "entry-1" },
    });
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "MusicEntry", [
      "entry-1",
    ]);
    expect(xp.revokeBySource).toHaveBeenCalledWith("user-1", "Entry", [
      "entry-1",
    ]);
  });
});

describe("MusicLibraryService relistens", () => {
  function setup(entry = makeRow({ status: "LISTENED" })) {
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique: vi.fn().mockResolvedValue(entry) },
      musicRelisten: {
        create: vi.fn().mockResolvedValue({ id: "relisten-1" }),
        findUnique: vi
          .fn()
          .mockResolvedValue({ musicEntry: { userId: "user-1" } }),
        delete: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const bus = entryEventBus({ xp: stubXp() });
    const emit = vi.spyOn(bus, "emitAsync");
    const service = new MusicLibraryService(
      prisma,
      {} as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as import("../reviews/review.service").ReviewService,
      bus,
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );
    const relistens = new RelistenService(prisma, bus, service);
    return { service, relistens, prisma, emit };
  }

  it("logs a relisten of a listened album, dated as given", async () => {
    const { relistens, prisma, emit } = setup();

    await relistens.addRelisten("user-1", "entry-1", {
      finishedAt: "2026-12-01T20:00:00.000Z",
    });

    expect(prisma.musicRelisten.create).toHaveBeenCalledWith({
      data: {
        musicEntryId: "entry-1",
        finishedAt: new Date("2026-12-01T20:00:00.000Z"),
      },
    });
    expect(emit).toHaveBeenCalledWith(
      "music.album-relisten-logged",
      expect.objectContaining({ userId: "user-1", relistenId: "relisten-1" }),
    );
  });

  it("refuses a relisten of an album never listened to", async () => {
    const { relistens, prisma } = setup(makeRow({ status: "LISTENING" }));

    await expect(
      relistens.addRelisten("user-1", "entry-1", {}),
    ).rejects.toMatchObject({ code: "library.relisten_not_listened" });
    expect(prisma.musicRelisten.create).not.toHaveBeenCalled();
  });

  it("makes the oldest relisten the first listen when the first is removed", async () => {
    const { relistens, prisma, emit } = setup();
    const promoted = {
      id: "relisten-1",
      finishedAt: new Date("2026-05-01T00:00:00.000Z"),
    };
    Object.assign(prisma.musicRelisten, {
      findFirst: vi.fn().mockResolvedValue(promoted),
    });
    Object.assign(prisma.musicEntry, { update: vi.fn().mockResolvedValue({}) });
    Object.assign(prisma, {
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    });

    await relistens.removeFirstListen("user-1", "entry-1");

    expect(prisma.musicEntry.update).toHaveBeenCalledWith({
      where: { id: "entry-1" },
      data: { finishedAt: promoted.finishedAt },
    });
    expect(prisma.musicRelisten.delete).toHaveBeenCalledWith({
      where: { id: "relisten-1" },
    });
    expect(emit).toHaveBeenCalledWith(
      "music.album-relisten-removed",
      expect.objectContaining({ relistenId: "relisten-1" }),
    );
  });

  it("puts an album listened once back to listen when its listen is removed", async () => {
    const { relistens, prisma } = setup();
    Object.assign(prisma.musicRelisten, {
      findFirst: vi.fn().mockResolvedValue(null),
    });
    const update = vi
      .fn()
      .mockResolvedValue({ ...makeRow(), status: "TO_LISTEN" });
    Object.assign(prisma.musicEntry, { update });

    await relistens.removeFirstListen("user-1", "entry-1");

    expect(update.mock.calls[0][0].data).toMatchObject({
      status: "TO_LISTEN",
      finishedAt: null,
    });
  });

  it("removes a relisten after taking its XP back", async () => {
    const { relistens, prisma, emit } = setup();

    await relistens.deleteRelisten("user-1", "relisten-1");

    expect(emit).toHaveBeenCalledWith(
      "music.album-relisten-removed",
      expect.objectContaining({ relistenId: "relisten-1" }),
    );
    expect(prisma.musicRelisten.delete).toHaveBeenCalledWith({
      where: { id: "relisten-1" },
    });
  });
});

describe("MusicLibraryService.listEntries", () => {
  function setup() {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findMany, count: vi.fn().mockResolvedValue(0) },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {} as MusicItemService,
      {
        getRatings: vi.fn().mockResolvedValue(new Map()),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );
    return { service, findMany };
  }

  it("keeps only the release types asked for", async () => {
    const { service, findMany } = setup();

    await service.listEntries("user-1", { albumTypes: ["EP", "Single"] });

    expect(findMany.mock.calls[0][0].where.musicItem).toEqual({
      albumType: { in: ["EP", "Single"] },
    });
  });

  it("combines a release type with a title search", async () => {
    const { service, findMany } = setup();

    await service.listEntries("user-1", { q: "dont", albumTypes: ["EP"] });

    expect(findMany.mock.calls[0][0].where.musicItem).toMatchObject({
      title: expect.anything(),
      albumType: { in: ["EP"] },
    });
  });

  it.each(["started", "released"] as const)(
    "puts the undated first when sorting by %s in ascending order",
    async (sort) => {
      const { service, findMany } = setup();

      await service.listEntries("user-1", { sort, order: "asc" });

      expect(JSON.stringify(findMany.mock.calls[0][0].orderBy[0])).toContain(
        '{"sort":"asc","nulls":"first"}',
      );
    },
  );

  it("sorts by start date, the never started last", async () => {
    const { service, findMany } = setup();

    await service.listEntries("user-1", { sort: "started" });

    expect(findMany.mock.calls[0][0].orderBy[0]).toEqual({
      startedAt: { sort: "desc", nulls: "last" },
    });
  });

  it("sorts by release date, the undated last", async () => {
    const { service, findMany } = setup();

    await service.listEntries("user-1", { sort: "released" });

    expect(findMany.mock.calls[0][0].orderBy[0]).toEqual({
      musicItem: { releaseDate: { sort: "desc", nulls: "last" } },
    });
  });
});

describe("MusicLibraryService finishedAt", () => {
  it("dates an album when it's first marked listened, as games and books do", async () => {
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "LISTENED" });
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
        count: vi.fn().mockResolvedValue(1),
      },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "LISTENED",
    } as never);

    expect(upsert.mock.calls[0][0].create.finishedAt).toBeInstanceOf(Date);
  });

  it("dates it when an update marks it listened, keeping a date already set", async () => {
    const update = vi
      .fn()
      .mockResolvedValue({ ...makeRow(), status: "LISTENED" });
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: {
        findUnique: vi.fn().mockResolvedValue(makeRow()),
        update,
      },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.updateEntry("user-1", "entry-1", {
      status: "LISTENED",
    } as never);

    expect(update.mock.calls[0][0].data.finishedAt).toBeInstanceOf(Date);
  });

  it("dates the start of an album added as listening, keeping a date already set", async () => {
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "LISTENING" });
    const findUnique = vi.fn().mockResolvedValue(null);
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique, upsert, count: vi.fn().mockResolvedValue(1) },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );
    const dto = {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "LISTENING",
    } as never;

    await service.upsertEntry("user-1", dto);
    expect(upsert.mock.calls[0][0].create.startedAt).toBeInstanceOf(Date);

    findUnique.mockResolvedValue({
      status: "TO_LISTEN",
      favorite: false,
      startedAt: new Date("2026-03-01T00:00:00.000Z"),
      finishedAt: null,
    });
    await service.upsertEntry("user-1", dto);
    expect(upsert.mock.calls[1][0].update.startedAt).toBeUndefined();
  });

  it("dates the start when an album goes to listening, keeping a date already set", async () => {
    const started = new Date("2026-03-01T00:00:00.000Z");
    const update = vi
      .fn()
      .mockResolvedValue({ ...makeRow(), status: "LISTENING" });
    const findUnique = vi.fn().mockResolvedValue(makeRow());
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique, update },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {} as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.updateEntry("user-1", "entry-1", {
      status: "LISTENING",
    } as never);
    expect(update.mock.calls[0][0].data.startedAt).toBeInstanceOf(Date);
    expect(update.mock.calls[0][0].data.finishedAt).toBeUndefined();

    findUnique.mockResolvedValue({ ...makeRow(), startedAt: started });
    await service.updateEntry("user-1", "entry-1", {
      status: "LISTENING",
    } as never);
    expect(update.mock.calls[1][0].data.startedAt).toBeUndefined();
  });
});

describe("MusicLibraryService — XP wiring", () => {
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
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "LISTENED" });
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique, upsert, count },
    } as unknown as PrismaService;
    const xp = stubXp();
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as import("../reviews/review.service").ReviewService;

    const events = stubEvents();
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      reviews,
      entryEventBus({ xp: xp }),
      events,
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "LISTENED",
    } as never);

    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it("awards WORK_ADDED + DOMAIN_STARTED on creation only, and ALBUM_LISTENED on the LISTENED transition", async () => {
    const findUnique = vi.fn().mockResolvedValueOnce(null); // before: null -> creation
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "LISTENED" });
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique, upsert, count },
    } as unknown as PrismaService;
    const xp = stubXp();
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as import("../reviews/review.service").ReviewService;

    const events = stubEvents();
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      reviews,
      entryEventBus({ xp: xp }),
      events,
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "LISTENED",
    } as never);

    expect(xp.award).toHaveBeenCalledWith("user-1", "WORK_ADDED", "e1");
    expect(xp.award).toHaveBeenCalledWith("user-1", "DOMAIN_STARTED", "MUSIC");
    expect(xp.award).toHaveBeenCalledWith("user-1", "ALBUM_LISTENED", "e1");
    expect(events.emitToUser).toHaveBeenCalledWith(
      "user-1",
      "onboarding-updated",
    );
  });

  it("takes ALBUM_LISTENED back as soon as an album is no longer listened to", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValue({ status: "LISTENED", favorite: false });
    const upsert = vi
      .fn()
      .mockResolvedValue({ ...makeRow({ id: "e1" }), status: "TO_LISTEN" });
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique, upsert, count },
    } as unknown as PrismaService;
    const xp = stubXp();
    const reviews = {
      getRating: vi.fn().mockResolvedValue(null),
      setRating: vi.fn(),
    } as unknown as import("../reviews/review.service").ReviewService;

    const events = stubEvents();
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      reviews,
      entryEventBus({ xp: xp }),
      events,
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "TO_LISTEN",
    } as never);

    expect(xp.award).not.toHaveBeenCalled();
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "MusicEntry",
      ["e1"],
    );
  });
});

describe("MusicLibraryService favorite tracks", () => {
  function setup(entry = makeRow()) {
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(null) },
      musicEntry: { findUnique: vi.fn().mockResolvedValue(entry) },
      musicFavoriteTrack: {
        upsert: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {} as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );
    return { service, prisma };
  }

  it("stars a track of an album in the library, once", async () => {
    const { service, prisma } = setup();

    await service.addFavoriteTrack("user-1", "entry-1", "rec-1", {
      title: "One More Time",
    });

    expect(prisma.musicFavoriteTrack.upsert).toHaveBeenCalledWith({
      where: {
        musicEntryId_recordingId: {
          musicEntryId: "entry-1",
          recordingId: "rec-1",
        },
      },
      update: {},
      create: {
        musicEntryId: "entry-1",
        recordingId: "rec-1",
        title: "One More Time",
      },
    });
  });

  it("unstars a track", async () => {
    const { service, prisma } = setup();

    await service.removeFavoriteTrack("user-1", "entry-1", "rec-1");

    expect(prisma.musicFavoriteTrack.deleteMany).toHaveBeenCalledWith({
      where: { musicEntryId: "entry-1", recordingId: "rec-1" },
    });
  });

  it("refuses another user's album", async () => {
    const { service, prisma } = setup(makeRow());
    (
      prisma.musicEntry.findUnique as ReturnType<typeof vi.fn>
    ).mockResolvedValue({
      ...makeRow(),
      userId: "someone-else",
    });

    await expect(
      service.addFavoriteTrack("user-1", "entry-1", "rec-1", { title: "x" }),
    ).rejects.toBeDefined();
    expect(prisma.musicFavoriteTrack.upsert).not.toHaveBeenCalled();
  });

  it("lists the starred recordings on the entry", async () => {
    const { service } = setup(
      makeRow({ favoriteTracks: [{ recordingId: "rec-1" }] }),
    );

    const entry = await service.getEntry("user-1", "entry-1");

    expect(entry.favoriteTrackIds).toEqual(["rec-1"]);
  });
});

describe("MusicLibraryService.statusesBySourceId", () => {
  it("gives the viewer's status of each MusicBrainz album they track", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        status: "LISTENED",
        musicItem: { externalIds: [{ externalId: "discovery" }] },
      },
    ]);
    const service = new MusicLibraryService(
      { musicEntry: { findMany } } as unknown as PrismaService,
      {} as MusicItemService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    const statuses = await service.statusesBySourceId("user-1", [
      "discovery",
      "homework",
    ]);

    expect([...statuses]).toEqual([["discovery", "LISTENED"]]);
    expect(findMany.mock.calls[0][0].where).toMatchObject({ userId: "user-1" });
  });

  it("asks nothing for no album", async () => {
    const findMany = vi.fn();
    const service = new MusicLibraryService(
      { musicEntry: { findMany } } as unknown as PrismaService,
      {} as MusicItemService,
      {} as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    expect((await service.statusesBySourceId("user-1", [])).size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("MusicLibraryService.upsertEntry — owned from a scan (MUS-70)", () => {
  it("adds an album already owned, in its format, in one write", async () => {
    const upsert = vi.fn().mockResolvedValue(makeRow());
    const service = new MusicLibraryService(
      {
        musicEntry: {
          findUnique: vi.fn().mockResolvedValue(null),
          upsert,
          count: vi.fn().mockResolvedValue(2),
        },
      } as unknown as PrismaService,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "TO_LISTEN",
      ownershipStatus: "PHYSICAL",
      ownershipSource: "CD",
    } as never);

    expect(upsert.mock.calls[0][0].create).toMatchObject({
      ownershipStatus: "PHYSICAL",
      ownershipSource: "CD",
    });
  });

  it("clears the source when an upsert leaves the album unowned or borrowed", async () => {
    const upsert = vi.fn().mockResolvedValue(makeRow());
    const service = new MusicLibraryService(
      {
        musicEntry: {
          findUnique: vi.fn().mockResolvedValue({
            status: "LISTENED",
            favorite: false,
            startedAt: null,
            finishedAt: new Date(),
            ownershipStatus: "PHYSICAL",
          }),
          upsert,
        },
      } as unknown as PrismaService,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      ownershipStatus: "BORROWED",
      ownershipSource: "CD",
    } as never);

    expect(upsert.mock.calls[0][0].update).toMatchObject({
      ownershipStatus: "BORROWED",
      ownershipSource: null,
    });
  });
});

describe("MusicLibraryService — an album still to come (MUS-34)", () => {
  const upcoming = {
    releaseDate: new Date("2099-03-12T00:00:00.000Z"),
    releaseDatePrecision: "DAY",
  };

  function makeService(album: unknown = upcoming) {
    const update = vi.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...makeRow(), ...args.data }),
    );
    const upsert = vi.fn().mockResolvedValue(makeRow());
    const prisma = {
      musicItem: { findUnique: vi.fn().mockResolvedValue(album) },
      musicEntry: {
        findUnique: vi.fn().mockResolvedValue(makeRow()),
        findMany: vi
          .fn()
          .mockResolvedValue([{ ...makeRow(), musicItem: album }]),
        update,
        upsert,
        count: vi.fn().mockResolvedValue(1),
      },
    } as unknown as PrismaService;
    const service = new MusicLibraryService(
      prisma,
      {
        upsertFromSource: vi.fn().mockResolvedValue({ id: "album-1" }),
      } as unknown as MusicItemService,
      {
        getRating: vi.fn().mockResolvedValue(null),
        setRating: vi.fn(),
      } as unknown as import("../reviews/review.service").ReviewService,
      entryEventBus({ xp: stubXp() }),
      stubEvents(),
      {} as import("../lists/list.service").ListService,
    );
    return { service, update, upsert };
  }

  it("refuses a listen or a rating before the release", async () => {
    const { service, update, upsert } = makeService();

    await expect(
      service.upsertEntry("user-1", {
        source: "MUSICBRAINZ",
        sourceId: "mbid-1",
        status: "LISTENED",
      } as never),
    ).rejects.toMatchObject({ code: "library.album_not_released" });
    await expect(
      service.updateEntry("user-1", "entry-1", { rating: 8 } as never),
    ).rejects.toMatchObject({ code: "library.album_not_released" });
    expect(upsert).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("lets it wait in the pile and be owned, a pre-order", async () => {
    const { service, upsert, update } = makeService();

    await service.upsertEntry("user-1", {
      source: "MUSICBRAINZ",
      sourceId: "mbid-1",
      status: "TO_LISTEN",
    } as never);
    await service.updateEntry("user-1", "entry-1", {
      ownershipStatus: "PHYSICAL",
    } as never);

    expect(upsert).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
  });

  it("passes over an unreleased album in a bulk status change", async () => {
    const { service, update } = makeService();

    const result = await service.bulkUpdate("user-1", {
      ids: ["entry-1"],
      status: "LISTENED",
    } as never);

    expect(result).toEqual({ updated: 0, skipped: 1, next: null });
    expect(update).not.toHaveBeenCalled();
  });

  it("dates the reminder when it's turned on, keeps that date, and clears it", async () => {
    const { service, update } = makeService();

    const on = await service.updateEntry("user-1", "entry-1", {
      releaseAlertsEnabled: true,
    } as never);
    expect(update.mock.calls[0][0].data.releaseReminderAt).toBeInstanceOf(Date);
    expect(on.releaseAlertsEnabled).toBe(true);

    const off = await service.updateEntry("user-1", "entry-1", {
      releaseAlertsEnabled: false,
    } as never);
    expect(update.mock.calls[1][0].data.releaseReminderAt).toBeNull();
    expect(off.releaseAlertsEnabled).toBe(false);
  });
});

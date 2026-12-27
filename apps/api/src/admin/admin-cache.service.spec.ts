import { vi } from "vitest";
import type { BookItemService } from "../books/book-item.service";
import type { GameItemService } from "../games/game-item.service";
import type { MediaItemService } from "../media/media-item.service";
import type { MusicItemService } from "../music/music-item.service";
import type { PodcastItemService } from "../podcasts/podcast-item.service";
import type { PrismaService } from "../prisma/prisma.service";
import { AdminCacheService } from "./admin-cache.service";

type TargetType = "MEDIA" | "SEASON" | "EPISODE";
type ContentKind = "review" | "listItem" | "comment" | "activityEvent";
type TargetRow = { targetType: TargetType; targetId: string };
type TargetWhere = {
  OR?: TargetWhere[];
  targetType?: string;
  targetId?: { in: string[] };
};

function matchesTarget(row: TargetRow, where: TargetWhere): boolean {
  if (where.OR) return where.OR.some((part) => matchesTarget(row, part));
  return (
    row.targetType === where.targetType &&
    (where.targetId?.in.includes(row.targetId) ?? false)
  );
}

function makeService(
  kind: ContentKind,
  targetType: TargetType,
  episodeWatches = 0,
) {
  const targetId =
    targetType === "MEDIA"
      ? "protected-media"
      : targetType === "SEASON"
        ? "season-1"
        : "episode-1";
  const row: TargetRow = { targetType, targetId };
  const content = (contentKind: ContentKind) => ({
    findMany: vi.fn(async ({ where }: { where: TargetWhere }) =>
      contentKind === kind && matchesTarget(row, where) ? [row] : [],
    ),
  });

  const prisma = {
    mediaItem: {
      findMany: vi
        .fn()
        .mockResolvedValue([{ id: "protected-media" }, { id: "empty-media" }]),
      findUnique: vi.fn().mockResolvedValue({ _count: { entries: 0 } }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    season: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "season-1",
          mediaItemId: "protected-media",
          episodes: [{ id: "episode-1", _count: { watches: episodeWatches } }],
        },
      ]),
    },
    review: content("review"),
    listItem: content("listItem"),
    comment: content("comment"),
    activityEvent: content("activityEvent"),
  };
  const mediaItems = { forceRefresh: vi.fn().mockResolvedValue(undefined) };
  const service = new AdminCacheService(
    prisma as unknown as PrismaService,
    mediaItems as unknown as MediaItemService,
    {} as GameItemService,
    {} as BookItemService,
    {} as MusicItemService,
    {} as PodcastItemService,
  );

  return { service, prisma, mediaItems };
}

// The DELETE re-checks entries, content and viewings itself.
const purgeWhere = (ids: string[]) => ({
  where: expect.objectContaining({
    id: { in: ids },
    entries: { none: {} },
    NOT: expect.any(Object),
    seasons: expect.any(Object),
  }),
});

describe("AdminCacheService media purge", () => {
  for (const kind of ["review", "listItem", "comment"] as const) {
    for (const targetType of ["SEASON", "EPISODE"] as const) {
      it(`skips a media item with a ${targetType} ${kind} during bulk purge`, async () => {
        const { service, prisma } = makeService(kind, targetType);

        await expect(service.removeOrphans("MEDIA")).resolves.toEqual({
          deleted: 1,
          skipped: 1,
        });
        expect(prisma.mediaItem.deleteMany).toHaveBeenCalledWith(
          purgeWhere(["empty-media"]),
        );
      });

      it(`rejects individual purge of a media item with a ${targetType} ${kind}`, async () => {
        const { service, prisma } = makeService(kind, targetType);

        await expect(
          service.remove("MEDIA", "protected-media"),
        ).rejects.toMatchObject({ status: 409 });
        expect(prisma.mediaItem.deleteMany).not.toHaveBeenCalled();
      });
    }
  }

  it("still protects content attached directly to the media item", async () => {
    const { service, prisma } = makeService("review", "MEDIA");

    await expect(service.removeOrphans("MEDIA")).resolves.toEqual({
      deleted: 1,
      skipped: 1,
    });
    expect(prisma.mediaItem.deleteMany).toHaveBeenCalledWith(
      purgeWhere(["empty-media"]),
    );
  });

  // A viewing keeps its episode (Restrict), even without a library entry.
  it("skips a media item whose episode has a viewing", async () => {
    const { service, prisma } = makeService("activityEvent", "MEDIA", 1);

    await expect(service.removeOrphans("MEDIA")).resolves.toEqual({
      deleted: 1,
      skipped: 1,
    });
    expect(prisma.mediaItem.deleteMany).toHaveBeenCalledWith(
      purgeWhere(["empty-media"]),
    );
    await expect(
      service.remove("MEDIA", "protected-media"),
    ).rejects.toMatchObject({ status: 409 });
  });

  // Activity goes with its work (docs/adr/0003-data-model.md).
  it("purges a media item that only activity points at", async () => {
    const { service, prisma } = makeService("activityEvent", "MEDIA");

    await expect(service.removeOrphans("MEDIA")).resolves.toEqual({
      deleted: 1,
      skipped: 0,
    });
    expect(prisma.mediaItem.deleteMany).toHaveBeenCalledWith(
      purgeWhere(["protected-media", "empty-media"]),
    );
  });
});

describe("AdminCacheService.resyncStale", () => {
  it("continues after a failed refresh and reports both outcomes", async () => {
    const { service, prisma, mediaItems } = makeService("review", "MEDIA");
    vi.spyOn(service["logger"], "error").mockImplementation(() => undefined);
    mediaItems.forceRefresh.mockRejectedValueOnce(new Error("provider down"));

    await expect(service.resyncStale("MEDIA")).resolves.toEqual({
      resynced: 1,
      failed: 1,
    });
    expect(mediaItems.forceRefresh.mock.calls.map(([id]) => id)).toEqual([
      "protected-media",
      "empty-media",
    ]);
    expect(prisma.mediaItem.findMany).toHaveBeenCalledWith({
      where: { lastSyncedAt: { lt: expect.any(Date) } },
      select: { id: true },
    });
  });
});

describe("AdminCacheService list", () => {
  it("links each row to its work's page", async () => {
    const { service, prisma } = makeService("review", "MEDIA");
    const syncedAt = new Date("2026-12-01T00:00:00Z");
    prisma.mediaItem.findMany.mockResolvedValue([
      {
        id: "m1",
        type: "SERIES",
        title: "The Bear",
        coverUrl: null,
        canonicalSource: "TMDB",
        lastSyncedAt: syncedAt,
        createdAt: syncedAt,
        externalIds: [{ source: "TMDB", externalId: "136315" }],
        _count: { entries: 1 },
      },
    ]);
    Object.assign(prisma.mediaItem, { count: vi.fn().mockResolvedValue(1) });
    Object.assign(prisma, {
      mediaItemTranslation: { findMany: vi.fn().mockResolvedValue([]) },
    });

    const { items } = await service.list("MEDIA", {
      sort: "title",
      orphansOnly: false,
      skip: 0,
      take: 20,
    });

    expect(items[0].detailPath).toBe("/app/media/series/136315");
  });
});

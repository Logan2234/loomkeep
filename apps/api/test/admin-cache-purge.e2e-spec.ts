import { INestApplication } from "@nestjs/common";
import { App } from "supertest/types";
import { vi } from "vitest";
import { AdminCacheService } from "../src/admin/admin-cache.service";
import type { PrismaService } from "../src/prisma/prisma.service";
import { createE2eApp } from "./e2e-app";

/**
 * The cache purge against the real foreign keys: an entry, a viewing, a
 * review, a list item or a comment keeps its work, and the purge skips it
 * rather than failing (docs/adr/0003-data-model.md).
 */
describe("Admin cache purge (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cache: AdminCacheService;
  let userId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    cache = app.get(AdminCacheService);
    await prisma.gameItem.deleteMany();
    const user = await prisma.user.create({
      data: {
        email: "e2e-cache-purge@loomkeep.test",
        username: "e2e-cache-purge",
        displayName: "Purge",
        passwordHash: "unused",
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const game = (title: string) =>
    prisma.gameItem.create({ data: { title, canonicalSource: "IGDB" } });

  const series = (title: string) =>
    prisma.mediaItem.create({
      data: {
        title,
        type: "SERIES",
        canonicalSource: "TMDB",
        seasons: { create: { number: 1, episodes: { create: { number: 1 } } } },
      },
      include: { seasons: { include: { episodes: true } } },
    });

  it("keeps a tracked or reviewed game and deletes a free one", async () => {
    const free = await game("Free");
    const tracked = await game("Tracked");
    const reviewed = await game("Reviewed");
    await prisma.gameEntry.create({ data: { userId, gameItemId: tracked.id } });
    await prisma.review.create({
      data: { userId, targetType: "GAME", targetId: reviewed.id, rating: 7 },
    });

    await expect(cache.removeOrphans("GAMES")).resolves.toEqual({
      deleted: 1,
      skipped: 1,
    });
    const left = await prisma.gameItem.findMany({ select: { id: true } });
    expect(left.map((row) => row.id).sort()).toEqual(
      [tracked.id, reviewed.id].sort(),
    );
    expect(left.map((row) => row.id)).not.toContain(free.id);
  });

  // A review written between the scan and the DELETE: the DELETE itself
  // leaves the item, instead of failing on the review's foreign key.
  it("leaves an item that got content after the scan", async () => {
    const late = await game("Late review");
    await prisma.review.create({
      data: { userId, targetType: "GAME", targetId: late.id, rating: 5 },
    });
    const spy = vi
      .spyOn(
        cache as unknown as { idsWithContent: () => Promise<Set<string>> },
        "idsWithContent",
      )
      .mockResolvedValue(new Set());

    try {
      await expect(cache.removeOrphans("GAMES")).resolves.toMatchObject({
        deleted: 0,
      });
    } finally {
      spy.mockRestore();
    }

    await expect(
      prisma.gameItem.count({ where: { id: late.id } }),
    ).resolves.toBe(1);
  });

  it("keeps a series with a viewing or content on an episode", async () => {
    const free = await series("Free series");
    const watched = await series("Watched without entry");
    const commented = await series("Commented episode");
    await prisma.episodeWatch.create({
      data: { userId, episodeId: watched.seasons[0].episodes[0].id },
    });
    await prisma.comment.create({
      data: {
        authorId: userId,
        targetType: "EPISODE",
        targetId: commented.seasons[0].episodes[0].id,
        text: "Spoiler",
      },
    });

    await expect(cache.removeOrphans("MEDIA")).resolves.toEqual({
      deleted: 1,
      skipped: 2,
    });
    await expect(cache.remove("MEDIA", watched.id)).rejects.toMatchObject({
      status: 409,
    });
    const left = await prisma.mediaItem.findMany({
      where: { id: { in: [free.id, watched.id, commented.id] } },
      select: { id: true },
    });
    expect(left.map((row) => row.id).sort()).toEqual(
      [watched.id, commented.id].sort(),
    );
  });

  it("refuses to delete a tracked work outside the purge", async () => {
    const tracked = await game("Tracked elsewhere");
    await prisma.gameEntry.create({ data: { userId, gameItemId: tracked.id } });

    await expect(
      prisma.gameItem.delete({ where: { id: tracked.id } }),
    ).rejects.toThrow();
    await expect(
      prisma.gameEntry.count({ where: { gameItemId: tracked.id } }),
    ).resolves.toBe(1);
  });
});

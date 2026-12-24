import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import {
  resolveWorkSummaries,
  resolveWorkSummary,
} from "./work-summary.queries";

const item = (id: string, over: object = {}) => ({
  id,
  title: `Title ${id}`,
  coverUrl: `https://img/${id}.jpg`,
  canonicalSource: "IGDB",
  externalIds: [
    { source: "STEAM", externalId: "1145360" },
    { source: "IGDB", externalId: "267011" },
  ],
  ...over,
});

function prismaWith(rows: Partial<Record<string, object[]>>) {
  const table = (name: string) => ({
    findMany: vi.fn().mockResolvedValue(rows[name] ?? []),
  });
  const prisma = {
    mediaItem: table("mediaItem"),
    season: table("season"),
    episode: table("episode"),
    gameItem: table("gameItem"),
    bookItem: table("bookItem"),
    musicItem: table("musicItem"),
  };
  return { ...prisma, service: prisma as unknown as PrismaService };
}

describe("resolveWorkSummaries", () => {
  it("links every domain under /app", async () => {
    const prisma = prismaWith({
      mediaItem: [item("w1", { type: "ANIME" })],
      gameItem: [item("w1")],
      bookItem: [item("w1")],
      musicItem: [item("w1")],
    });

    const summaries = await resolveWorkSummaries(
      prisma.service,
      ["MEDIA", "GAME", "BOOK", "MUSIC"].map((targetType) => ({
        targetType,
        targetId: "w1",
      })),
    );

    expect(
      Object.fromEntries(
        [...summaries].map(([key, { href, kind }]) => [key, [kind, href]]),
      ),
    ).toEqual({
      "MEDIA:w1": ["ANIME", "/app/media/anime/267011"],
      "GAME:w1": ["GAME", "/app/games/267011"],
      "BOOK:w1": ["BOOK", "/app/books/267011"],
      "MUSIC:w1": ["MUSIC", "/app/music/267011"],
    });
  });

  it("describes a season and an episode as their series, read once", async () => {
    const prisma = prismaWith({
      season: [{ id: "s1", number: 2, mediaItemId: "m1" }],
      episode: [
        { id: "e1", number: 5, season: { number: 3, mediaItemId: "m1" } },
      ],
      mediaItem: [item("m1", { type: "SERIES" })],
    });

    const summaries = await resolveWorkSummaries(prisma.service, [
      { targetType: "SEASON", targetId: "s1" },
      { targetType: "EPISODE", targetId: "e1" },
    ]);

    const series = {
      title: "Title m1",
      imageUrl: "https://img/m1.jpg",
      href: "/app/media/series/267011",
      kind: "SERIES",
      work: { targetType: "MEDIA", targetId: "m1" },
    };
    expect(summaries.get("SEASON:s1")).toEqual({ ...series, seasonNumber: 2 });
    expect(summaries.get("EPISODE:e1")).toEqual({
      ...series,
      seasonNumber: 3,
      episodeNumber: 5,
    });
    expect(prisma.mediaItem.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.mediaItem.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ["m1"] },
    });
  });

  it("queries only the kinds asked for", async () => {
    const prisma = prismaWith({ bookItem: [item("b1")] });

    await resolveWorkSummaries(prisma.service, [
      { targetType: "BOOK", targetId: "b1" },
      { targetType: "BOOK", targetId: "b1" },
    ]);

    expect(prisma.bookItem.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ["b1"] },
    });
    expect(prisma.mediaItem.findMany).not.toHaveBeenCalled();
    expect(prisma.season.findMany).not.toHaveBeenCalled();
    expect(prisma.gameItem.findMany).not.toHaveBeenCalled();
  });

  it("leaves out a missing work, and links nothing without a canonical id", async () => {
    const prisma = prismaWith({ gameItem: [item("g1", { externalIds: [] })] });

    const summaries = await resolveWorkSummaries(prisma.service, [
      { targetType: "GAME", targetId: "g1" },
      { targetType: "GAME", targetId: "gone" },
    ]);

    expect([...summaries.keys()]).toEqual(["GAME:g1"]);
    expect(summaries.get("GAME:g1")?.href).toBeNull();
  });
});

describe("resolveWorkSummary", () => {
  it("answers nothing for a season or an episode, which have no page", async () => {
    const prisma = prismaWith({
      episode: [
        { id: "e1", number: 5, season: { number: 3, mediaItemId: "m1" } },
      ],
      mediaItem: [item("m1", { type: "SERIES" })],
    });

    await expect(
      resolveWorkSummary(prisma.service, {
        targetType: "EPISODE",
        targetId: "e1",
      }),
    ).resolves.toBeNull();
  });
});

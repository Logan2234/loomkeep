import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { resolveXpSubjects } from "./xp-subject.util";

const series = {
  id: "m1",
  title: "Severance",
  type: "SERIES",
  canonicalSource: "TMDB",
  externalIds: [{ source: "TMDB", externalId: "95396" }],
};

const table = (rows: object[]) => ({
  findMany: vi.fn().mockResolvedValue(rows),
});

const resolve = (prisma: object, sourceType: string, ids: string[]) =>
  resolveXpSubjects(prisma as unknown as PrismaService, sourceType, ids);

describe("resolveXpSubjects", () => {
  it("names a watched episode by its series, with its numbers", async () => {
    const prisma = {
      episodeWatch: table([
        {
          id: "w1",
          episode: { number: 4, season: { number: 2, mediaItemId: "m1" } },
        },
      ]),
      mediaItem: table([series]),
    };

    const subjects = await resolve(prisma, "EpisodeWatch", ["w1"]);

    expect(subjects.get("w1")).toEqual({
      title: "Severance",
      href: "/app/media/series/95396",
      data: { seasonNumber: 2, episodeNumber: 4 },
    });
  });

  it("does the same for a review of an episode or a season, and skips what's gone", async () => {
    const prisma = {
      review: table([
        { id: "r1", targetType: "EPISODE", targetId: "e1" },
        { id: "r2", targetType: "SEASON", targetId: "s1" },
        { id: "r3", targetType: "MEDIA", targetId: "m1" },
        { id: "r4", targetType: "EPISODE", targetId: "gone" },
      ]),
      season: table([{ id: "s1", number: 1, mediaItemId: "m1" }]),
      episode: table([
        { id: "e1", number: 4, season: { number: 2, mediaItemId: "m1" } },
      ]),
      mediaItem: table([series]),
    };

    const subjects = await resolve(prisma, "Review", ["r1", "r2", "r3", "r4"]);

    expect(
      Object.fromEntries([...subjects].map(([id, { data }]) => [id, data])),
    ).toStrictEqual({
      r1: { seasonNumber: 2, episodeNumber: 4 },
      r2: { seasonNumber: 1 },
      r3: {},
    });
  });
});

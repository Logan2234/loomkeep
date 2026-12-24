import type { PrismaService } from "../prisma/prisma.service";
import { targetKey, type WorkTargetRef } from "./work-summary.queries";

/**
 * Which of these works are in the account's library, by {@link targetKey}.
 * One query per domain asked for, none for the others. Seasons and episodes
 * never match: ask for their series.
 */
export async function ownedWorks(
  prisma: PrismaService,
  userId: string,
  works: readonly WorkTargetRef[],
): Promise<Set<string>> {
  const idsOf = (type: string) => [
    ...new Set(
      works.filter((w) => w.targetType === type).map((w) => w.targetId),
    ),
  ];
  const media = idsOf("MEDIA");
  const games = idsOf("GAME");
  const books = idsOf("BOOK");
  const music = idsOf("MUSIC");
  const podcasts = idsOf("PODCAST");

  const [mediaRows, gameRows, bookRows, musicRows, podcastRows] =
    await Promise.all([
      media.length > 0
        ? prisma.mediaEntry.findMany({
            where: { userId, mediaItemId: { in: media } },
            select: { mediaItemId: true },
          })
        : [],
      games.length > 0
        ? prisma.gameEntry.findMany({
            where: { userId, gameItemId: { in: games } },
            select: { gameItemId: true },
          })
        : [],
      books.length > 0
        ? prisma.bookEntry.findMany({
            where: { userId, bookItemId: { in: books } },
            select: { bookItemId: true },
          })
        : [],
      music.length > 0
        ? prisma.musicEntry.findMany({
            where: { userId, musicItemId: { in: music } },
            select: { musicItemId: true },
          })
        : [],
      podcasts.length > 0
        ? prisma.podcastEntry.findMany({
            where: { userId, podcastItemId: { in: podcasts } },
            select: { podcastItemId: true },
          })
        : [],
    ]);

  return new Set([
    ...mediaRows.map((r) =>
      targetKey({ targetType: "MEDIA", targetId: r.mediaItemId }),
    ),
    ...gameRows.map((r) =>
      targetKey({ targetType: "GAME", targetId: r.gameItemId }),
    ),
    ...bookRows.map((r) =>
      targetKey({ targetType: "BOOK", targetId: r.bookItemId }),
    ),
    ...musicRows.map((r) =>
      targetKey({ targetType: "MUSIC", targetId: r.musicItemId }),
    ),
    ...podcastRows.map((r) =>
      targetKey({ targetType: "PODCAST", targetId: r.podcastItemId }),
    ),
  ]);
}

import type { PrismaService } from "../prisma/prisma.service";

/**
 * Every moment the user did something an activity streak counts: a dated
 * watch (TMDB specials aside), a game session, a reading session, an album's
 * listen or a podcast episode's.
 */
export async function activityDates(
  prisma: PrismaService,
  userId: string,
): Promise<Date[]> {
  const [watches, gameSessions, bookSessions, albums, relistens, listens] =
    await Promise.all([
      prisma.episodeWatch.findMany({
        where: {
          userId,
          watchedAt: { not: null },
          episode: { season: { number: { not: 0 } } },
        },
        select: { watchedAt: true },
      }),
      prisma.gameSession.findMany({
        where: { gameEntry: { userId } },
        select: { occurredAt: true },
      }),
      prisma.bookSession.findMany({
        where: { bookEntry: { userId } },
        select: { occurredAt: true },
      }),
      prisma.musicEntry.findMany({
        where: { userId, status: "LISTENED", finishedAt: { not: null } },
        select: { finishedAt: true },
      }),
      prisma.musicRelisten.findMany({
        where: { musicEntry: { userId } },
        select: { finishedAt: true },
      }),
      prisma.podcastListen.findMany({
        where: { userId, listenedAt: { not: null } },
        select: { listenedAt: true },
      }),
    ]);

  return [
    ...watches.flatMap((w) => (w.watchedAt ? [w.watchedAt] : [])),
    ...gameSessions.map((session) => session.occurredAt),
    ...bookSessions.map((session) => session.occurredAt),
    ...albums.flatMap((a) => (a.finishedAt ? [a.finishedAt] : [])),
    ...relistens.map((relisten) => relisten.finishedAt),
    ...listens.flatMap((l) => (l.listenedAt ? [l.listenedAt] : [])),
  ];
}

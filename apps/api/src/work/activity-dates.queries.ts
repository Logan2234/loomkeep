import type { StatsDomain } from "@loomkeep/shared/contracts";
import type { PrismaService } from "../prisma/prisma.service";

type DatesQuery = (
  prisma: PrismaService,
  userId: string,
  since?: Date,
) => Promise<Date[]>;

/** Dated, and from `since` on when given. */
const dated = (since?: Date) => ({ not: null, gte: since });

/**
 * Every moment the user did something in a domain: a dated watch (TMDB
 * specials aside), a game session, a reading session, an album's listen or a
 * podcast episode's.
 */
const DATES: Record<StatsDomain, DatesQuery> = {
  MEDIA: async (prisma, userId, since) => {
    const watches = await prisma.episodeWatch.findMany({
      where: {
        userId,
        watchedAt: dated(since),
        episode: { season: { number: { not: 0 } } },
      },
      select: { watchedAt: true },
    });
    return watches.flatMap((w) => w.watchedAt ?? []);
  },
  GAMES: async (prisma, userId, since) => {
    const sessions = await prisma.gameSession.findMany({
      where: { gameEntry: { userId }, occurredAt: { gte: since } },
      select: { occurredAt: true },
    });
    return sessions.map((session) => session.occurredAt);
  },
  BOOKS: async (prisma, userId, since) => {
    const sessions = await prisma.bookSession.findMany({
      where: { bookEntry: { userId }, occurredAt: { gte: since } },
      select: { occurredAt: true },
    });
    return sessions.map((session) => session.occurredAt);
  },
  MUSIC: async (prisma, userId, since) => {
    const [albums, relistens] = await Promise.all([
      prisma.musicEntry.findMany({
        where: { userId, status: "LISTENED", finishedAt: dated(since) },
        select: { finishedAt: true },
      }),
      prisma.musicRelisten.findMany({
        where: { musicEntry: { userId }, finishedAt: { gte: since } },
        select: { finishedAt: true },
      }),
    ]);
    return [
      ...albums.flatMap((album) => album.finishedAt ?? []),
      ...relistens.map((relisten) => relisten.finishedAt),
    ];
  },
  PODCASTS: async (prisma, userId, since) => {
    const listens = await prisma.podcastListen.findMany({
      where: { userId, listenedAt: dated(since) },
      select: { listenedAt: true },
    });
    return listens.flatMap((listen) => listen.listenedAt ?? []);
  },
};

/** What an activity streak counts, in every domain. */
export async function activityDates(
  prisma: PrismaService,
  userId: string,
): Promise<Date[]> {
  const dates = await Promise.all(
    Object.values(DATES).map((query) => query(prisma, userId)),
  );
  return dates.flat();
}

/** What a calendar of these domains counts since a date: films too, unlike a streak. */
export async function calendarDates(
  prisma: PrismaService,
  userId: string,
  domains: StatsDomain[],
  since: Date,
): Promise<Date[]> {
  const dates = await Promise.all([
    ...domains.map((domain) => DATES[domain](prisma, userId, since)),
    domains.includes("MEDIA") ? movieDates(prisma, userId, since) : [],
  ]);
  return dates.flat();
}

const movieDates: DatesQuery = async (prisma, userId, since) => {
  const [viewings, replays] = await Promise.all([
    prisma.mediaEntry.findMany({
      where: {
        userId,
        status: "COMPLETED",
        mediaItem: { type: "MOVIE" },
        finishedAt: dated(since),
      },
      select: { finishedAt: true },
    }),
    prisma.movieReplay.findMany({
      where: { mediaEntry: { userId }, finishedAt: { gte: since } },
      select: { finishedAt: true },
    }),
  ]);
  return [
    ...viewings.flatMap((viewing) => viewing.finishedAt ?? []),
    ...replays.map((replay) => replay.finishedAt),
  ];
};

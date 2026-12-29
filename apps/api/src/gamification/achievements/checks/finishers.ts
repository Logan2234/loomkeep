import { DAY_MS } from "../../../common/date.util";
import type { PrismaService } from "../../../prisma/prisma.service";

import type { AchievementCheckResult } from "../types";
import { behaviourUser, LOYAL_TIMES } from "./shared";

/** "cult_film": one movie watched LOYAL_TIMES times — its first watch plus rewatches. */
export async function checkCultFilm(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const replays = await prisma.movieReplay.groupBy({
    by: ["mediaEntryId"],
    where: {
      mediaEntry: {
        userId,
        status: "COMPLETED",
        mediaItem: { type: "MOVIE" },
      },
    },
    _count: { _all: true },
  });
  return {
    unlocked: replays.some((r) => r._count._all >= LOYAL_TIMES - 1),
  };
}

/** "bedside_book": one book read to the end LOYAL_TIMES times. */
export async function checkBedsideBook(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const readings = await prisma.bookReading.groupBy({
    by: ["bookEntryId"],
    where: { status: "COMPLETED", bookEntry: { userId } },
    _count: { _all: true },
  });
  return { unlocked: readings.some((r) => r._count._all >= LOYAL_TIMES) };
}

/** "comfort_game": one game finished LOYAL_TIMES times. */
export async function checkComfortGame(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const playthroughs = await prisma.gamePlaythrough.groupBy({
    by: ["gameEntryId"],
    where: { status: "COMPLETED", gameEntry: { userId } },
    _count: { _all: true },
  });
  return { unlocked: playthroughs.some((p) => p._count._all >= LOYAL_TIMES) };
}

/** "repeat_album": one album listened LOYAL_TIMES times — its first listen plus relistens. */
export async function checkRepeatAlbum(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const relistens = await prisma.musicRelisten.groupBy({
    by: ["musicEntryId"],
    where: { musicEntry: { userId, status: "LISTENED" } },
    _count: { _all: true },
  });
  return {
    unlocked: relistens.some((r) => r._count._all >= LOYAL_TIMES - 1),
  };
}

/** "worth_the_wait" (secret): a work finished a year or more after it was added. */
export async function checkWorthTheWait(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await behaviourUser(prisma, userId);
  if (!user) return { unlocked: false };

  // Two columns of one row can't be compared in a Prisma filter: read the
  // finished entries and compare here.
  const where = { userId, finishedAt: { gte: user.createdAt } };
  const select = { createdAt: true, finishedAt: true };
  const [media, games, books, albums, podcasts] = await Promise.all([
    prisma.mediaEntry.findMany({ where, select }),
    prisma.gameEntry.findMany({ where, select }),
    prisma.bookEntry.findMany({ where, select }),
    prisma.musicEntry.findMany({ where, select }),
    prisma.podcastEntry.findMany({ where, select }),
  ]);
  const unlocked = [...media, ...games, ...books, ...albums, ...podcasts].some(
    (e) =>
      e.finishedAt !== null &&
      e.finishedAt.getTime() - e.createdAt.getTime() >= 365 * DAY_MS,
  );
  return { unlocked };
}

/**
 * "full_circle": the very first title the user ever tracked (earliest
 * created, across MEDIA/GAMES/BOOKS/MUSIC) has a replay row. Series/anime
 * aren't included as a possible "first title" here — there's no "series
 * refinished a second time" signal in the data model beyond individual
 * episode rewatches, unlike movies/games/books/albums which have a dedicated
 * replay table.
 */
export async function checkFullCircle(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const [firstMedia, firstGame, firstBook, firstAlbum] = await Promise.all([
    prisma.mediaEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true },
    }),
    prisma.gameEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true },
    }),
    prisma.bookEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true },
    }),
    prisma.musicEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true },
    }),
  ]);

  const candidates = (
    [
      firstMedia && { ...firstMedia, kind: "media" as const },
      firstGame && { ...firstGame, kind: "game" as const },
      firstBook && { ...firstBook, kind: "book" as const },
      firstAlbum && { ...firstAlbum, kind: "album" as const },
    ] as const
  ).filter((c): c is NonNullable<typeof c> => !!c);
  if (candidates.length === 0) return { unlocked: false };

  const first = [...candidates].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  )[0];

  if (first.kind === "media") {
    const replay = await prisma.movieReplay.findFirst({
      where: { mediaEntryId: first.id },
      select: { id: true },
    });
    return { unlocked: replay !== null };
  }

  if (first.kind === "game") {
    const replay = await prisma.gamePlaythrough.findFirst({
      where: { gameEntryId: first.id, status: "COMPLETED", number: { gt: 1 } },
      select: { id: true },
    });
    return { unlocked: replay !== null };
  }

  if (first.kind === "album") {
    const relisten = await prisma.musicRelisten.findFirst({
      where: { musicEntryId: first.id },
      select: { id: true },
    });
    return { unlocked: relisten !== null };
  }

  const replay = await prisma.bookReading.findFirst({
    where: { bookEntryId: first.id, status: "COMPLETED", number: { gt: 1 } },
    select: { id: true },
  });
  return { unlocked: replay !== null };
}

const PHOENIX_GAP_MS = 182 * DAY_MS;

/** Whether two consecutive dates, in ascending order, sit PHOENIX_GAP_MS or more apart. */
function hasPhoenixGap(dates: Date[]): boolean {
  return dates.some(
    (date, i) =>
      i > 0 && date.getTime() - dates[i - 1].getTime() >= PHOENIX_GAP_MS,
  );
}

/**
 * "phoenix": one series, book or game finished after lying untouched for
 * six months (182 days) or more along the way — unlike welcome_back, the gap
 * is on that one work, not on the whole account. Only what was logged here
 * counts (dated after sign-up, no imported session), so an import can't
 * manufacture the gap.
 */
export async function checkPhoenix(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await behaviourUser(prisma, userId);
  if (!user) return { unlocked: false };
  const since = user.createdAt;
  const loggedSessions = {
    where: { occurredAt: { gte: since }, source: { not: "IMPORT" as const } },
    select: { occurredAt: true },
    orderBy: { occurredAt: "asc" as const },
  };

  const [readings, playthroughs, series] = await Promise.all([
    prisma.bookReading.findMany({
      where: {
        status: "COMPLETED",
        finishedAt: { gte: since },
        bookEntry: { userId },
      },
      select: { finishedAt: true, sessions: loggedSessions },
    }),
    prisma.gamePlaythrough.findMany({
      where: {
        status: "COMPLETED",
        finishedAt: { gte: since },
        gameEntry: { userId },
      },
      select: { finishedAt: true, sessions: loggedSessions },
    }),
    prisma.mediaEntry.findMany({
      where: {
        userId,
        status: "COMPLETED",
        mediaItem: { type: { in: ["SERIES", "ANIME"] } },
      },
      select: { mediaItemId: true },
    }),
  ]);

  // The finish itself closes the cycle: a pause right before the last
  // session counts as much as one in the middle.
  const cycles = [...readings, ...playthroughs].map((cycle) => [
    ...cycle.sessions.map((s) => s.occurredAt),
    ...(cycle.finishedAt ? [cycle.finishedAt] : []),
  ]);
  if (cycles.some(hasPhoenixGap)) return { unlocked: true };
  if (series.length === 0) return { unlocked: false };

  const watches = await prisma.episodeWatch.findMany({
    where: {
      userId,
      watchedAt: { gte: since },
      episode: {
        season: {
          mediaItemId: { in: series.map((s) => s.mediaItemId) },
          number: { gt: 0 },
        },
      },
    },
    select: {
      watchedAt: true,
      episode: { select: { season: { select: { mediaItemId: true } } } },
    },
    orderBy: { watchedAt: "asc" },
  });
  const byWork = new Map<string, Date[]>();

  for (const watch of watches) {
    if (!watch.watchedAt) continue;
    const key = watch.episode.season.mediaItemId;
    byWork.set(key, [...(byWork.get(key) ?? []), watch.watchedAt]);
  }

  return { unlocked: [...byWork.values()].some(hasPhoenixGap) };
}

import { localDay } from "../../../common/local-day.util";

import type { PrismaService } from "../../../prisma/prisma.service";

import type { AchievementCheckResult } from "../types";
import {
  behaviourUser,
  checkCountTier,
  HORROR_GENRES,
  knownWatchDates,
  movieWatchTimestamps,
} from "./shared";

const OCTOBER = 9;

/** "halloween" tiers: the most horror movies/episodes watched in one October (UTC month, like decadeOf/computeDecadeHistogram elsewhere). */
export const checkHalloweenTier = (target: number) =>
  checkCountTier(async (prisma, userId) => {
    const user = await behaviourUser(prisma, userId);
    if (!user) return 0;

    const [horrorEpisodeWatches, horrorMovieDates] = await Promise.all([
      prisma.episodeWatch.findMany({
        where: {
          userId,
          watchedAt: { gte: user.createdAt },
          episode: {
            season: { mediaItem: { genres: { hasSome: HORROR_GENRES } } },
          },
        },
        select: { watchedAt: true },
      }),
      movieWatchTimestamps(
        prisma,
        userId,
        { genres: { hasSome: HORROR_GENRES } },
        user.createdAt,
      ),
    ]);

    const perYear = new Map<number, number>();

    for (const date of [
      ...knownWatchDates(horrorEpisodeWatches),
      ...horrorMovieDates,
    ]) {
      if (date.getUTCMonth() !== OCTOBER) continue;
      const year = date.getUTCFullYear();
      perYear.set(year, (perYear.get(year) ?? 0) + 1);
    }

    return Math.max(0, ...perYear.values());
  }, target);

/** "new_year_finish" (secret): a work finished on January 1st, local time. */
export async function checkNewYearFinish(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await behaviourUser(prisma, userId);
  if (!user) return { unlocked: false };

  const where = { userId, finishedAt: { gte: user.createdAt } };
  const [media, games, books, albums, podcasts] = await Promise.all([
    prisma.mediaEntry.findMany({ where, select: { finishedAt: true } }),
    prisma.gameEntry.findMany({ where, select: { finishedAt: true } }),
    prisma.bookEntry.findMany({ where, select: { finishedAt: true } }),
    prisma.musicEntry.findMany({ where, select: { finishedAt: true } }),
    prisma.podcastEntry.findMany({ where, select: { finishedAt: true } }),
  ]);

  const dates = [...media, ...games, ...books, ...albums, ...podcasts]
    .map((r) => r.finishedAt)
    .filter((date): date is Date => date !== null);
  const unlocked = dates.some((d) => {
    const day = localDay(user.timezone, d);
    return day !== null && day.endsWith("-01-01");
  });
  return { unlocked };
}

/** "anniversary": some activity logged on the same month/day as account creation, a later year. */
export async function checkAnniversary(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true, timezone: true },
  });
  if (!user) return { unlocked: false };

  const createdDay = localDay(user.timezone, user.createdAt);
  if (!createdDay) return { unlocked: false };
  const monthDay = createdDay.slice(5);

  const [watches, comments, reviews] = await Promise.all([
    prisma.episodeWatch.findMany({
      where: { userId },
      select: { watchedAt: true },
    }),
    prisma.comment.findMany({
      where: { authorId: userId },
      select: { createdAt: true },
    }),
    prisma.review.findMany({ where: { userId }, select: { createdAt: true } }),
  ]);

  const dates = [
    ...knownWatchDates(watches),
    ...comments.map((c) => c.createdAt),
    ...reviews.map((r) => r.createdAt),
  ];

  const unlocked = dates.some((d) => {
    const day = localDay(user.timezone, d);
    return day !== null && day !== createdDay && day.slice(5) === monthDay;
  });
  return { unlocked };
}

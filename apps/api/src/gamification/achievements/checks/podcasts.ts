import { localDay } from "../../../common/local-day.util";
import {
  mostEpisodesOfOneShow,
  podcastListenTotals,
} from "../../../podcasts/podcast-listens.queries";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AchievementCheckResult } from "../types";
import { behaviourUser, checkCountTier, MARATHON_SPREAD_MS } from "./shared";

/** "podcast_listener" tiers: every listen, undated ones included. */
export const checkPodcastListenerTier = (target: number) =>
  checkCountTier(
    (prisma, userId) => prisma.podcastListen.count({ where: { userId } }),
    target,
  );

export async function checkFirstPodcastEpisode(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const count = await prisma.podcastListen.count({ where: { userId } });
  return { unlocked: count >= 1 };
}

/** "podcast_hours" tiers: an episode whose feed gives no length adds none. */
export const checkPodcastHoursTier = (target: number) =>
  checkCountTier(async (prisma, userId) => {
    const { seconds } = await podcastListenTotals(prisma, userId, null);
    return Math.floor(seconds / 3600);
  }, target);

/** "faithful_listener": that many different episodes of one show. */
export const checkFaithfulListener = checkCountTier(mostEpisodesOfOneShow, 100);

const MARATHON_SECONDS = 5 * 3600;

/**
 * "podcast_marathon" (secret): five hours of episodes in one local day,
 * ticked over MARATHON_SPREAD_MS at least.
 */
export async function checkPodcastMarathon(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await behaviourUser(prisma, userId);
  if (!user) return { unlocked: false };

  const listens = await prisma.podcastListen.findMany({
    where: { userId, listenedAt: { gte: user.createdAt } },
    select: { listenedAt: true, episode: { select: { durationSec: true } } },
  });
  const days = Map.groupBy(listens, (listen) =>
    localDay(user.timezone, listen.listenedAt!),
  );
  const unlocked = [...days.values()].some((day) => {
    const times = day.map((listen) => listen.listenedAt!.getTime());
    const seconds = day.reduce(
      (sum, { episode }) => sum + (episode.durationSec ?? 0),
      0,
    );
    return (
      seconds >= MARATHON_SECONDS &&
      Math.max(...times) - Math.min(...times) >= MARATHON_SPREAD_MS
    );
  });
  return { unlocked };
}

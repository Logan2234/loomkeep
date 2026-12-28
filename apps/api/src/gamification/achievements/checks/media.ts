import { utcYearRange } from "../../../common/date.util";

import { localDay } from "../../../common/local-day.util";

import type { PrismaService } from "../../../prisma/prisma.service";

import { computeOnboardingDoneMap } from "../../onboarding/onboarding.util";
import type { AchievementCheckResult } from "../types";
import {
  behaviourUser,
  checkCountTier,
  distinctDecades,
  distinctGenres,
  knownWatchDates,
} from "./shared";

/** "first_episode": at least one EpisodeWatch exists for the user. */
export async function checkFirstEpisode(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const watch = await prisma.episodeWatch.findFirst({
    where: { userId },
    select: { id: true },
  });
  return { unlocked: watch !== null };
}

/**
 * Shared core of the three "cinephile" tiers — only the threshold differs.
 * Movies watched = MediaEntry rows at status COMPLETED whose MediaItem is
 * type MOVIE.
 */
export function checkCinephileTier(target: number) {
  return async (
    prisma: PrismaService,
    userId: string,
  ): Promise<AchievementCheckResult> => {
    const current = await prisma.mediaEntry.count({
      where: { userId, status: "COMPLETED", mediaItem: { type: "MOVIE" } },
    });
    return { unlocked: current >= target, progress: { current, target } };
  };
}

export const checkEpisodeWatcherTier = (target: number) =>
  checkCountTier(
    (prisma, userId) => prisma.episodeWatch.count({ where: { userId } }),
    target,
  );

const MARATHON_EPISODES = 10;
// A whole season ticked at once dates every episode of the same instant: that
// is catching up on a list, not a day spent watching.
const MARATHON_SPREAD_MS = 2 * 60 * 60 * 1000;

/**
 * "marathon" tiers: local calendar days with MARATHON_EPISODES episodes or
 * more, ticked over MARATHON_SPREAD_MS at least.
 */
export const checkMarathonTier = (target: number) =>
  checkCountTier(async (prisma, userId) => {
    const user = await behaviourUser(prisma, userId);
    if (!user) return 0;

    const watches = await prisma.episodeWatch.findMany({
      where: { userId, watchedAt: { gte: user.createdAt } },
      select: { watchedAt: true },
    });

    const perDay = new Map<string, number[]>();

    for (const watchedAt of knownWatchDates(watches)) {
      const day = localDay(user.timezone, watchedAt);
      if (!day) continue;
      const times = perDay.get(day) ?? [];
      times.push(watchedAt.getTime());
      perDay.set(day, times);
    }

    return [...perDay.values()].filter(
      (times) =>
        times.length >= MARATHON_EPISODES &&
        Math.max(...times) - Math.min(...times) >= MARATHON_SPREAD_MS,
    ).length;
  }, target);

export function checkDecadesTier(target: number) {
  return async (
    prisma: PrismaService,
    userId: string,
  ): Promise<AchievementCheckResult> => {
    const current = await distinctDecades(prisma, userId);
    return { unlocked: current >= target, progress: { current, target } };
  };
}

export function checkGenresTier(target: number) {
  return async (
    prisma: PrismaService,
    userId: string,
  ): Promise<AchievementCheckResult> => {
    const current = await distinctGenres(prisma, userId);
    return { unlocked: current >= target, progress: { current, target } };
  };
}

/**
 * "world_tour" tiers (GAM-03): distinct countries of origin among finished
 * films and series. A co-production counts each of its countries.
 */
export function checkWorldTourTier(target: number) {
  return async (
    prisma: PrismaService,
    userId: string,
  ): Promise<AchievementCheckResult> => {
    const entries = await prisma.mediaEntry.findMany({
      where: { userId, status: "COMPLETED" },
      select: { mediaItem: { select: { originCountries: true } } },
    });
    const current = new Set(entries.flatMap((e) => e.mediaItem.originCountries))
      .size;
    return { unlocked: current >= target, progress: { current, target } };
  };
}

/** "omnivore": at least one tracked title (any status) in every one of the 4 tracked domains. */
export async function checkOmnivore(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const [media, games, books, music] = await Promise.all([
    prisma.mediaEntry.count({ where: { userId } }),
    prisma.gameEntry.count({ where: { userId } }),
    prisma.bookEntry.count({ where: { userId } }),
    prisma.musicEntry.count({ where: { userId } }),
  ]);
  const current = [media, games, books, music].filter((c) => c > 0).length;
  return { unlocked: current === 4, progress: { current, target: 4 } };
}

/** "big_screen" tiers: series/anime with 5+ real seasons (season 0 excluded), COMPLETED. */
export const checkBigScreenTier = (target: number) =>
  checkCountTier(async (prisma, userId) => {
    const entries = await prisma.mediaEntry.findMany({
      where: {
        userId,
        status: "COMPLETED",
        mediaItem: { type: { in: ["SERIES", "ANIME"] } },
      },
      select: {
        mediaItem: {
          select: {
            seasons: { where: { number: { gt: 0 } }, select: { id: true } },
          },
        },
      },
    });
    return entries.filter((e) => e.mediaItem.seasons.length >= 5).length;
  }, target);

/**
 * "well_rounded": 10+ finished titles in each of MEDIA/GAMES/BOOKS/MUSIC.
 */
export async function checkWellRounded(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const [media, games, books, music] = await Promise.all([
    prisma.mediaEntry.count({ where: { userId, status: "COMPLETED" } }),
    prisma.gameEntry.count({ where: { userId, status: "COMPLETED" } }),
    prisma.bookEntry.count({ where: { userId, status: "READ" } }),
    prisma.musicEntry.count({ where: { userId, status: "LISTENED" } }),
  ]);
  const current = [media, games, books, music].filter((c) => c >= 10).length;
  return { unlocked: current >= 4, progress: { current, target: 4 } };
}

/** "contemporary": a completed movie released the same year as the user's own birth year. */
export async function checkContemporary(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { birthDate: true },
  });
  if (!user?.birthDate) return { unlocked: false };

  const birthYear = user.birthDate.getUTCFullYear();
  const match = await prisma.mediaEntry.findFirst({
    where: {
      userId,
      status: "COMPLETED",
      mediaItem: {
        type: "MOVIE",
        releaseDate: utcYearRange(birthYear),
      },
    },
    select: { id: true },
  });
  return { unlocked: match !== null };
}

/**
 * "premiere_seance" (G8): every applicable step of the gamified onboarding
 * checklist is done or skipped. Reuses `computeOnboardingDoneMap` — the
 * exact function `OnboardingService` itself calls — plus the user's stored
 * `onboardingSkippedSteps`, so this check and the checklist the user sees
 * can never disagree on what counts as finished. A social step that never
 * applied on this deployment is already recorded as skipped by
 * `OnboardingService` before this ever runs, so this needs no feature-flag
 * awareness of its own.
 */
export async function checkPremiereSeance(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const onboarding = await prisma.userOnboarding.findUnique({
    where: { userId },
    select: { skippedSteps: true },
  });
  const doneMap = await computeOnboardingDoneMap(prisma, userId);
  const unlocked = Object.entries(doneMap).every(
    ([key, done]) => done || (onboarding?.skippedSteps ?? []).includes(key),
  );
  return { unlocked };
}

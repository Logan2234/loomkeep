import { utcYearRange } from "../../../common/date.util";

import { localDay } from "../../../common/local-day.util";

import type { PrismaService } from "../../../prisma/prisma.service";

import type { WorkDomain } from "@loomkeep/shared/catalog";
import { computeOnboardingDoneMap } from "../../onboarding/onboarding.util";
import type { AchievementCheck, AchievementCheckResult } from "../types";
import {
  behaviourUser,
  checkCountTier,
  distinctDecades,
  distinctGenres,
  knownWatchDates,
  MARATHON_SPREAD_MS,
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

const tracked = (prisma: PrismaService, userId: string) =>
  ({
    MEDIA: () => prisma.mediaEntry.count({ where: { userId } }),
    GAMES: () => prisma.gameEntry.count({ where: { userId } }),
    BOOKS: () => prisma.bookEntry.count({ where: { userId } }),
    MUSIC: () => prisma.musicEntry.count({ where: { userId } }),
    PODCASTS: () => prisma.podcastEntry.count({ where: { userId } }),
  }) satisfies Record<WorkDomain, () => Promise<number>>;

const finished = (prisma: PrismaService, userId: string) =>
  ({
    MEDIA: () =>
      prisma.mediaEntry.count({ where: { userId, status: "COMPLETED" } }),
    GAMES: () =>
      prisma.gameEntry.count({ where: { userId, status: "COMPLETED" } }),
    BOOKS: () => prisma.bookEntry.count({ where: { userId, status: "READ" } }),
    MUSIC: () =>
      prisma.musicEntry.count({ where: { userId, status: "LISTENED" } }),
    PODCASTS: () =>
      prisma.podcastEntry.count({ where: { userId, status: "LISTENED" } }),
  }) satisfies Record<WorkDomain, () => Promise<number>>;

/**
 * Asked in every domain the instance offers, so a self-host without a
 * catalogue's key can still earn it; never in the account's own choice, which
 * would hand it over for turning domains off. Two at least: one alone spans
 * nothing.
 */
async function checkEveryDomain(
  counts: Record<WorkDomain, () => Promise<number>>,
  domains: WorkDomain[],
  atLeast: number,
): Promise<AchievementCheckResult> {
  const totals = await Promise.all(domains.map((domain) => counts[domain]()));
  const current = totals.filter((total) => total >= atLeast).length;
  const target = Math.max(2, domains.length);
  return { unlocked: current >= target, progress: { current, target } };
}

/** "omnivore": at least one tracked title (any status) in every domain. */
export const checkOmnivore: AchievementCheck = (prisma, userId, { domains }) =>
  checkEveryDomain(tracked(prisma, userId), domains, 1);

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

/** "well_rounded": 10+ finished titles in every domain. */
export const checkWellRounded: AchievementCheck = (
  prisma,
  userId,
  { domains },
) => checkEveryDomain(finished(prisma, userId), domains, 10);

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

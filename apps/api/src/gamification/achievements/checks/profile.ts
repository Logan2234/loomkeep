import { DAY_MS } from "../../../common/date.util";
import type { PrismaService } from "../../../prisma/prisma.service";

import type { AchievementCheckResult } from "../types";
import { MEDIA_OWNERSHIP_STATUSES } from "./shared";

export async function checkLockedDown(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const mfa = await prisma.userMfa.findUnique({
    where: { userId },
    select: { totpEnabled: true },
  });
  return { unlocked: mfa?.totpEnabled === true };
}

/** "member_since" tiers: account age in days (1 month / 1 year / 5 years). */
export function checkMemberSinceTier(days: number) {
  return async (
    prisma: PrismaService,
    userId: string,
  ): Promise<AchievementCheckResult> => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });
    if (!user) return { unlocked: false };
    const elapsedDays = Math.floor(
      (Date.now() - user.createdAt.getTime()) / DAY_MS,
    );
    return {
      unlocked: elapsedDays >= days,
      progress: { current: Math.min(elapsedDays, days), target: days },
    };
  };
}

export async function checkFreshStart(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const run = await prisma.importRun.findFirst({
    where: { userId, status: "SUCCESS" },
    select: { id: true },
  });
  return { unlocked: run !== null };
}

export async function checkProfileComplete(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUpdatedAt: true, bio: true },
  });
  const unlocked = !!user?.avatarUpdatedAt && !!user.bio?.trim();
  return { unlocked };
}

/**
 * "no_favorites" (secret): 100+ titles tracked across every domain, none of
 * them ever favorited.
 */
export async function checkNoFavorites(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const [
    mediaTotal,
    gameTotal,
    bookTotal,
    musicTotal,
    podcastTotal,
    mediaFav,
    gameFav,
    bookFav,
    musicFav,
    podcastFav,
  ] = await Promise.all([
    prisma.mediaEntry.count({ where: { userId } }),
    prisma.gameEntry.count({ where: { userId } }),
    prisma.bookEntry.count({ where: { userId } }),
    prisma.musicEntry.count({ where: { userId } }),
    prisma.podcastEntry.count({ where: { userId } }),
    prisma.mediaEntry.count({ where: { userId, favorite: true } }),
    prisma.gameEntry.count({ where: { userId, favorite: true } }),
    prisma.bookEntry.count({ where: { userId, favorite: true } }),
    prisma.musicEntry.count({ where: { userId, favorite: true } }),
    prisma.podcastEntry.count({ where: { userId, favorite: true } }),
  ]);
  const total = mediaTotal + gameTotal + bookTotal + musicTotal + podcastTotal;
  const favorited = mediaFav + gameFav + bookFav + musicFav + podcastFav;
  return { unlocked: total >= 100 && favorited === 0 };
}

/**
 * "full_inventory": every MediaOwnershipStatus value used at least once.
 * Scoped to the MEDIA domain — GAMES/BOOKS/MUSIC each have their own,
 * differently-shaped ownership enum (see the Prisma schema), so a single
 * transversal "every status across every domain" reading doesn't have one
 * coherent target set.
 */
export async function checkFullInventory(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const rows = await prisma.mediaEntry.findMany({
    where: { userId, ownershipStatus: { not: "NONE" } },
    select: { ownershipStatus: true },
    distinct: ["ownershipStatus"],
  });
  const covered = new Set<string>(rows.map((r) => r.ownershipStatus));
  const current = MEDIA_OWNERSHIP_STATUSES.filter((s) => covered.has(s)).length;
  return {
    unlocked: current === MEDIA_OWNERSHIP_STATUSES.length,
    progress: { current, target: MEDIA_OWNERSHIP_STATUSES.length },
  };
}

/** "guilty_pleasure": a whole series/anime completed, rated 1-3 by the user. */
export async function checkGuiltyPleasure(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const entries = await prisma.mediaEntry.findMany({
    where: {
      userId,
      status: "COMPLETED",
      mediaItem: { type: { in: ["SERIES", "ANIME"] } },
    },
    select: { mediaItemId: true },
  });
  if (entries.length === 0) return { unlocked: false };

  const review = await prisma.review.findFirst({
    where: {
      userId,
      targetType: "MEDIA",
      targetId: { in: entries.map((e) => e.mediaItemId) },
      rating: { gte: 1, lte: 3 },
    },
    select: { id: true },
  });
  return { unlocked: review !== null };
}

/**
 * "hidden_gem": a tracked title (any domain) that no other user has tracked —
 * an entry of the user's whose work has every one of its entries owned by the
 * user, i.e. only this one. One query per domain (an anti-join on the
 * `*ItemId` indexes) instead of one count per title tracked: this runs for
 * every account in the nightly sweep.
 */
export async function checkHiddenGem(
  prisma: PrismaService,
  userId: string,
): Promise<AchievementCheckResult> {
  const select = { id: true } as const;
  const onlyTrackedBy = { entries: { every: { userId } } };
  const found = await Promise.all([
    prisma.mediaEntry.findFirst({
      where: { userId, mediaItem: onlyTrackedBy },
      select,
    }),
    prisma.gameEntry.findFirst({
      where: { userId, gameItem: onlyTrackedBy },
      select,
    }),
    prisma.bookEntry.findFirst({
      where: { userId, bookItem: onlyTrackedBy },
      select,
    }),
  ]);

  return { unlocked: found.some((entry) => entry !== null) };
}

import { WORK_DOMAINS } from "@loomkeep/shared/catalog";
import { XpReason } from "@loomkeep/shared/enums";
import { Prisma, PrismaClient } from "@prisma/client";
import { ACHIEVEMENT_LIST } from "../../src/gamification/achievements/registry";
import { XP_RULES } from "../../src/gamification/xp-rules";
import { resolveXpSubjects } from "../../src/gamification/xp-subject.util";
import type { PrismaService } from "../../src/prisma/prisma.service";
import { daysAgo } from "./helpers";
import type { Users } from "./users";

interface Credit {
  reason: XpReason;
  sourceId: string;
  createdAt: Date;
  amount?: number;
}

/**
 * What the live listeners would have credited for the seeded rows. Every
 * source is a real row, or the nightly reconciliation would revoke the entry.
 */
async function creditsOf(
  prisma: PrismaClient,
  userId: string,
): Promise<Credit[]> {
  const [watches, movies, replays, playthroughs, readings, albums] =
    await Promise.all([
      prisma.episodeWatch.findMany({ where: { userId } }),
      prisma.mediaEntry.findMany({
        where: { userId, status: "COMPLETED", mediaItem: { type: "MOVIE" } },
      }),
      prisma.movieReplay.findMany({ where: { mediaEntry: { userId } } }),
      prisma.gamePlaythrough.findMany({
        where: { gameEntry: { userId }, status: "COMPLETED" },
      }),
      prisma.bookReading.findMany({
        where: { bookEntry: { userId }, status: "COMPLETED" },
      }),
      prisma.musicEntry.findMany({ where: { userId, status: "LISTENED" } }),
    ]);
  const [reviews, comments, lists] = await Promise.all([
    prisma.review.findMany({ where: { userId } }),
    prisma.comment.findMany({ where: { authorId: userId, deletedAt: null } }),
    prisma.list.findMany({ where: { userId } }),
  ]);

  const credit = (
    reason: XpReason,
    sourceId: string,
    createdAt: Date | null,
  ): Credit => ({ reason, sourceId, createdAt: createdAt ?? daysAgo(30) });

  return [
    ...watches.map((w) => credit(XpReason.EPISODE_WATCHED, w.id, w.watchedAt)),
    ...movies.map((m) => credit(XpReason.MOVIE_WATCHED, m.id, m.finishedAt)),
    ...replays.map((r) => credit(XpReason.MOVIE_REPLAYED, r.id, r.finishedAt)),
    ...playthroughs.map((p) =>
      credit(
        p.number === 1 ? XpReason.GAME_FINISHED : XpReason.GAME_REPLAYED,
        p.id,
        p.finishedAt,
      ),
    ),
    ...readings.map((r) =>
      credit(
        r.number === 1 ? XpReason.BOOK_FINISHED : XpReason.BOOK_REPLAYED,
        r.id,
        r.finishedAt,
      ),
    ),
    ...albums.map((a) => credit(XpReason.ALBUM_LISTENED, a.id, a.finishedAt)),
    ...reviews.map((r) => credit(XpReason.WORK_RATED, r.id, r.createdAt)),
    ...comments
      .filter((c) => (c.text?.trim().length ?? 0) >= 15)
      .map((c) => credit(XpReason.COMMENT_POSTED, c.id, c.createdAt)),
    ...lists.map((l) => credit(XpReason.LIST_CREATED, l.id, l.createdAt)),
  ];
}

function withinDailyCaps(credits: Credit[]): Credit[] {
  const perDay = new Map<string, number>();

  return credits.filter((credit) => {
    const cap = XP_RULES[credit.reason].dailyCap;
    const key = `${credit.reason}:${credit.createdAt.toISOString().slice(0, 10)}`;
    const count = (perDay.get(key) ?? 0) + 1;
    perDay.set(key, count);
    return cap === undefined || count <= cap;
  });
}

async function writeCredits(
  prisma: PrismaClient,
  userId: string,
  credits: Credit[],
): Promise<void> {
  const byReason = new Map<XpReason, Credit[]>();

  for (const credit of credits) {
    byReason.set(credit.reason, [
      ...(byReason.get(credit.reason) ?? []),
      credit,
    ]);
  }

  for (const [reason, batch] of byReason) {
    const rule = XP_RULES[reason];
    const subjects = await resolveXpSubjects(
      prisma as unknown as PrismaService,
      rule.sourceType,
      batch.map((credit) => credit.sourceId),
    );

    await prisma.xpEntry.createMany({
      data: batch.map((credit) => {
        const subject = subjects.get(credit.sourceId);
        return {
          userId,
          reason,
          sourceType: rule.sourceType,
          sourceId: credit.sourceId,
          amount: credit.amount ?? rule.amount!,
          createdAt: credit.createdAt,
          title: subject?.title ?? null,
          href: subject?.href ?? null,
          data: (subject?.data ?? {}) as Prisma.InputJsonValue,
        };
      }),
    });
  }
}

export async function seedGamification(
  prisma: PrismaClient,
  users: Users,
): Promise<void> {
  for (const user of Object.values(users)) {
    await writeCredits(
      prisma,
      user.id,
      withinDailyCaps(await creditsOf(prisma, user.id)),
    );

    // The app's own checks: only what the seeded data really earns.
    const unlocked: Credit[] = [];

    for (const [index, definition] of ACHIEVEMENT_LIST.entries()) {
      const result = await definition.check(
        prisma as unknown as PrismaService,
        user.id,
        { domains: [...WORK_DOMAINS] },
      );

      if (!result.unlocked) continue;

      const unlockedAt = daysAgo(2 + ((index * 7) % 90));
      const row = await prisma.userAchievement.create({
        data: {
          userId: user.id,
          key: definition.key,
          unlockedAt,
          // Already seen: otherwise each one pops up at the next sign-in.
          displayedAt: unlockedAt,
        },
      });
      unlocked.push({
        reason: XpReason.ACHIEVEMENT_UNLOCKED,
        sourceId: row.id,
        createdAt: unlockedAt,
        amount: definition.xpAward,
      });
    }

    await writeCredits(prisma, user.id, unlocked);

    const total = await prisma.xpEntry.aggregate({
      where: { userId: user.id },
      _sum: { amount: true },
    });
    await prisma.userScore.create({
      data: { userId: user.id, xp: total._sum.amount ?? 0 },
    });

    const badges = await prisma.userAchievement.findMany({
      where: {
        userId: user.id,
        key: {
          in: ACHIEVEMENT_LIST.filter(({ secret }) => !secret).map(
            ({ key }) => key,
          ),
        },
      },
      orderBy: { unlockedAt: "desc" },
      take: 3,
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { equippedBadgeKeys: badges.map((badge) => badge.key) },
    });
  }
}

import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

/** Listens counted together; `seconds` adds up those whose length is known. */
export interface ListenTotals {
  listens: number;
  timedListens: number;
  seconds: number;
}

const TOTALS = Prisma.sql`
  COUNT(*)::int AS "listens",
  COUNT(episode."durationSec")::int AS "timedListens",
  COALESCE(SUM(episode."durationSec"), 0)::float8 AS "seconds"
`;

const listensOf = (userId: string) => Prisma.sql`
  FROM "PodcastListen" listen
  JOIN "PodcastEpisode" episode ON episode."id" = listen."episodeId"
  WHERE listen."userId" = ${userId}
`;

/** Every listen of the member, or only those dated `within`. */
export async function podcastListenTotals(
  prisma: PrismaService,
  userId: string,
  within: { gte: Date; lt: Date } | null,
): Promise<ListenTotals> {
  const period = within
    ? Prisma.sql`AND listen."listenedAt" >= ${within.gte}
                 AND listen."listenedAt" < ${within.lt}`
    : Prisma.empty;
  const [totals] = await prisma.$queryRaw<ListenTotals[]>`
    SELECT ${TOTALS} ${listensOf(userId)} ${period}
  `;
  return totals;
}

/** The member's most listened shows, by time then by episodes. */
export function mostListenedShows(
  prisma: PrismaService,
  userId: string,
  limit: number,
): Promise<(ListenTotals & { itemId: string })[]> {
  return prisma.$queryRaw`
    SELECT episode."podcastItemId" AS "itemId", ${TOTALS}
    ${listensOf(userId)}
    GROUP BY episode."podcastItemId"
    ORDER BY "seconds" DESC, "listens" DESC, "itemId"
    LIMIT ${limit}
  `;
}

/** Dated listens per UTC month (`YYYY-MM`), ascending. */
export function podcastListensByMonth(
  prisma: PrismaService,
  userId: string,
): Promise<{ month: string; count: number }[]> {
  return prisma.$queryRaw`
    SELECT to_char(listen."listenedAt", 'YYYY-MM') AS "month",
           COUNT(*)::int AS "count"
    ${listensOf(userId)} AND listen."listenedAt" IS NOT NULL
    GROUP BY 1
    ORDER BY 1
  `;
}

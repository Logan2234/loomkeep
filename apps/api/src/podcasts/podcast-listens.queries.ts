import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { LATE_FROM } from "./podcast-backlog.queries";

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

/** Every listen of the member to one show. */
export async function showListenTotals(
  prisma: PrismaService,
  userId: string,
  podcastItemId: string,
): Promise<ListenTotals> {
  const [totals] = await prisma.$queryRaw<ListenTotals[]>`
    SELECT ${TOTALS} ${listensOf(userId)}
    AND episode."podcastItemId" = ${podcastItemId}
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

/** Every show the member listened to, with what to group its listens by. */
export function listenedShows(
  prisma: PrismaService,
  userId: string,
): Promise<(ListenTotals & { author: string | null; genres: string[] })[]> {
  return prisma.$queryRaw`
    SELECT item."author", COALESCE(item."genres", '{}') AS "genres", totals.*
    FROM (
      SELECT episode."podcastItemId" AS "itemId", ${TOTALS}
      ${listensOf(userId)}
      GROUP BY episode."podcastItemId"
    ) totals
    JOIN "PodcastItem" item ON item."id" = totals."itemId"
  `;
}

export interface ReleaseListening {
  /** Episodes the figures below stand on. */
  episodes: number;
  /** Null without an episode. */
  medianHours: number | null;
  withinWeek: number;
}

/**
 * How soon episodes are heard once out. Only those out since the member
 * started the show: its back catalogue says nothing of it. An episode also
 * ticked without a date is left out, its first listen being unknown.
 */
export async function releaseListening(
  prisma: PrismaService,
  userId: string,
): Promise<ReleaseListening> {
  const [row] = await prisma.$queryRaw<ReleaseListening[]>`
    SELECT COUNT(*)::int AS "episodes",
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "hours")::float8
             AS "medianHours",
           COUNT(*) FILTER (WHERE "hours" <= 7 * 24)::int AS "withinWeek"
    FROM (
      SELECT GREATEST(
        EXTRACT(EPOCH FROM MIN(listen."listenedAt") - episode."publishedAt"),
        0
      ) / 3600 AS "hours"
      ${listensOf(userId)}
        AND episode."type" <> 'TRAILER'
        AND EXISTS (
          SELECT 1 FROM "PodcastEntry" entry
          WHERE entry."userId" = ${userId}
            AND entry."podcastItemId" = episode."podcastItemId"
            AND episode."publishedAt" >= ${LATE_FROM}
        )
      GROUP BY episode."id"
      HAVING BOOL_AND(listen."listenedAt" IS NOT NULL)
    ) firsts
  `;
  return row;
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

export interface EpisodeProgress {
  heard: number;
  /** Null when the catalogue doesn't have every episode of the show. */
  total: number | null;
}

/** How many episodes of each show the member heard, trailers aside. */
export async function episodeProgress(
  prisma: PrismaService,
  userId: string,
  podcastItemIds: string[],
): Promise<Map<string, EpisodeProgress>> {
  if (podcastItemIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<(EpisodeProgress & { itemId: string })[]>`
    SELECT item."id" AS "itemId",
           COUNT(DISTINCT listen."episodeId")::int AS "heard",
           CASE WHEN item."hasOlderEpisodes" THEN NULL
                ELSE COUNT(DISTINCT episode."id")::int
           END AS "total"
    FROM "PodcastItem" item
    JOIN "PodcastEpisode" episode
      ON episode."podcastItemId" = item."id" AND episode."type" <> 'TRAILER'
    LEFT JOIN "PodcastListen" listen
      ON listen."episodeId" = episode."id" AND listen."userId" = ${userId}
    WHERE item."id" IN (${Prisma.join(podcastItemIds)})
    GROUP BY item."id"
  `;
  return new Map(
    rows.map(({ itemId, heard, total }) => [itemId, { heard, total }]),
  );
}

/** How many different episodes of one show the member heard, at most. */
export async function mostEpisodesOfOneShow(
  prisma: PrismaService,
  userId: string,
): Promise<number> {
  const [show] = await prisma.$queryRaw<{ episodes: number }[]>`
    SELECT COUNT(DISTINCT episode."id")::int AS "episodes"
    ${listensOf(userId)}
    GROUP BY episode."podcastItemId"
    ORDER BY 1 DESC
    LIMIT 1
  `;
  return show?.episodes ?? 0;
}

/**
 * The member's entry of a serial show they finished: marked as listened to,
 * with every episode the catalogue has heard, trailers aside. Null for any
 * other, a show that never ends included.
 */
export async function finishedSerialEntry(
  prisma: PrismaService,
  userId: string,
  podcastItemId: string,
): Promise<{ id: string } | null> {
  const episode = {
    podcastItemId,
    type: { not: "TRAILER" },
  } satisfies Prisma.PodcastEpisodeWhereInput;
  const [entry, episodes, unheard] = await Promise.all([
    prisma.podcastEntry.findFirst({
      where: {
        userId,
        podcastItemId,
        status: "LISTENED",
        podcastItem: { serial: true },
      },
      select: { id: true },
    }),
    prisma.podcastEpisode.count({ where: episode }),
    prisma.podcastEpisode.count({
      where: { ...episode, listens: { none: { userId } } },
    }),
  ]);
  return episodes > 0 && unheard === 0 ? entry : null;
}

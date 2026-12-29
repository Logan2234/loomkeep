import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import type { PileItem } from "../work/pile.util";

/** The most shows the home page can show waiting. */
const MAX_SHOWS_TO_LISTEN = 50;

/**
 * The episodes waiting to be heard, joined to their entries: those out since
 * the member started following the show, not its whole past, which would read
 * as hundreds late the day they start. Only a show being listened to has any.
 */
const WAITING_EPISODES = Prisma.sql`
  FROM "PodcastEntry" entry
  JOIN "PodcastEpisode" episode
    ON episode."podcastItemId" = entry."podcastItemId"
    AND episode."publishedAt" >= COALESCE(entry."startedAt", entry."createdAt")
    AND episode."type" <> 'TRAILER'
  WHERE entry."status" = 'LISTENING'
    AND NOT EXISTS (
      SELECT 1 FROM "PodcastListen" listen
      WHERE listen."episodeId" = episode."id"
        AND listen."userId" = entry."userId"
    )
`;

type Row = { id: string; count: number };

const countsOf = (rows: Row[]) =>
  new Map(rows.map((row) => [row.id, row.count]));

/** Of these entries, how many episodes wait for each; one with none is absent. */
export async function episodesToListen(
  prisma: PrismaService,
  entryIds: string[],
): Promise<Map<string, number>> {
  if (entryIds.length === 0) return new Map();
  return countsOf(
    await prisma.$queryRaw<Row[]>`
      SELECT entry."id", COUNT(*)::int AS "count"
      ${WAITING_EPISODES}
      AND entry."id" IN (${Prisma.join(entryIds)})
      GROUP BY entry."id"
    `,
  );
}

/**
 * The shows with episodes waiting, and when the member last listened to each:
 * null when no listen of theirs has a date.
 */
export function lastListensOfWaitingShows(
  prisma: PrismaService,
  userId: string,
): Promise<{ itemId: string; lastListenedAt: Date | null }[]> {
  return prisma.$queryRaw`
    SELECT waiting."itemId", MAX(listen."listenedAt") AS "lastListenedAt"
    FROM (
      SELECT DISTINCT entry."podcastItemId" AS "itemId"
      ${WAITING_EPISODES}
      AND entry."userId" = ${userId}
    ) waiting
    LEFT JOIN "PodcastEpisode" episode
      ON episode."podcastItemId" = waiting."itemId"
    LEFT JOIN "PodcastListen" listen
      ON listen."episodeId" = episode."id" AND listen."userId" = ${userId}
    GROUP BY waiting."itemId"
  `;
}

interface WaitingShow extends Row {
  latestTitle: string;
  latestDurationSec: number | null;
}

/** A member's entries with episodes waiting, the freshest episode first. */
export function showsToListen(
  prisma: PrismaService,
  userId: string,
): Promise<WaitingShow[]> {
  return prisma.$queryRaw<WaitingShow[]>`
    SELECT
      entry."id",
      COUNT(*)::int AS "count",
      (ARRAY_AGG(episode."title" ORDER BY episode."publishedAt" DESC))[1]
        AS "latestTitle",
      (ARRAY_AGG(episode."durationSec" ORDER BY episode."publishedAt" DESC))[1]
        AS "latestDurationSec"
    ${WAITING_EPISODES}
    AND entry."userId" = ${userId}
    GROUP BY entry."id"
    ORDER BY MAX(episode."publishedAt") DESC
    LIMIT ${MAX_SHOWS_TO_LISTEN}
  `;
}

/**
 * What waits in each show the member follows, or in one entry, for the pile.
 * An episode whose feed gave no length counts as its show's average; `amount`
 * is null when none of them has one.
 */
export async function podcastPileItems(
  prisma: PrismaService,
  userId: string,
  entryId?: string,
): Promise<PileItem[]> {
  const shows = await prisma.$queryRaw<
    { count: number; timed: number; averageSec: number | null }[]
  >`
    SELECT COUNT(*)::int AS "count",
           COUNT(episode."durationSec")::int AS "timed",
           AVG(episode."durationSec")::float8 AS "averageSec"
    ${WAITING_EPISODES}
    AND entry."userId" = ${userId}
    ${entryId ? Prisma.sql`AND entry."id" = ${entryId}` : Prisma.empty}
    GROUP BY entry."id"
  `;
  return shows.map(({ count, timed, averageSec }) => ({
    amount: averageSec === null ? null : (averageSec * count) / 60,
    estimated: timed < count,
  }));
}

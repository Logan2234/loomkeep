import { type PodcastEntry, Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import type { PileItem } from "../work/pile.util";

/** The most shows the home page can show waiting. */
const MAX_SHOWS_TO_LISTEN = 50;

/** Episodes count as waiting from there on: the show's start, or its last pick-up. */
export const LATE_FROM = Prisma.sql`
  COALESCE(entry."resumedAt", entry."startedAt", entry."createdAt")
`;

/** {@link LATE_FROM}, of an entry already read. */
export const lateFrom = (
  entry: Pick<PodcastEntry, "resumedAt" | "startedAt" | "createdAt">,
): Date => entry.resumedAt ?? entry.startedAt ?? entry.createdAt;

/**
 * The episodes waiting to be heard, joined to their entries: those out since
 * the member started following the show, not its whole past, which would read
 * as hundreds late the day they start. Only a show being listened to has any.
 */
const WAITING_EPISODES = Prisma.sql`
  FROM "PodcastEntry" entry
  JOIN "PodcastEpisode" episode
    ON episode."podcastItemId" = entry."podcastItemId"
    AND episode."publishedAt" >= ${LATE_FROM}
    AND episode."type" <> 'TRAILER'
  WHERE entry."status" = 'LISTENING'
    AND NOT EXISTS (
      SELECT 1 FROM "PodcastListen" listen
      WHERE listen."episodeId" = episode."id"
        AND listen."userId" = entry."userId"
    )
`;

/** An episode whose feed gave no length counts as its show's average. */
const WAITING_TOTALS = Prisma.sql`
  COUNT(*)::int AS "count",
  COUNT(episode."durationSec")::int AS "timed",
  AVG(episode."durationSec")::float8 AS "averageSec"
`;

interface WaitingRow {
  id: string;
  count: number;
  timed: number;
  averageSec: number | null;
}

/** What waits in a show. */
export interface WaitingEpisodes {
  count: number;
  /** How long they last; null when none has a length. */
  minutes: number | null;
  /** Some have no length: `minutes` is a guess. */
  estimated: boolean;
}

const toWaiting = (row: WaitingRow): WaitingEpisodes => ({
  count: row.count,
  minutes: row.averageSec === null ? null : (row.averageSec * row.count) / 60,
  estimated: row.timed < row.count,
});

/** What waits in each of a member's entries, or in those named; one with nothing is absent. */
export async function waitingEpisodes(
  prisma: PrismaService,
  userId: string,
  entryIds?: string[],
): Promise<Map<string, WaitingEpisodes>> {
  if (entryIds?.length === 0) return new Map();
  const rows = await prisma.$queryRaw<WaitingRow[]>`
    SELECT entry."id", ${WAITING_TOTALS}
    ${WAITING_EPISODES}
    AND entry."userId" = ${userId}
    ${entryIds ? Prisma.sql`AND entry."id" IN (${Prisma.join(entryIds)})` : Prisma.empty}
    GROUP BY entry."id"
  `;
  return new Map(rows.map((row) => [row.id, toWaiting(row)]));
}

/**
 * When the member last did something with each show: listened to it, started
 * it, took it up again, finished it, or else added it.
 */
export async function lastActivities(
  prisma: PrismaService,
  userId: string,
): Promise<Map<string, Date>> {
  const rows = await prisma.$queryRaw<{ id: string; at: Date }[]>`
    SELECT entry."id",
           GREATEST(
             entry."createdAt",
             entry."startedAt",
             entry."resumedAt",
             entry."finishedAt",
             (
               SELECT MAX(listen."listenedAt")
               FROM "PodcastListen" listen
               JOIN "PodcastEpisode" episode
                 ON episode."id" = listen."episodeId"
               WHERE listen."userId" = entry."userId"
                 AND episode."podcastItemId" = entry."podcastItemId"
             )
           ) AS "at"
    FROM "PodcastEntry" entry
    WHERE entry."userId" = ${userId}
  `;
  return new Map(rows.map((row) => [row.id, row.at]));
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

interface WaitingShowRow extends WaitingRow {
  latestTitle: string;
  latestDurationSec: number | null;
}

/** A member's entries with episodes waiting, the freshest episode first. */
export async function showsToListen(prisma: PrismaService, userId: string) {
  const rows = await prisma.$queryRaw<WaitingShowRow[]>`
    SELECT
      entry."id",
      ${WAITING_TOTALS},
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
  return rows.map(({ id, latestTitle, latestDurationSec, ...row }) => ({
    id,
    latestTitle,
    latestDurationSec,
    waiting: toWaiting({ id, ...row }),
  }));
}

/** What waits in each show, for the pile. */
export async function podcastPileItems(
  prisma: PrismaService,
  userId: string,
): Promise<PileItem[]> {
  const shows = await waitingEpisodes(prisma, userId);
  return [...shows.values()].map(({ minutes, estimated }) => ({
    amount: minutes,
    estimated,
  }));
}

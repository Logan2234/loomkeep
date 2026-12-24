import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * Of these entries, how many episodes wait to be heard: those out since the
 * member started following the show, not its whole past, which would read as
 * hundreds late the day they start. Only a show being listened to has any.
 */
export async function episodesToListen(
  prisma: PrismaService,
  entryIds: string[],
): Promise<Map<string, number>> {
  if (entryIds.length === 0) return new Map();

  const rows = await prisma.$queryRaw<{ id: string; count: number }[]>`
    SELECT entry."id", COUNT(*)::int AS "count"
    FROM "PodcastEntry" entry
    JOIN "PodcastEpisode" episode
      ON episode."podcastItemId" = entry."podcastItemId"
      AND episode."publishedAt" >= COALESCE(entry."startedAt", entry."createdAt")
      AND episode."type" <> 'TRAILER'
    WHERE entry."id" IN (${Prisma.join(entryIds)})
      AND entry."status" = 'LISTENING'
      AND NOT EXISTS (
        SELECT 1 FROM "PodcastListen" listen
        WHERE listen."episodeId" = episode."id"
          AND listen."userId" = entry."userId"
      )
    GROUP BY entry."id"
  `;
  return new Map(rows.map((row) => [row.id, row.count]));
}

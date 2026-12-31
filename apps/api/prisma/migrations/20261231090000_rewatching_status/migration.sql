-- Mirrors the shared enum: a series' status is derived, this one never stored.
ALTER TYPE "EntryStatus" ADD VALUE 'REWATCHING';

-- A past rewatch of a film may be added without knowing when.
ALTER TABLE "MovieReplay" ALTER COLUMN "finishedAt" DROP NOT NULL;

-- Giving up a series now gives up its rewatch.
UPDATE "MediaEntry" SET "rewatchStartedAt" = NULL
WHERE "status" = 'DROPPED' AND "rewatchStartedAt" IS NOT NULL;

-- A rewatch only starts from a series seen to the end: say so of those under
-- way, whatever they started from.
UPDATE "MediaEntry" entry SET "finishedOnce" = true
FROM "MediaItem" item
WHERE item."id" = entry."mediaItemId" AND item."type" <> 'MOVIE'
  AND entry."rewatchStartedAt" IS NOT NULL;

-- A rewatch now covers what had been seen when it began. One that was only
-- waiting for a season out since is therefore done: it counts, as it would
-- have on its last episode.
WITH under_way AS (
    SELECT entry."id", entry."userId", entry."rewatchStartedAt" AS started,
           e."id" AS "episodeId"
    FROM "MediaEntry" entry
    JOIN "MediaItem" item ON item."id" = entry."mediaItemId"
    JOIN "Season" s ON s."mediaItemId" = item."id" AND s."number" > 0
    JOIN "Episode" e ON e."seasonId" = s."id"
    WHERE item."type" <> 'MOVIE'
      AND entry."rewatchStartedAt" IS NOT NULL
      AND EXISTS (
          SELECT 1 FROM "EpisodeWatch" w
          WHERE w."episodeId" = e."id" AND w."userId" = entry."userId"
            AND (w."watchedAt" IS NULL OR w."watchedAt" < entry."rewatchStartedAt")
      )
),
again AS (
    SELECT u."id", u.started, u."episodeId", MAX(w."watchedAt") AS seen
    FROM under_way u
    LEFT JOIN "EpisodeWatch" w
      ON w."episodeId" = u."episodeId" AND w."userId" = u."userId"
     AND w."watchedAt" >= u.started
    GROUP BY u."id", u.started, u."episodeId"
),
done AS (
    SELECT "id", started, MAX(seen) AS ended
    FROM again
    GROUP BY "id", started
    HAVING COUNT(*) = COUNT(seen)
),
counted AS (
    INSERT INTO "SeriesRewatch" ("id", "mediaEntryId", "startedAt", "finishedAt")
    SELECT gen_random_uuid()::text, "id", started, ended FROM done
    RETURNING "mediaEntryId"
)
UPDATE "MediaEntry" SET "rewatchStartedAt" = NULL
WHERE "id" IN (SELECT "mediaEntryId" FROM counted);

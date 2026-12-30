-- A series or anime seen again to the end, one row per time. Until now only
-- the viewings of each episode were kept, so the count was lost as soon as a
-- new season came out.
CREATE TABLE "SeriesRewatch" (
    "id" TEXT NOT NULL,
    "mediaEntryId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SeriesRewatch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeriesRewatch_mediaEntryId_idx" ON "SeriesRewatch"("mediaEntryId");

ALTER TABLE "SeriesRewatch" ADD CONSTRAINT "SeriesRewatch_mediaEntryId_fkey" FOREIGN KEY ("mediaEntryId") REFERENCES "MediaEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What the viewings already say: a series whose every aired regular episode
-- was seen N times was rewatched N - 1 times. Same rule as
-- `finishedRewatches` (src/media/rewatch.util.ts), which reads imports. The
-- Kth rewatch ended with the latest of the episodes' (K + 1)th viewings;
-- undated viewings come first, as they predate the dated ones.
WITH aired AS (
    SELECT s."mediaItemId", e."id" AS "episodeId"
    FROM "Episode" e
    JOIN "Season" s ON s."id" = e."seasonId"
    WHERE s."number" > 0
      AND (e."airDate" IS NULL OR e."airDate" <= NOW())
),
totals AS (
    SELECT "mediaItemId", COUNT(*) AS episodes
    FROM aired
    GROUP BY "mediaItemId"
),
ranked AS (
    SELECT w."userId", a."mediaItemId", w."watchedAt",
           ROW_NUMBER() OVER (
               PARTITION BY w."userId", w."episodeId"
               ORDER BY w."watchedAt" ASC NULLS FIRST
           ) AS viewing
    FROM "EpisodeWatch" w
    JOIN aired a ON a."episodeId" = w."episodeId"
)
INSERT INTO "SeriesRewatch" ("id", "mediaEntryId", "finishedAt")
SELECT gen_random_uuid()::text, entry."id", MAX(r."watchedAt")
FROM ranked r
JOIN totals t ON t."mediaItemId" = r."mediaItemId"
JOIN "MediaEntry" entry
  ON entry."userId" = r."userId" AND entry."mediaItemId" = r."mediaItemId"
WHERE r.viewing > 1
GROUP BY entry."id", r.viewing, t.episodes
HAVING COUNT(*) = t.episodes;

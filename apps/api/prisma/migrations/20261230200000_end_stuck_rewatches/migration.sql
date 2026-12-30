-- A rewatch used to start at the end of the previous one: every episode counted
-- as already seen again, and nothing ended it. A rewatch under way always has an
-- aired episode left, so one without any is such a leftover.
UPDATE "MediaEntry" entry
SET "rewatchStartedAt" = NULL
FROM "MediaItem" item
WHERE item."id" = entry."mediaItemId"
  AND item."type" <> 'MOVIE'
  AND entry."rewatchStartedAt" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "Episode" e
    JOIN "Season" s ON s."id" = e."seasonId"
    WHERE s."mediaItemId" = entry."mediaItemId"
      AND s."number" > 0
      AND (e."airDate" IS NULL OR e."airDate" <= NOW())
      AND NOT EXISTS (
        SELECT 1 FROM "EpisodeWatch" w
        WHERE w."episodeId" = e."id"
          AND w."userId" = entry."userId"
          AND w."watchedAt" >= entry."rewatchStartedAt"
      )
  );

-- `finishedAt` is cleared when a new season is started and set again once it
-- is caught up with, so it forgets that a series had been finished before, and
-- when. These two keep it.
ALTER TABLE "MediaEntry"
  ADD COLUMN "finishedOnce" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "firstFinishedAt" TIMESTAMP(3);

-- A finish date no earlier than a rewatch's has already moved: the series was
-- finished before, at a date nothing says.
UPDATE "MediaEntry" entry
SET "finishedOnce" = true,
    "firstFinishedAt" = CASE
      WHEN EXISTS (
        SELECT 1 FROM "SeriesRewatch" r
        WHERE r."mediaEntryId" = entry."id"
          AND r."finishedAt" <= entry."finishedAt"
      ) THEN NULL
      ELSE entry."finishedAt"
    END
FROM "MediaItem" item
WHERE item."id" = entry."mediaItemId"
  AND item."type" <> 'MOVIE'
  AND (
    entry."finishedAt" IS NOT NULL
    OR (item."episodeCount" > 0 AND entry."watchedEpisodes" >= item."episodeCount")
    OR EXISTS (SELECT 1 FROM "SeriesRewatch" r WHERE r."mediaEntryId" = entry."id")
  );

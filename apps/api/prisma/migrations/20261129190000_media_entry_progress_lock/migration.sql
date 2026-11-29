-- Two transactions adding viewings to the same entry each recounted with a
-- snapshot taken before the other committed, so the second wrote one short
-- (audit 2026-11-17, BUG-13). The touched entries are now locked first, in a
-- statement of their own: the UPDATE after it takes a fresh snapshot, which
-- sees whatever the transaction it waited for committed. Locked in id order
-- so two statements touching the same entries can't deadlock.
CREATE OR REPLACE FUNCTION "media_entry_sync_progress"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1
  FROM "MediaEntry" le
  WHERE (le."userId", le."mediaItemId") IN (
    SELECT c."userId", s."mediaItemId"
    FROM changed c
    JOIN "Episode" e ON e."id" = c."episodeId"
    JOIN "Season" s ON s."id" = e."seasonId"
  )
  ORDER BY le."id"
  FOR UPDATE;

  UPDATE "MediaEntry" le
  SET "watchedEpisodes" = (
        SELECT COUNT(DISTINCT w."episodeId")
        FROM "EpisodeWatch" w
        JOIN "Episode" e ON e."id" = w."episodeId"
        JOIN "Season" s ON s."id" = e."seasonId"
        WHERE w."userId" = le."userId"
          AND s."mediaItemId" = le."mediaItemId"
          AND s."number" > 0
      ),
      "lastWatchedAt" = (
        SELECT MAX(w."watchedAt")
        FROM "EpisodeWatch" w
        JOIN "Episode" e ON e."id" = w."episodeId"
        JOIN "Season" s ON s."id" = e."seasonId"
        WHERE w."userId" = le."userId" AND s."mediaItemId" = le."mediaItemId"
      )
  FROM (
    SELECT DISTINCT c."userId", s."mediaItemId"
    FROM changed c
    JOIN "Episode" e ON e."id" = c."episodeId"
    JOIN "Season" s ON s."id" = e."seasonId"
  ) touched
  WHERE le."userId" = touched."userId"
    AND le."mediaItemId" = touched."mediaItemId";
  RETURN NULL;
END;
$$;

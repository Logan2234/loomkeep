-- A deleted season takes its episodes with it, by cascade. The Episode
-- trigger counts them through "Season", already gone by then, so the show's
-- episodeCount kept them. A refresh now drops seasons the source withdrew
-- (audit 2026-11-17, BUG-15 and DET-04): the show is recounted from the
-- seasons' own rows. Watched episodes are never deleted (EpisodeWatch is
-- Restrict), so the entries' progress needs no recount.
CREATE FUNCTION "media_item_sync_episode_count_after_season"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "MediaItem" m
  SET "episodeCount" = (
    SELECT COUNT(*)
    FROM "Episode" e
    JOIN "Season" s ON s."id" = e."seasonId"
    WHERE s."mediaItemId" = m."id" AND s."number" > 0
  )
  WHERE m."id" IN (SELECT DISTINCT c."mediaItemId" FROM changed c);
  RETURN NULL;
END;
$$;

CREATE TRIGGER "season_delete_sync_episode_count"
AFTER DELETE ON "Season"
REFERENCING OLD TABLE AS changed
FOR EACH STATEMENT EXECUTE FUNCTION "media_item_sync_episode_count_after_season"();

-- WorkTarget, second batch (docs/adr/0014-work-target-hub.md): comments and
-- the per-member read markers of a work's discussion now reference their
-- target too. A comment (a tombstone included) keeps its work from being
-- deleted; a read marker goes with it.

CREATE TRIGGER "comment_work_target_ensure"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "Comment"
FOR EACH ROW EXECUTE FUNCTION "work_target_ensure"();

CREATE TRIGGER "comment_thread_read_work_target_ensure"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "CommentThreadRead"
FOR EACH ROW EXECUTE FUNCTION "work_target_ensure"();

-- Rows whose target no longer exists point at nothing the app can show; the
-- foreign keys below could not be created over them. Replies go with their
-- parent (Comment_parentId_fkey cascades).
DO $$
DECLARE
  removed INTEGER;
BEGIN
  DELETE FROM "Comment" r
  WHERE NOT CASE r."targetType"
    WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
    WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
    WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
    WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
    WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
    WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
  END;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'Removed % comment(s) on a deleted work', removed;

  DELETE FROM "CommentThreadRead" r
  WHERE NOT CASE r."targetType"
    WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
    WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
    WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
    WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
    WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
    WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
  END;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'Removed % discussion read marker(s) of a deleted work', removed;
END;
$$;

INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId")
SELECT
  "targetType",
  "targetId",
  CASE WHEN "targetType" = 'MEDIA' THEN "targetId" END,
  CASE WHEN "targetType" = 'SEASON' THEN "targetId" END,
  CASE WHEN "targetType" = 'EPISODE' THEN "targetId" END,
  CASE WHEN "targetType" = 'GAME' THEN "targetId" END,
  CASE WHEN "targetType" = 'BOOK' THEN "targetId" END,
  CASE WHEN "targetType" = 'MUSIC' THEN "targetId" END
FROM (
  SELECT "targetType", "targetId" FROM "Comment"
  UNION
  SELECT "targetType", "targetId" FROM "CommentThreadRead"
) referenced
ON CONFLICT DO NOTHING;

-- CreateIndex (the cascade below looks read markers up by their target)
CREATE INDEX "CommentThreadRead_targetType_targetId_idx" ON "CommentThreadRead"("targetType", "targetId");

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_targetType_targetId_fkey" FOREIGN KEY ("targetType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommentThreadRead" ADD CONSTRAINT "CommentThreadRead_targetType_targetId_fkey" FOREIGN KEY ("targetType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE CASCADE ON UPDATE CASCADE;

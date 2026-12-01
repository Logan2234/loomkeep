-- WorkTarget (API-06, docs/adr/0014-work-target-hub.md): a review or a list
-- item pointed at its work by (targetType, targetId) with no foreign key, so
-- nothing stopped it outliving its work. WorkTarget holds one row per work,
-- season or episode something points at; its six catalog columns repeat
-- targetId in the one its type names, and their foreign keys check the
-- target exists.
-- Review and ListItem keep their columns, which become a composite foreign
-- key to it.

-- CreateTable
CREATE TABLE "WorkTarget" (
    "type" "WorkTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "mediaItemId" TEXT,
    "seasonId" TEXT,
    "episodeId" TEXT,
    "gameItemId" TEXT,
    "bookItemId" TEXT,
    "musicItemId" TEXT,

    CONSTRAINT "WorkTarget_pkey" PRIMARY KEY ("type","targetId")
);

-- Each catalog column holds targetId when the type names it, null otherwise:
-- exactly one is set, and a new WorkTargetType value without its column
-- fails every insert of that type rather than going unchecked.
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_columns_check" CHECK (
  "mediaItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'MEDIA' THEN "targetId" END
  AND "seasonId" IS NOT DISTINCT FROM CASE WHEN "type" = 'SEASON' THEN "targetId" END
  AND "episodeId" IS NOT DISTINCT FROM CASE WHEN "type" = 'EPISODE' THEN "targetId" END
  AND "gameItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'GAME' THEN "targetId" END
  AND "bookItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'BOOK' THEN "targetId" END
  AND "musicItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'MUSIC' THEN "targetId" END
  AND num_nonnulls("mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId") = 1
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkTarget_mediaItemId_key" ON "WorkTarget"("mediaItemId");
CREATE UNIQUE INDEX "WorkTarget_seasonId_key" ON "WorkTarget"("seasonId");
CREATE UNIQUE INDEX "WorkTarget_episodeId_key" ON "WorkTarget"("episodeId");
CREATE UNIQUE INDEX "WorkTarget_gameItemId_key" ON "WorkTarget"("gameItemId");
CREATE UNIQUE INDEX "WorkTarget_bookItemId_key" ON "WorkTarget"("bookItemId");
CREATE UNIQUE INDEX "WorkTarget_musicItemId_key" ON "WorkTarget"("musicItemId");

-- AddForeignKey
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "Episode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_gameItemId_fkey" FOREIGN KEY ("gameItemId") REFERENCES "GameItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_bookItemId_fkey" FOREIGN KEY ("bookItemId") REFERENCES "BookItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_musicItemId_fkey" FOREIGN KEY ("musicItemId") REFERENCES "MusicItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Adds the WorkTarget row a new reference needs, so no write path has to
-- (and none can forget). A target that does not exist fails here, on the
-- foreign key of its generated column.
CREATE FUNCTION "work_target_ensure"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId")
  VALUES (
    NEW."targetType",
    NEW."targetId",
    CASE WHEN NEW."targetType" = 'MEDIA' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'SEASON' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'EPISODE' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'GAME' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'BOOK' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'MUSIC' THEN NEW."targetId" END
  )
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "review_work_target_ensure"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "Review"
FOR EACH ROW EXECUTE FUNCTION "work_target_ensure"();

CREATE TRIGGER "list_item_work_target_ensure"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "ListItem"
FOR EACH ROW EXECUTE FUNCTION "work_target_ensure"();

-- Rows whose target no longer exists point at nothing the app can show; the
-- foreign key below could not be created over them.
DO $$
DECLARE
  removed INTEGER;
BEGIN
  DELETE FROM "Review" r
  WHERE NOT CASE r."targetType"
    WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
    WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
    WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
    WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
    WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
    WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
  END;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'Removed % review(s) of a deleted work', removed;

  DELETE FROM "ListItem" r
  WHERE NOT CASE r."targetType"
    WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
    WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
    WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
    WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
    WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
    WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
  END;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'Removed % list item(s) of a deleted work', removed;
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
  SELECT "targetType", "targetId" FROM "Review"
  UNION
  SELECT "targetType", "targetId" FROM "ListItem"
) referenced;

-- CreateIndex (the Restrict below looks list items up by their target)
CREATE INDEX "ListItem_targetType_targetId_idx" ON "ListItem"("targetType", "targetId");

-- AddForeignKey
ALTER TABLE "ListItem" ADD CONSTRAINT "ListItem_targetType_targetId_fkey" FOREIGN KEY ("targetType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_targetType_targetId_fkey" FOREIGN KEY ("targetType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE RESTRICT ON UPDATE CASCADE;

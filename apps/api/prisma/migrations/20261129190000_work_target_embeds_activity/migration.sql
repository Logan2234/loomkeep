-- WorkTarget, last batch (docs/adr/0014-work-target-hub.md). A chat card
-- keeps its snapshot once its work is deleted, losing only its link
-- (SetNull). An activity event goes with its work, or with its list: the
-- feed kept events of deleted lists, and nothing cleaned them up.

-- A chat card whose work is gone has no target left.
CREATE OR REPLACE FUNCTION "work_target_ensure"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."targetType" IS NULL OR NEW."targetId" IS NULL THEN
    RETURN NEW;
  END IF;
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

-- MessageEmbed ---------------------------------------------------------------

-- AlterTable
ALTER TABLE "MessageEmbed" ALTER COLUMN "targetType" DROP NOT NULL,
ALTER COLUMN "targetId" DROP NOT NULL;

-- Cards whose work is already gone lose their target now, as later ones will.
UPDATE "MessageEmbed" r SET "targetType" = NULL, "targetId" = NULL
WHERE NOT CASE r."targetType"
  WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
  WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
  WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
  WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
  WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
  WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
END;

CREATE TRIGGER "message_embed_work_target_ensure"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "MessageEmbed"
FOR EACH ROW EXECUTE FUNCTION "work_target_ensure"();

-- ActivityEvent --------------------------------------------------------------

-- AlterTable
ALTER TABLE "ActivityEvent" ADD COLUMN "workType" "WorkTargetType",
ADD COLUMN "listId" TEXT;

-- Fills workType or listId from the event's target, and adds the WorkTarget
-- row a work needs. The app never writes either column.
CREATE FUNCTION "activity_event_targets"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW."workType" := CASE
    WHEN NEW."targetType" IN ('MEDIA', 'SEASON', 'EPISODE', 'GAME', 'BOOK', 'MUSIC')
    THEN NEW."targetType"::"WorkTargetType"
  END;
  NEW."listId" := CASE WHEN NEW."targetType" = 'LIST' THEN NEW."targetId" END;
  IF NEW."workType" IS NOT NULL THEN
    INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId")
    VALUES (
      NEW."workType",
      NEW."targetId",
      CASE WHEN NEW."workType" = 'MEDIA' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'SEASON' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'EPISODE' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'GAME' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'BOOK' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'MUSIC' THEN NEW."targetId" END
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

UPDATE "ActivityEvent" SET
  "workType" = CASE
    WHEN "targetType" IN ('MEDIA', 'SEASON', 'EPISODE', 'GAME', 'BOOK', 'MUSIC')
    THEN "targetType"::"WorkTargetType"
  END,
  "listId" = CASE WHEN "targetType" = 'LIST' THEN "targetId" END;

-- Events whose work or list no longer exists: an activity means nothing
-- without its target, and the foreign keys below could not be created over
-- them.
DO $$
DECLARE
  removed INTEGER;
BEGIN
  DELETE FROM "ActivityEvent" r
  WHERE (r."workType" IS NOT NULL AND NOT CASE r."workType"
      WHEN 'MEDIA' THEN EXISTS (SELECT 1 FROM "MediaItem" t WHERE t."id" = r."targetId")
      WHEN 'SEASON' THEN EXISTS (SELECT 1 FROM "Season" t WHERE t."id" = r."targetId")
      WHEN 'EPISODE' THEN EXISTS (SELECT 1 FROM "Episode" t WHERE t."id" = r."targetId")
      WHEN 'GAME' THEN EXISTS (SELECT 1 FROM "GameItem" t WHERE t."id" = r."targetId")
      WHEN 'BOOK' THEN EXISTS (SELECT 1 FROM "BookItem" t WHERE t."id" = r."targetId")
      WHEN 'MUSIC' THEN EXISTS (SELECT 1 FROM "MusicItem" t WHERE t."id" = r."targetId")
    END)
    OR (r."listId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "List" t WHERE t."id" = r."listId"));
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'Removed % activity event(s) of a deleted work or list', removed;
END;
$$;

CREATE TRIGGER "activity_event_targets"
BEFORE INSERT OR UPDATE OF "targetType", "targetId" ON "ActivityEvent"
FOR EACH ROW EXECUTE FUNCTION "activity_event_targets"();

-- Both tables ----------------------------------------------------------------

INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId")
SELECT
  "type",
  "targetId",
  CASE WHEN "type" = 'MEDIA' THEN "targetId" END,
  CASE WHEN "type" = 'SEASON' THEN "targetId" END,
  CASE WHEN "type" = 'EPISODE' THEN "targetId" END,
  CASE WHEN "type" = 'GAME' THEN "targetId" END,
  CASE WHEN "type" = 'BOOK' THEN "targetId" END,
  CASE WHEN "type" = 'MUSIC' THEN "targetId" END
FROM (
  SELECT "targetType" AS "type", "targetId" FROM "MessageEmbed" WHERE "targetType" IS NOT NULL
  UNION
  SELECT "workType", "targetId" FROM "ActivityEvent" WHERE "workType" IS NOT NULL
) referenced
ON CONFLICT DO NOTHING;

-- CreateIndex (the SetNull and Cascades below look rows up by their target)
CREATE INDEX "MessageEmbed_targetType_targetId_idx" ON "MessageEmbed"("targetType", "targetId");
CREATE INDEX "ActivityEvent_workType_targetId_idx" ON "ActivityEvent"("workType", "targetId");
CREATE INDEX "ActivityEvent_listId_idx" ON "ActivityEvent"("listId");

-- AddForeignKey
ALTER TABLE "MessageEmbed" ADD CONSTRAINT "MessageEmbed_targetType_targetId_fkey" FOREIGN KEY ("targetType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_workType_targetId_fkey" FOREIGN KEY ("workType", "targetId") REFERENCES "WorkTarget"("type", "targetId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_listId_fkey" FOREIGN KEY ("listId") REFERENCES "List"("id") ON DELETE CASCADE ON UPDATE CASCADE;

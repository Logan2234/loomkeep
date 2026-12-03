-- The anime moved from AniList to TMDB (docs/adr/0007-anime-from-tmdb.md).
-- What the one-off migration could not place (works TMDB doesn't list) goes,
-- with what points at it, and so do the columns only AniList filled. ANILIST
-- stays an ExternalSource: a moved anime keeps its AniList id, which is how
-- an AniList link still opens it.

CREATE TEMP TABLE "anilist_target" ("type" "WorkTargetType", "targetId" TEXT);

INSERT INTO "anilist_target"
SELECT 'MEDIA'::"WorkTargetType", m."id" FROM "MediaItem" m WHERE m."canonicalSource" = 'ANILIST'
UNION ALL
SELECT 'SEASON'::"WorkTargetType", s."id" FROM "Season" s
JOIN "MediaItem" m ON m."id" = s."mediaItemId" AND m."canonicalSource" = 'ANILIST'
UNION ALL
SELECT 'EPISODE'::"WorkTargetType", e."id" FROM "Episode" e
JOIN "Season" s ON s."id" = e."seasonId"
JOIN "MediaItem" m ON m."id" = s."mediaItemId" AND m."canonicalSource" = 'ANILIST';

-- Their WorkTarget rows go with the works; these tables restrict it.
DELETE FROM "Review" r USING "anilist_target" t
WHERE r."targetType" = t."type" AND r."targetId" = t."targetId";
DELETE FROM "ListItem" l USING "anilist_target" t
WHERE l."targetType" = t."type" AND l."targetId" = t."targetId";
-- A reply restricts its parent's deletion: the thread comes apart first.
UPDATE "Comment" c SET "parentId" = NULL FROM "anilist_target" t
WHERE c."targetType" = t."type" AND c."targetId" = t."targetId";
DELETE FROM "Comment" c USING "anilist_target" t
WHERE c."targetType" = t."type" AND c."targetId" = t."targetId";

-- Libraries and viewings restrict the work's deletion too.
DELETE FROM "EpisodeWatch" w USING "anilist_target" t
WHERE t."type" = 'EPISODE' AND w."episodeId" = t."targetId";
DELETE FROM "MediaEntry" e USING "anilist_target" t
WHERE t."type" = 'MEDIA' AND e."mediaItemId" = t."targetId";

DELETE FROM "MediaItem" WHERE "canonicalSource" = 'ANILIST';
DROP TABLE "anilist_target";

-- AniList main lines were the only sagas of shows.
UPDATE "MediaItem" SET "sagaKey" = NULL WHERE "sagaKey" LIKE 'ANILIST:%';
DELETE FROM "Saga" WHERE "key" LIKE 'ANILIST:%';

ALTER TABLE "MediaItem" DROP CONSTRAINT "MediaItem_canonicalSource_check";
ALTER TABLE "MediaItem" ADD CONSTRAINT "MediaItem_canonicalSource_check"
  CHECK ("canonicalSource" = 'TMDB');
ALTER TABLE "SagaMember" DROP CONSTRAINT "SagaMember_source_check";
ALTER TABLE "SagaMember" ADD CONSTRAINT "SagaMember_source_check"
  CHECK ("source" = 'TMDB');

ALTER TABLE "MediaItem" DROP COLUMN "format";
ALTER TABLE "Episode" DROP COLUMN "streamingUrl",
DROP COLUMN "streamingSite";
ALTER TABLE "SagaMember" DROP COLUMN "format",
DROP COLUMN "episodes";

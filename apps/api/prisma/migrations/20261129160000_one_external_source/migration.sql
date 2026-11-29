-- One ExternalSource enum for the four domains instead of five (CatalogSource,
-- ExternalSource, GameSource, BookSource, MusicSource, three of them with a
-- single value). Each column keeps its own domain's subset through a CHECK,
-- like OwnershipStatus. Built as a new type then renamed: values added with
-- ALTER TYPE ... ADD VALUE can't be used in the same transaction.
CREATE TYPE "ExternalSource_new" AS ENUM ('TMDB', 'ANILIST', 'TVDB', 'IMDB', 'IGDB', 'OPEN_LIBRARY', 'MUSICBRAINZ');

ALTER TABLE "MediaItem" ALTER COLUMN "canonicalSource" TYPE "ExternalSource_new" USING "canonicalSource"::text::"ExternalSource_new";
ALTER TABLE "MediaExternalId" ALTER COLUMN "source" TYPE "ExternalSource_new" USING "source"::text::"ExternalSource_new";
ALTER TABLE "SagaMember" ALTER COLUMN "source" TYPE "ExternalSource_new" USING "source"::text::"ExternalSource_new";
ALTER TABLE "GameItem" ALTER COLUMN "canonicalSource" TYPE "ExternalSource_new" USING "canonicalSource"::text::"ExternalSource_new";
ALTER TABLE "GameExternalId" ALTER COLUMN "source" TYPE "ExternalSource_new" USING "source"::text::"ExternalSource_new";
ALTER TABLE "BookItem" ALTER COLUMN "canonicalSource" TYPE "ExternalSource_new" USING "canonicalSource"::text::"ExternalSource_new";
ALTER TABLE "BookExternalId" ALTER COLUMN "source" TYPE "ExternalSource_new" USING "source"::text::"ExternalSource_new";
ALTER TABLE "MusicItem" ALTER COLUMN "canonicalSource" TYPE "ExternalSource_new" USING "canonicalSource"::text::"ExternalSource_new";
ALTER TABLE "MusicExternalId" ALTER COLUMN "source" TYPE "ExternalSource_new" USING "source"::text::"ExternalSource_new";

DROP TYPE "CatalogSource";
DROP TYPE "ExternalSource";
DROP TYPE "GameSource";
DROP TYPE "BookSource";
DROP TYPE "MusicSource";
ALTER TYPE "ExternalSource_new" RENAME TO "ExternalSource";

ALTER TABLE "MediaItem" ADD CONSTRAINT "MediaItem_canonicalSource_check"
  CHECK ("canonicalSource" IN ('TMDB', 'ANILIST'));
ALTER TABLE "MediaExternalId" ADD CONSTRAINT "MediaExternalId_source_check"
  CHECK ("source" IN ('TMDB', 'ANILIST', 'TVDB', 'IMDB'));
ALTER TABLE "SagaMember" ADD CONSTRAINT "SagaMember_source_check"
  CHECK ("source" IN ('TMDB', 'ANILIST', 'TVDB', 'IMDB'));
ALTER TABLE "GameItem" ADD CONSTRAINT "GameItem_canonicalSource_check"
  CHECK ("canonicalSource" = 'IGDB');
ALTER TABLE "GameExternalId" ADD CONSTRAINT "GameExternalId_source_check"
  CHECK ("source" = 'IGDB');
ALTER TABLE "BookItem" ADD CONSTRAINT "BookItem_canonicalSource_check"
  CHECK ("canonicalSource" = 'OPEN_LIBRARY');
ALTER TABLE "BookExternalId" ADD CONSTRAINT "BookExternalId_source_check"
  CHECK ("source" = 'OPEN_LIBRARY');
ALTER TABLE "MusicItem" ADD CONSTRAINT "MusicItem_canonicalSource_check"
  CHECK ("canonicalSource" = 'MUSICBRAINZ');
ALTER TABLE "MusicExternalId" ADD CONSTRAINT "MusicExternalId_source_check"
  CHECK ("source" = 'MUSICBRAINZ');

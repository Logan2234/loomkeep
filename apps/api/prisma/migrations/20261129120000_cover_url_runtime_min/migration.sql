-- Same name for the same thing across the four domains: a work's image is
-- coverUrl (games, books and music already), an album's length runtimeMin
-- (like MediaItem's). Catalog-only renames.
ALTER TABLE "MediaItem" RENAME COLUMN "posterUrl" TO "coverUrl";
ALTER TABLE "Season" RENAME COLUMN "posterUrl" TO "coverUrl";
ALTER TABLE "SagaMember" RENAME COLUMN "posterUrl" TO "coverUrl";
ALTER TABLE "MusicItem" RENAME COLUMN "durationMin" TO "runtimeMin";

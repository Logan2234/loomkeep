-- Podcasts, in early access: shows only (docs/adr/0003-data-model.md).
-- CreateEnum
CREATE TYPE "PodcastStatus" AS ENUM ('TO_LISTEN', 'LISTENING', 'LISTENED', 'DROPPED');

-- AlterTable
ALTER TABLE "InstanceSettings" ADD COLUMN     "podcastsDomainEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "WorkTarget" ADD COLUMN     "podcastItemId" TEXT;

-- CreateTable
CREATE TABLE "PodcastItem" (
    "id" TEXT NOT NULL,
    "canonicalSource" "ExternalSource" NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "coverUrl" TEXT,
    "overview" TEXT,
    "genres" TEXT[],
    "language" TEXT,
    "siteUrl" TEXT,
    "latestEpisodeAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "syncFailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PodcastItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PodcastExternalId" (
    "podcastItemId" TEXT NOT NULL,
    "source" "ExternalSource" NOT NULL,
    "externalId" TEXT NOT NULL,

    CONSTRAINT "PodcastExternalId_pkey" PRIMARY KEY ("source","externalId")
);

-- CreateTable
CREATE TABLE "PodcastEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "podcastItemId" TEXT NOT NULL,
    "status" "PodcastStatus" NOT NULL DEFAULT 'TO_LISTEN',
    "notes" TEXT,
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PodcastEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PodcastItem_lastSyncedAt_idx" ON "PodcastItem"("lastSyncedAt");

-- CreateIndex
CREATE INDEX "PodcastExternalId_podcastItemId_idx" ON "PodcastExternalId"("podcastItemId");

-- CreateIndex
CREATE INDEX "PodcastEntry_podcastItemId_idx" ON "PodcastEntry"("podcastItemId");

-- CreateIndex
CREATE UNIQUE INDEX "PodcastEntry_userId_podcastItemId_key" ON "PodcastEntry"("userId", "podcastItemId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkTarget_podcastItemId_key" ON "WorkTarget"("podcastItemId");

-- AddForeignKey
ALTER TABLE "PodcastExternalId" ADD CONSTRAINT "PodcastExternalId_podcastItemId_fkey" FOREIGN KEY ("podcastItemId") REFERENCES "PodcastItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PodcastEntry" ADD CONSTRAINT "PodcastEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PodcastEntry" ADD CONSTRAINT "PodcastEntry_podcastItemId_fkey" FOREIGN KEY ("podcastItemId") REFERENCES "PodcastItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_podcastItemId_fkey" FOREIGN KEY ("podcastItemId") REFERENCES "PodcastItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each source column keeps its own domain's subset, like the other domains'.
ALTER TABLE "PodcastItem" ADD CONSTRAINT "PodcastItem_canonicalSource_check"
  CHECK ("canonicalSource" = 'PODCAST_INDEX');
ALTER TABLE "PodcastExternalId" ADD CONSTRAINT "PodcastExternalId_source_check"
  CHECK ("source" = 'PODCAST_INDEX');

-- WorkTarget learns the new type: its CHECK and the two functions that fill it.
ALTER TABLE "WorkTarget" DROP CONSTRAINT "WorkTarget_columns_check";
ALTER TABLE "WorkTarget" ADD CONSTRAINT "WorkTarget_columns_check" CHECK (
  "mediaItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'MEDIA' THEN "targetId" END
  AND "seasonId" IS NOT DISTINCT FROM CASE WHEN "type" = 'SEASON' THEN "targetId" END
  AND "episodeId" IS NOT DISTINCT FROM CASE WHEN "type" = 'EPISODE' THEN "targetId" END
  AND "gameItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'GAME' THEN "targetId" END
  AND "bookItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'BOOK' THEN "targetId" END
  AND "musicItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'MUSIC' THEN "targetId" END
  AND "podcastItemId" IS NOT DISTINCT FROM CASE WHEN "type" = 'PODCAST' THEN "targetId" END
  AND num_nonnulls("mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId", "podcastItemId") = 1
);

CREATE OR REPLACE FUNCTION "work_target_ensure"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."targetType" IS NULL OR NEW."targetId" IS NULL THEN
    RETURN NEW;
  END IF;
  INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId", "podcastItemId")
  VALUES (
    NEW."targetType",
    NEW."targetId",
    CASE WHEN NEW."targetType" = 'MEDIA' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'SEASON' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'EPISODE' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'GAME' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'BOOK' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'MUSIC' THEN NEW."targetId" END,
    CASE WHEN NEW."targetType" = 'PODCAST' THEN NEW."targetId" END
  )
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "activity_event_targets"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW."workType" := CASE
    WHEN NEW."targetType" IN ('MEDIA', 'SEASON', 'EPISODE', 'GAME', 'BOOK', 'MUSIC', 'PODCAST')
    THEN NEW."targetType"::"WorkTargetType"
  END;
  NEW."listId" := CASE WHEN NEW."targetType" = 'LIST' THEN NEW."targetId" END;
  IF NEW."workType" IS NOT NULL THEN
    INSERT INTO "WorkTarget" ("type", "targetId", "mediaItemId", "seasonId", "episodeId", "gameItemId", "bookItemId", "musicItemId", "podcastItemId")
    VALUES (
      NEW."workType",
      NEW."targetId",
      CASE WHEN NEW."workType" = 'MEDIA' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'SEASON' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'EPISODE' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'GAME' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'BOOK' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'MUSIC' THEN NEW."targetId" END,
      CASE WHEN NEW."workType" = 'PODCAST' THEN NEW."targetId" END
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

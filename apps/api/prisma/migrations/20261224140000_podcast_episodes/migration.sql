-- Podcasts' episodes, and what each member listened to (docs/adr/0003-data-model.md).
-- CreateEnum
CREATE TYPE "PodcastEpisodeType" AS ENUM ('FULL', 'TRAILER', 'BONUS');

-- AlterTable
ALTER TABLE "PodcastItem" ADD COLUMN     "episodesSyncedAt" TIMESTAMP(3),
ADD COLUMN     "hasOlderEpisodes" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "serial" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PodcastEpisode" (
    "id" TEXT NOT NULL,
    "podcastItemId" TEXT NOT NULL,
    "guid" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "PodcastEpisodeType" NOT NULL DEFAULT 'FULL',
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "durationSec" INTEGER,
    "season" INTEGER,
    "number" INTEGER,
    "overview" TEXT,
    "url" TEXT,

    CONSTRAINT "PodcastEpisode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PodcastListen" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "listenedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PodcastListen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PodcastEpisode_podcastItemId_publishedAt_idx" ON "PodcastEpisode"("podcastItemId", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PodcastEpisode_podcastItemId_guid_key" ON "PodcastEpisode"("podcastItemId", "guid");

-- CreateIndex
CREATE INDEX "PodcastListen_userId_episodeId_idx" ON "PodcastListen"("userId", "episodeId");

-- CreateIndex
CREATE INDEX "PodcastListen_episodeId_idx" ON "PodcastListen"("episodeId");

-- AddForeignKey
ALTER TABLE "PodcastEpisode" ADD CONSTRAINT "PodcastEpisode_podcastItemId_fkey" FOREIGN KEY ("podcastItemId") REFERENCES "PodcastItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PodcastListen" ADD CONSTRAINT "PodcastListen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PodcastListen" ADD CONSTRAINT "PodcastListen_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "PodcastEpisode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


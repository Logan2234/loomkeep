-- CreateTable
CREATE TABLE "PodcastFavoriteEpisode" (
    "podcastEntryId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PodcastFavoriteEpisode_pkey" PRIMARY KEY ("podcastEntryId","episodeId")
);

-- CreateIndex
CREATE INDEX "PodcastFavoriteEpisode_episodeId_idx" ON "PodcastFavoriteEpisode"("episodeId");

-- AddForeignKey
ALTER TABLE "PodcastFavoriteEpisode" ADD CONSTRAINT "PodcastFavoriteEpisode_podcastEntryId_fkey" FOREIGN KEY ("podcastEntryId") REFERENCES "PodcastEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PodcastFavoriteEpisode" ADD CONSTRAINT "PodcastFavoriteEpisode_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "PodcastEpisode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

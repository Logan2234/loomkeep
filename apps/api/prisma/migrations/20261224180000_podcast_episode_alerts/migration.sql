-- When a member asked to be told of a podcast's new episodes.
-- AlterTable
ALTER TABLE "PodcastEntry" ADD COLUMN     "episodeAlertsAt" TIMESTAMP(3);

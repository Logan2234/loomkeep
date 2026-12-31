-- When a member took a podcast up again: what came out before no longer waits.
-- AlterTable
ALTER TABLE "PodcastEntry" ADD COLUMN     "resumedAt" TIMESTAMP(3);

ALTER TABLE "MusicItem" ADD COLUMN "releaseDatePrecision" "ReleaseDatePrecision";

ALTER TABLE "MusicEntry" ADD COLUMN "releaseReminderAt" TIMESTAMP(3);

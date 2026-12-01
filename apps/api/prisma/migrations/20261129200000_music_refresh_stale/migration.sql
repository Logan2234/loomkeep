-- Music gets the scheduled refresh the other domains have (audit 2026-11-17,
-- BUG-22): its failures set aside, its stalest-first queue indexed.
ALTER TABLE "MusicItem" ADD COLUMN "syncFailedAt" TIMESTAMP(3);

CREATE INDEX "MusicItem_lastSyncedAt_idx" ON "MusicItem"("lastSyncedAt");

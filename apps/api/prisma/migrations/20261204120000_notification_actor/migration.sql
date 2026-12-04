-- The member a social notification is about, so their notifications go with
-- their account whatever their username became (audit 2026-11-17, LEG-05).
ALTER TABLE "Notification" ADD COLUMN "actorId" TEXT;

-- Rows already sent name their actor by username only: those still matching
-- an account get it. A row naming a username changed since can't be traced.
UPDATE "Notification" AS n
SET "actorId" = u."id"
FROM "User" AS u
WHERE n."data" ->> 'actorUsername' = u."username";

CREATE INDEX "Notification_actorId_idx" ON "Notification"("actorId");

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

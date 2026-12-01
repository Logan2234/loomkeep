-- A chat command's data (/review, /list, /saga, /pick, /where) moves off
-- Message, where it was null on almost every row, into MessageCommand.
CREATE TABLE "MessageCommand" (
    "messageId" TEXT NOT NULL,
    "reviewId" TEXT,
    "listId" TEXT,
    "sagaDomain" "Domain",
    "sagaKey" TEXT,
    "pickDomain" "Domain",
    "pickShared" BOOLEAN,
    "pickCount" INTEGER,
    "whereWork" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MessageCommand_pkey" PRIMARY KEY ("messageId")
);

ALTER TABLE "MessageCommand" ADD CONSTRAINT "MessageCommand_messageId_fkey"
  FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "MessageCommand" ("messageId", "reviewId", "listId", "sagaDomain", "sagaKey", "pickDomain", "pickShared", "pickCount", "whereWork")
SELECT "id", "reviewId", "listId", "sagaDomain", "sagaKey", "pickDomain", "pickShared", "pickCount", "whereWork"
FROM "Message"
WHERE num_nonnulls("reviewId", "listId", "sagaDomain", "sagaKey", "pickDomain", "pickShared", "pickCount") > 0
   OR "whereWork";

ALTER TABLE "Message"
  DROP COLUMN "reviewId",
  DROP COLUMN "listId",
  DROP COLUMN "sagaDomain",
  DROP COLUMN "sagaKey",
  DROP COLUMN "pickDomain",
  DROP COLUMN "pickShared",
  DROP COLUMN "pickCount",
  DROP COLUMN "whereWork";

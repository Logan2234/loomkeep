-- ReviewTargetType and CommentTargetType held the same six values: keep one,
-- WorkTargetType, for every column that points at a work, season or episode.
ALTER TYPE "ReviewTargetType" RENAME TO "WorkTargetType";

ALTER TABLE "Comment"
  ALTER COLUMN "targetType" TYPE "WorkTargetType" USING "targetType"::text::"WorkTargetType";
ALTER TABLE "CommentThreadRead"
  ALTER COLUMN "targetType" TYPE "WorkTargetType" USING "targetType"::text::"WorkTargetType";

DROP TYPE "CommentTargetType";

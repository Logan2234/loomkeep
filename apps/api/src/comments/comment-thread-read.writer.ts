import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";

/** What a user's row for a work's comment thread can change. */
export interface CommentThreadReadChange {
  lastReadAt?: Date;
  mutedAt?: Date | null;
  pinnedAt?: Date | null;
  unfollowedAt?: Date | null;
}

/**
 * Saves the user's read position, mute, pin or unfollow on a work's comment
 * thread, as chat's view of that thread changes them. Fails on the
 * WorkTarget foreign key when the work does not exist.
 */
export function saveCommentThreadRead(
  prisma: Prisma.TransactionClient,
  userId: string,
  targetType: WorkTargetType,
  targetId: string,
  change: CommentThreadReadChange,
) {
  return prisma.commentThreadRead.upsert({
    where: { userId_targetType_targetId: { userId, targetType, targetId } },
    update: change,
    create: { userId, targetType, targetId, ...change },
  });
}

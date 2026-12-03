import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";

/**
 * Soft-deletes the user's comments on these targets, for an entry removal:
 * the replies around them keep their place in the thread.
 */
export function eraseUserCommentsOn(
  prisma: Prisma.TransactionClient,
  userId: string,
  targetTypes: WorkTargetType[],
  targetIds: string[],
) {
  return prisma.comment.updateMany({
    where: {
      authorId: userId,
      targetType: { in: targetTypes },
      targetId: { in: targetIds },
      deletedAt: null,
    },
    data: { text: null, deletedAt: new Date() },
  });
}

/** Moves a work's thread onto another target, for a work merged into another. */
export function retargetComments(
  prisma: Prisma.TransactionClient,
  targetType: WorkTargetType,
  fromId: string,
  toId: string,
) {
  return prisma.comment.updateMany({
    where: { targetType, targetId: fromId },
    data: { targetId: toId },
  });
}

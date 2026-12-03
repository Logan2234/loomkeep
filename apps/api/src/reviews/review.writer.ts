import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";

/** Deletes the user's reviews of these targets, for an entry removal. */
export function deleteUserReviewsOn(
  prisma: Prisma.TransactionClient,
  userId: string,
  targetTypes: WorkTargetType[],
  targetIds: string[],
) {
  return prisma.review.deleteMany({
    where: {
      userId,
      targetType: { in: targetTypes },
      targetId: { in: targetIds },
    },
  });
}

/**
 * Moves every review of a work, season or episode onto another of the same
 * kind, for a work merged into its new catalogue copy. The caller settles
 * the users who reviewed both first: a review is unique per user and target.
 */
export function retargetReviews(
  prisma: Prisma.TransactionClient,
  targetType: WorkTargetType,
  fromId: string,
  toId: string,
) {
  return prisma.review.updateMany({
    where: { targetType, targetId: fromId },
    data: { targetId: toId },
  });
}

/** Moves one review onto another target, or deletes it with `null`. */
export function moveReview(
  prisma: Prisma.TransactionClient,
  reviewId: string,
  target: { targetType: WorkTargetType; targetId: string } | null,
) {
  return target
    ? prisma.review.update({ where: { id: reviewId }, data: target })
    : prisma.review.delete({ where: { id: reviewId } });
}

import type { Prisma } from "@prisma/client";

/**
 * Drops the earlier versions of an account's reviews, before it is deleted.
 * The reviews themselves stay, detached, as the deletion warning says; only
 * their author could read the history, so once gone it serves no one.
 */
export function forgetReviewRevisions(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.reviewRevision.deleteMany({ where: { review: { userId } } });
}

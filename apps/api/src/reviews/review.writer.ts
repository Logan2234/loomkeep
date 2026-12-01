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

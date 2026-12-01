import type { Prisma } from "@prisma/client";

/**
 * Records that the sequel alert of notifications/ went out for this
 * announced saga member, so the next scan skips it.
 */
export function markSagaMemberNotified(
  prisma: Prisma.TransactionClient,
  id: string,
) {
  return prisma.sagaMember.update({
    where: { id },
    data: { notifiedAt: new Date() },
  });
}

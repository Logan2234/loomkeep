import type { Prisma } from "@prisma/client";

/**
 * Records that the sequel alert of notifications/ went out for this
 * announced game, so the next scan skips it.
 */
export function markGameSagaMemberNotified(
  prisma: Prisma.TransactionClient,
  id: string,
) {
  return prisma.gameSagaMember.update({
    where: { id },
    data: { notifiedAt: new Date() },
  });
}

import type { Prisma } from "@prisma/client";

/** Drops one recipient's notification by its dedupe key, if it is there. */
export function deleteNotificationByDedupeKey(
  prisma: Prisma.TransactionClient,
  userId: string,
  dedupeKey: string,
) {
  return prisma.notification.deleteMany({ where: { userId, dedupeKey } });
}

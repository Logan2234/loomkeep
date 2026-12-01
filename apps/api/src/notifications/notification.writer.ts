import type { Prisma } from "@prisma/client";

/**
 * Drops the other members' notifications that name `username` as their
 * actor, before the account is deleted: left behind, they'd point at a
 * missing profile, or at whoever takes the name next.
 */
export function deleteNotificationsNamingActor(
  prisma: Prisma.TransactionClient,
  actorUserId: string,
  username: string,
) {
  return prisma.notification.deleteMany({
    where: {
      userId: { not: actorUserId },
      data: { path: ["actorUsername"], equals: username },
    },
  });
}

/** Drops one recipient's notification by its dedupe key, if it is there. */
export function deleteNotificationByDedupeKey(
  prisma: Prisma.TransactionClient,
  userId: string,
  dedupeKey: string,
) {
  return prisma.notification.deleteMany({ where: { userId, dedupeKey } });
}

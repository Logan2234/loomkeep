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

/**
 * Moves the alerts of an episode onto the episode that replaces it, for a
 * work merged into another: a user already alerted for the new one keeps
 * that alert alone.
 */
export async function retargetEpisodeNotifications(
  prisma: Prisma.TransactionClient,
  fromEpisodeId: string,
  toEpisodeId: string,
  url: string,
): Promise<void> {
  const rows = await prisma.notification.findMany({
    where: { dedupeKey: `episode:${fromEpisodeId}` },
    select: { id: true, userId: true },
  });

  for (const row of rows) {
    const taken = await prisma.notification.count({
      where: { userId: row.userId, dedupeKey: `episode:${toEpisodeId}` },
    });
    await (taken > 0
      ? prisma.notification.delete({ where: { id: row.id } })
      : prisma.notification.update({
          where: { id: row.id },
          data: { dedupeKey: `episode:${toEpisodeId}`, url },
        }));
  }
}

/** Rewrites the users' notification links from a page that moved. */
export function relinkNotifications(
  prisma: Prisma.TransactionClient,
  userIds: string[],
  oldUrl: string,
  newUrl: string,
) {
  return prisma.notification.updateMany({
    where: { userId: { in: userIds }, url: oldUrl },
    data: { url: newUrl },
  });
}

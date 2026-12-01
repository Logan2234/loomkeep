import type { Prisma } from "@prisma/client";

/**
 * Removes these memberships and the mutes that belonged to them, for a block
 * in social/: one statement per table, to batch in the block's transaction.
 */
export function deleteListMemberships(
  prisma: Prisma.TransactionClient,
  memberships: { id: string; listId: string; userId: string }[],
) {
  return [
    prisma.listMember.deleteMany({
      where: { id: { in: memberships.map((m) => m.id) } },
    }),
    prisma.listNotificationMute.deleteMany({
      where: {
        OR: memberships.map((m) => ({ listId: m.listId, userId: m.userId })),
      },
    }),
  ];
}

/** Makes every list the user owns private, for a profile gone ghost. */
export function makeOwnedListsPrivate(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.list.updateMany({
    where: { userId, visibility: { not: "PRIVATE" } },
    data: { visibility: "PRIVATE" },
  });
}

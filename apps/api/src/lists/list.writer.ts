import type { WorkTargetType } from "@loomkeep/shared/enums";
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

/**
 * Moves the list items of a work onto another target, for a work merged
 * into another: a list that already holds the new target keeps that item.
 */
export async function retargetListItems(
  prisma: Prisma.TransactionClient,
  targetType: WorkTargetType,
  fromId: string,
  toId: string,
): Promise<void> {
  const holding = await prisma.listItem.findMany({
    where: { targetType, targetId: toId },
    select: { listId: true },
  });
  await prisma.listItem.deleteMany({
    where: {
      targetType,
      targetId: fromId,
      listId: { in: holding.map((l) => l.listId) },
    },
  });
  await prisma.listItem.updateMany({
    where: { targetType, targetId: fromId },
    data: { targetId: toId },
  });
}

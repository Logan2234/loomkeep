import type { Prisma } from "@prisma/client";

/**
 * Re-anchors the XP earned on a row onto the row that replaces it, for a
 * work merged into another, so it can't be earned twice. A gain the new row
 * already holds stays on the old one.
 */
export async function reanchorXp(
  prisma: Prisma.TransactionClient,
  sourceType: string,
  fromId: string,
  toId: string,
): Promise<void> {
  const rows = await prisma.xpEntry.findMany({
    where: { sourceType, sourceId: fromId },
    select: { id: true, userId: true, reason: true },
  });

  for (const row of rows) {
    const taken = await prisma.xpEntry.count({
      where: {
        userId: row.userId,
        reason: row.reason,
        sourceType,
        sourceId: toId,
        revokedAt: null,
      },
    });

    if (taken === 0) {
      await prisma.xpEntry.update({
        where: { id: row.id },
        data: { sourceId: toId },
      });
    }
  }
}

/** Rewrites the users' XP history links from a page that moved. */
export function relinkXp(
  prisma: Prisma.TransactionClient,
  userIds: string[],
  oldHref: string,
  newHref: string,
) {
  return prisma.xpEntry.updateMany({
    where: { userId: { in: userIds }, href: oldHref },
    data: { href: newHref },
  });
}

import type { Prisma } from "@prisma/client";

/** The user's entitlement row, created on the default plan if missing. */
export function ensureUserEntitlement(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.userEntitlement.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

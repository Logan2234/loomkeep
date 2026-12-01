import type { Prisma } from "@prisma/client";

/** Email changes never confirmed before `now`, for security/'s daily purge. */
export function deleteExpiredEmailChangeRequests(
  prisma: Prisma.TransactionClient,
  now: Date,
) {
  return prisma.emailChangeRequest.deleteMany({
    where: { expiresAt: { lt: now } },
  });
}

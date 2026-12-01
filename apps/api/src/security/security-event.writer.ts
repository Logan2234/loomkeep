import type { Prisma } from "@prisma/client";

/**
 * Called just before an account is deleted: its trail survives (SetNull),
 * and what survives must not name the person. An email change logs
 * "old → new", a passkey or key name can be a first name. The USER_DELETED
 * event keeps its detail: it is the trace of the deletion itself.
 */
export function forgetSecurityEventDetails(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.securityEvent.updateMany({
    where: { userId, type: { not: "USER_DELETED" } },
    data: { detail: null },
  });
}

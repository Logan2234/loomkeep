import type { Prisma } from "@prisma/client";

/**
 * Called just before an account is deleted: the invitations sent to its
 * address stay as the inviter's history, without the address.
 */
export function forgetInvitationEmail(
  prisma: Prisma.TransactionClient,
  email: string,
) {
  return prisma.invitation.updateMany({
    where: { email: { equals: email, mode: "insensitive" } },
    data: { email: null },
  });
}

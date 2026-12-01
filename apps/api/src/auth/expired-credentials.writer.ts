import type { Prisma } from "@prisma/client";

/**
 * Deletes the auth module's one-time secrets expired before `now`, for the
 * daily purge of security/: abandoned second-factor logins and passkey
 * prompts, unclicked reset or verification links, and the consumed refresh
 * tokens kept for reuse detection. One statement per table, to batch in a
 * transaction.
 */
export function deleteExpiredAuthCredentials(
  prisma: Prisma.TransactionClient,
  now: Date,
) {
  const expired = { expiresAt: { lt: now } };
  return [
    prisma.mfaLoginChallenge.deleteMany({ where: expired }),
    prisma.webauthnChallenge.deleteMany({ where: expired }),
    prisma.userToken.deleteMany({ where: expired }),
    prisma.consumedRefreshToken.deleteMany({ where: expired }),
  ];
}

import type { Prisma } from "@prisma/client";

/**
 * Serialises the transactions that share `scope` (and `key`), until commit or
 * rollback. Two versions run side by side during a deployment: changing what
 * an existing caller passes lets them both through.
 */
export async function lockFor(
  tx: Prisma.TransactionClient,
  scope: string,
  key?: string,
): Promise<void> {
  // Postgres keeps the one-key and two-key locks in separate spaces.
  if (key === undefined) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scope}::text))`;
  } else {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scope}::text), hashtext(${key}::text))`;
  }
}

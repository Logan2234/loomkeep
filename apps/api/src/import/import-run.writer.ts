import { Prisma } from "@prisma/client";

/**
 * Called just before an account is deleted: its import runs survive
 * (SetNull), and a summary or an error can quote an external profile.
 */
export function forgetImportRunDetails(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.importRun.updateMany({
    where: { userId },
    data: { summary: null, error: null, details: Prisma.DbNull },
  });
}

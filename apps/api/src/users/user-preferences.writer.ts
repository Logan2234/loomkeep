import type { Prisma } from "@prisma/client";

/**
 * Turns the newsletter off, for the one-click unsubscribe link of
 * newsletter/, which has no session. Only an actual opt-out is dated:
 * following the link again, or after turning the newsletter off in the
 * settings, keeps the first date.
 */
export async function optOutOfNewsletter(
  prisma: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const { count } = await prisma.userPreferences.updateMany({
    where: { userId, notifyNewsletter: true },
    data: { notifyNewsletter: false },
  });

  if (count > 0) {
    const newsletterOptOutAt = new Date();
    await prisma.userConsent.upsert({
      where: { userId },
      create: { userId, newsletterOptOutAt },
      update: { newsletterOptOutAt },
    });
  }
}

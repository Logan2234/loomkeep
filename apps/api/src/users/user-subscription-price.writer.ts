import type { PrismaService } from "../prisma/prisma.service";

/**
 * Sets what the user pays each month for one streaming service, or clears
 * it with `null`. The one write to UserSubscriptionPrice: the subscriptions
 * bilan of ee/ owns the feature, the users module the table.
 */
export async function saveSubscriptionPrice(
  prisma: PrismaService,
  userId: string,
  providerId: number,
  price: { amountMinor: number; currency: string } | null,
): Promise<void> {
  if (!price) {
    await prisma.userSubscriptionPrice.deleteMany({
      where: { userId, providerId },
    });
    return;
  }

  await prisma.userSubscriptionPrice.upsert({
    where: { userId_providerId: { userId, providerId } },
    create: { userId, providerId, ...price },
    update: price,
  });
}

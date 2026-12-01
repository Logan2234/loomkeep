import type { Prisma } from "@prisma/client";

// The gamified onboarding of gamification/onboarding keeps its progress on
// UserOnboarding, beside the users module's own steps.

/** The gamified checklist is done: every applicable step done or skipped. */
export function markGamifiedOnboardingCompleted(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  const gamifiedCompletedAt = new Date();
  return prisma.userOnboarding.upsert({
    where: { userId },
    create: { userId, gamifiedCompletedAt },
    update: { gamifiedCompletedAt },
  });
}

/** Replaces the steps of the gamified checklist the user skipped. */
export function saveSkippedOnboardingSteps(
  prisma: Prisma.TransactionClient,
  userId: string,
  skippedSteps: string[],
) {
  return prisma.userOnboarding.upsert({
    where: { userId },
    create: { userId, skippedSteps },
    update: { skippedSteps },
  });
}

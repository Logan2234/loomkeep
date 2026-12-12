import type { Prisma, ProfileAccess, Role } from "@prisma/client";

// The User columns another module keeps: the users module owns the table,
// these are the only writes to it from outside users/, auth/ and account/.

/** The badge showcase of gamification/achievements. */
export function saveEquippedBadgeKeys(
  prisma: Prisma.TransactionClient,
  userId: string,
  equippedBadgeKeys: string[],
) {
  return prisma.user.update({
    where: { id: userId },
    data: { equippedBadgeKeys },
  });
}

/** When the bell was last opened: the notifications after it are unseen. */
export function markNotificationsSeen(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.user.update({
    where: { id: userId },
    data: { notificationsSeenAt: new Date() },
  });
}

/** Who can see the profile, set from social's privacy settings. */
export function saveProfileAccess(
  prisma: Prisma.TransactionClient,
  userId: string,
  profileAccess: ProfileAccess,
) {
  return prisma.user.update({
    where: { id: userId },
    data: { profileAccess },
  });
}

/** Whether the member search finds the account, from social's privacy settings. */
export function saveDiscoverable(
  prisma: Prisma.TransactionClient,
  userId: string,
  discoverable: boolean,
) {
  return prisma.user.update({ where: { id: userId }, data: { discoverable } });
}

/** An admin changes an account's role. */
export function saveRole(
  prisma: Prisma.TransactionClient,
  userId: string,
  role: Role,
) {
  return prisma.user.update({ where: { id: userId }, data: { role } });
}

/** An admin lifts a suspension early. Counts 0 for an unknown account. */
export function liftSuspension(
  prisma: Prisma.TransactionClient,
  userId: string,
) {
  return prisma.user.updateMany({
    where: { id: userId },
    data: { suspendedUntil: null },
  });
}

/** The measures a moderator takes on a reported profile. */
export interface ProfileModeration {
  removeAvatar?: boolean;
  clearBio?: boolean;
  displayName?: string;
  suspendUntil?: Date | null;
}

/**
 * Applies `measures` to the profile. Two writes: run it in the moderation
 * decision's transaction.
 */
export async function moderateProfile(
  tx: Prisma.TransactionClient,
  userId: string,
  measures: ProfileModeration,
): Promise<void> {
  if (measures.removeAvatar) {
    await tx.userAvatar.deleteMany({ where: { userId } });
  }

  await tx.user.update({
    where: { id: userId },
    data: {
      ...(measures.removeAvatar && { avatarUpdatedAt: null }),
      ...(measures.clearBio && { bio: null }),
      ...(measures.displayName && { displayName: measures.displayName }),
      ...(measures.suspendUntil && { suspendedUntil: measures.suspendUntil }),
    },
  });
}

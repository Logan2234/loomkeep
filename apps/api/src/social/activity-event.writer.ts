import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";

/**
 * Points the feed events of a work at another target, for a work merged
 * into its new catalogue copy. `workType` follows by trigger.
 */
export function retargetActivityEvents(
  prisma: Prisma.TransactionClient,
  targetType: WorkTargetType,
  fromId: string,
  to: { targetId: string; href: string },
) {
  return prisma.activityEvent.updateMany({
    where: { targetType, targetId: fromId },
    data: to,
  });
}

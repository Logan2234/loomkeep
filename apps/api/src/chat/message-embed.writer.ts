import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";

/**
 * Points the chat cards of a work at another target, for a work merged into
 * its new catalogue copy: the link follows, and the kind when it changed (an
 * anime film is a film).
 */
export function retargetMessageEmbeds(
  prisma: Prisma.TransactionClient,
  targetType: WorkTargetType,
  fromId: string,
  to: { targetId: string; href: string; kind?: string },
) {
  return prisma.messageEmbed.updateMany({
    where: { targetType, targetId: fromId },
    data: to,
  });
}

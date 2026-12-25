import { MESSAGE_LIST_WORKS } from "@loomkeep/shared/contracts";
import { Injectable } from "@nestjs/common";
import type { MessageListResponseDto } from "../chat/dto/chat-response.dto";
import { PrismaService } from "../prisma/prisma.service";
import { resolveTargetSummaries } from "../reviews/review-target.mapper";
import { VisibilityService } from "../social/visibility.service";
import { resolveOwnVisibility } from "../social/visibility.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";

/**
 * Lists as the cards of the messages that share them.
 */
@Injectable()
export class ListCardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
  ) {}

  /**
   * Lists as a message's card shows them to the viewer, by id: the ones still
   * there that they may see — own, edited, or open to them by their owner's
   * audience.
   */
  async messageCards(
    viewerId: string,
    ids: string[],
  ): Promise<Map<string, MessageListResponseDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.list.findMany({
      where: { id: { in: ids } },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        members: { where: { userId: viewerId }, select: { userId: true } },
        items: { orderBy: { position: "asc" }, take: MESSAGE_LIST_WORKS },
        _count: { select: { items: true } },
      },
    });

    const visible: typeof rows = [];

    for (const row of rows) {
      if (
        row.userId === viewerId ||
        row.members.length > 0 ||
        resolveOwnVisibility(
          row.visibility,
          row.user.profileAccess,
          await this.visibility.getRelation(viewerId, row.user),
        )
      ) {
        visible.push(row);
      }
    }

    const targets = await resolveTargetSummaries(
      this.prisma,
      visible.flatMap((r) => r.items),
    );
    return new Map(
      visible.map((r) => [
        r.id,
        {
          id: r.id,
          title: r.title,
          kind: r.kind,
          visibility: r.visibility,
          itemCount: r._count.items,
          works: r.items.map((i) => {
            const target = targets.get(`${i.targetType}:${i.targetId}`);
            return {
              title: target?.title ?? "",
              imageUrl: target?.imageUrl ?? null,
            };
          }),
          ownerName: r.user.displayName,
          mine: r.userId === viewerId,
          updatedAt: r.updatedAt.toISOString(),
        },
      ]),
    );
  }
}

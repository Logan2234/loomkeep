import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Single source of truth for the "is there a block between these two users?"
 * question — reused everywhere blocks gate a read or a notification, so the
 * directional semantics stay consistent instead of being reimplemented ad hoc.
 */
@Injectable()
export class BlockService {
  constructor(private readonly prisma: PrismaService) {}

  async blockedEitherWayIds(
    viewerId: string,
    authorIds: string[],
  ): Promise<Set<string>> {
    const ids = [...new Set(authorIds)].filter((id) => id !== viewerId);
    if (ids.length === 0) return new Set();
    const blocks = await this.prisma.block.findMany({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: { in: ids } },
          { blockedId: viewerId, blockerId: { in: ids } },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });
    return new Set(
      blocks.map((block) =>
        block.blockerId === viewerId ? block.blockedId : block.blockerId,
      ),
    );
  }

  /** Whether `blockerId` has specifically blocked `blockedId`. */
  async isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
    const block = await this.prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId, blockedId } },
    });
    return block !== null;
  }

  /** Whether a block exists between the two users, in either direction. */
  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
      select: { blockerId: true },
    });
    return block !== null;
  }

  /** The block rows between two users, so a caller can tell who blocked whom. */
  /** The blocks between `viewerId` and any of `ids`, in either direction. */
  async findBlocksWith(viewerId: string, ids: string[]) {
    return this.prisma.block.findMany({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: { in: ids } },
          { blockerId: { in: ids }, blockedId: viewerId },
        ],
      },
    });
  }

  async findBlocksBetween(a: string, b: string) {
    return this.prisma.block.findMany({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
  }
}

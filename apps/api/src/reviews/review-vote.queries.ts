import { ReviewVoteValue } from "@loomkeep/shared/enums";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Net score (upvotes minus downvotes) + the viewer's own vote for several
 * reviews at once, batched to avoid one query per row.
 */
export async function voteInfoBatch(
  prisma: PrismaService,
  reviewIds: string[],
  viewerId: string,
): Promise<Map<string, { score: number; myVote: ReviewVoteValue | null }>> {
  const result = new Map<
    string,
    { score: number; myVote: ReviewVoteValue | null }
  >();
  if (reviewIds.length === 0) return result;

  const [grouped, mine] = await Promise.all([
    prisma.reviewVote.groupBy({
      by: ["reviewId", "value"],
      where: { reviewId: { in: reviewIds } },
      _count: { _all: true },
    }),
    prisma.reviewVote.findMany({
      where: { reviewId: { in: reviewIds }, userId: viewerId },
      select: { reviewId: true, value: true },
    }),
  ]);

  const scores = new Map<string, number>();

  for (const g of grouped) {
    const delta = g.value === "UP" ? g._count._all : -g._count._all;
    scores.set(g.reviewId, (scores.get(g.reviewId) ?? 0) + delta);
  }

  const mineMap = new Map(mine.map((m) => [m.reviewId, m.value]));

  for (const id of reviewIds) {
    result.set(id, {
      score: scores.get(id) ?? 0,
      myVote: mineMap.get(id) ?? null,
    });
  }

  return result;
}

export async function voteInfo(
  prisma: PrismaService,
  reviewId: string,
  viewerId: string,
): Promise<{ score: number; myVote: ReviewVoteValue | null }> {
  const map = await voteInfoBatch(prisma, [reviewId], viewerId);
  return map.get(reviewId) ?? { score: 0, myVote: null };
}

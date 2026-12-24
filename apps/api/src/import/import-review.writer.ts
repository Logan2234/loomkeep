import { REVIEW_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";
import type { ReviewService } from "../reviews/review.service";
import { isUnreleasedError } from "./unreleased.util";

/** The ratings and reviews an import carries, whatever its source. */
export class ImportReviewWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewService,
  ) {}

  /**
   * Writes the source's rating, carrying its review body when there is one.
   *
   * A review needs a rating to exist at all (`Review.rating` is mandatory), so
   * text without stars, possible on Letterboxd, is dropped rather than
   * invented as a 0. Visibility is left to `upsert`, which applies the user's
   * own default: an import must not decide who sees their writing. A rating
   * or review the user already has here is theirs: the import leaves it.
   *
   * A title that is not out yet refuses a rating; the import skips it rather
   * than failing on one row.
   */
  async write(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    rating: number | null | undefined,
    review?: string | null,
  ): Promise<void> {
    if (rating === null || rating === undefined) return;

    const existing = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { id: true },
    });
    if (existing) return;

    try {
      if (review) {
        await this.reviews.upsert(
          userId,
          targetType,
          targetId,
          { rating, text: review.slice(0, REVIEW_TEXT_MAX_LENGTH) },
          { imported: true },
        );
        return;
      }

      await this.reviews.setRating(userId, targetType, targetId, rating, {
        imported: true,
      });
    } catch (error) {
      if (!isUnreleasedError(error)) throw error;
    }
  }
}

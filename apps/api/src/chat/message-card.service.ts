import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { ListCardService } from "../lists/list-card.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import { ownedWorks } from "../work/owned-works.queries";
import { type MessageRow } from "./chat.queries";
import type { MessageResponseDto } from "./dto/chat-response.dto";
import { type MessageCards, toMessageDto } from "./message.mapper";

/**
 * The cards a message draws besides its text (works, reviews, lists), as one
 * viewer may see them.
 */
@Injectable()
export class MessageCardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewService,
    private readonly listCards: ListCardService,
  ) {}

  async cardsFor(viewerId: string, rows: MessageRow[]): Promise<MessageCards> {
    const live = rows.filter((row) => !row.deletedAt);
    const idsOf = (ids: (string | null)[]) => [
      ...new Set(ids.filter((id): id is string => id !== null)),
    ];
    const [owned, reviews, lists, ratings] = await Promise.all([
      this.ownedWorks(
        viewerId,
        live.flatMap((row) => row.embeds),
      ),
      this.reviews.messageCards(
        viewerId,
        live.flatMap((row) =>
          row.command?.reviewId
            ? [{ reviewId: row.command.reviewId, senderId: row.authorId }]
            : [],
        ),
      ),
      this.listCards.messageCards(
        viewerId,
        idsOf(live.map((row) => row.command?.listId ?? null)),
      ),
      this.reviews.senderRatings(
        viewerId,
        live.flatMap((row) =>
          row.embeds.flatMap(({ targetType, targetId }) =>
            row.authorId && targetType && targetId
              ? [{ userId: row.authorId, targetType, targetId }]
              : [],
          ),
        ),
      ),
    ]);
    return { owned, reviews, lists, ratings };
  }

  async dtoFor(row: MessageRow, viewerId: string): Promise<MessageResponseDto> {
    return toMessageDto(row, viewerId, await this.cardsFor(viewerId, [row]));
  }

  /** The works among these cards the viewer already tracks. */
  ownedWorks(
    userId: string,
    embeds: { targetType: string | null; targetId: string | null }[],
  ): Promise<Set<string>> {
    return ownedWorks(
      this.prisma,
      userId,
      embeds.flatMap(({ targetType, targetId }) =>
        targetType && targetId ? [{ targetType, targetId }] : [],
      ),
    );
  }

  async ensureOwnReview(authorId: string, reviewId: string): Promise<void> {
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, userId: authorId },
      select: { id: true },
    });

    if (!review) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ChatReviewNotFound,
      );
    }
  }

  /** A list goes into a conversation only when both members may open it. */
  async ensureSharedList(
    listId: string,
    memberIds: (string | undefined)[],
  ): Promise<void> {
    for (const userId of memberIds) {
      const visible =
        userId !== undefined &&
        (await this.listCards.messageCards(userId, [listId])).has(listId);

      if (!visible) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.ChatListNotShareable,
        );
      }
    }
  }
}

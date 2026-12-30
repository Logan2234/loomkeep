import { type MessageWorkKind } from "@loomkeep/shared/contracts";
import { summarizeReactions } from "../comments/reaction-summary.util";
import { savedCoverUrl } from "../podcasts/podcast-cover.util";
import { ratingKey } from "../reviews/rating-key.util";
import { toUserSummaryDto } from "../users/avatar.util";
import { type MessageRow } from "./chat.queries";
import type {
  MessageListResponseDto,
  MessagePickResponseDto,
  MessagePollResponseDto,
  MessageQuoteResponseDto,
  MessageResponseDto,
  MessageReviewResponseDto,
  MessageSagaRefResponseDto,
} from "./dto/chat-response.dto";

/** What drawing messages for one viewer needs beyond their rows. */
export type MessageCards = {
  /** The works among their cards the viewer already tracks. */
  owned: ReadonlySet<string>;
  reviews: ReadonlyMap<string, MessageReviewResponseDto>;
  /** The senders' own ratings of the works they sent, by `ratingKey`. */
  ratings: ReadonlyMap<string, number>;
  /** Only the lists the viewer may see. */
  lists: ReadonlyMap<string, MessageListResponseDto>;
};

export function toMessageDto(
  row: MessageRow,
  viewerId: string,
  cards: MessageCards,
): MessageResponseDto {
  const { reactions, myReaction } = summarizeReactions(row.reactions, viewerId);
  const command = row.deletedAt ? null : row.command;
  const reviewId = command?.reviewId;
  const listId = command?.listId;
  const review = reviewId ? (cards.reviews.get(reviewId) ?? null) : null;
  const list = listId ? (cards.lists.get(listId) ?? null) : null;

  return {
    id: row.id,
    conversationId: row.conversationId,
    authorId: row.authorId,
    mine: row.authorId === viewerId,
    text: row.deletedAt ? null : row.text,
    spoiler: row.spoiler,
    edited: row.editedAt !== null,
    deleted: row.deletedAt !== null,
    deletedByAdmin: row.deletedByAdmin,
    reactions,
    myReaction,
    works: row.deletedAt
      ? []
      : row.embeds.map(({ targetType, targetId, ...embed }) => ({
          ...embed,
          imageUrl: savedCoverUrl(embed),
          kind: embed.kind as MessageWorkKind,
          inLibrary: cards.owned.has(`${targetType}:${targetId}`),
          removed: targetId === null,
          senderRating:
            row.authorId && targetType && targetId
              ? (cards.ratings.get(
                  ratingKey({ userId: row.authorId, targetType, targetId }),
                ) ?? null)
              : null,
        })),
    review,
    list,
    gone: reviewId && !review ? "review" : listId && !list ? "list" : null,
    poll: row.deletedAt ? null : toPollDto(row.poll, viewerId),
    saga:
      command?.sagaDomain && command.sagaKey
        ? {
            domain: command.sagaDomain as MessageSagaRefResponseDto["domain"],
            key: command.sagaKey,
          }
        : null,
    pick: command?.pickDomain
      ? {
          domain: command.pickDomain as MessagePickResponseDto["domain"],
          shared: command.pickShared ?? false,
          count: command.pickCount ?? 0,
        }
      : null,
    where: command?.whereWork ?? false,
    pinned: row.pinnedAt !== null,
    forwarded: row.forwarded,
    replyTo: row.deletedAt ? null : toQuoteDto(row.replyTo, viewerId),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toQuoteDto(
  quoted: MessageRow["replyTo"],
  viewerId: string,
): MessageQuoteResponseDto | null {
  if (!quoted) return null;
  const deleted = quoted.deletedAt !== null;
  const hidden = deleted || quoted.spoiler;
  const work = hidden ? undefined : quoted.embeds[0];
  const poll = hidden ? null : quoted.poll;
  const command = hidden ? null : quoted.command;

  return {
    id: quoted.id,
    mine: quoted.authorId === viewerId,
    deleted,
    spoiler: !deleted && quoted.spoiler,
    text: hidden ? null : quoted.text,
    // A review or a list is only named: who may see it depends on the viewer.
    attachment: poll
      ? "poll"
      : command?.reviewId
        ? "review"
        : command?.listId
          ? "list"
          : command?.sagaKey
            ? "saga"
            : work
              ? "work"
              : null,
    title: poll?.question ?? work?.title ?? null,
    imageUrl: work ? savedCoverUrl(work) : null,
  };
}

function toPollDto(
  poll: MessageRow["poll"],
  viewerId: string,
): MessagePollResponseDto | null {
  if (!poll) return null;
  return {
    question: poll.question,
    options: poll.options.map((option) => ({
      ...option,
      imageUrl: savedCoverUrl(option),
      voters: poll.votes
        .filter((vote) => vote.optionId === option.id)
        .map((vote) => toUserSummaryDto(vote.user)),
    })),
    myVote:
      poll.votes.find((vote) => vote.userId === viewerId)?.optionId ?? null,
  };
}

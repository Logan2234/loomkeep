import type {
  MessageDto,
  MessageQuoteDto,
} from "#lib/api/generated/contracts.js";

/**
 * How a message reads once quoted: what the API sends in `replyTo`, built
 * here for the composer and to follow a quoted message that just changed.
 */
export function quoteOf(message: MessageDto): MessageQuoteDto {
  const { deleted } = message;
  const hidden = deleted || message.spoiler;
  const work = hidden ? undefined : message.works[0];
  const poll = hidden ? null : message.poll;
  const attachment = hidden
    ? null
    : poll
      ? "poll"
      : message.review || message.gone === "review"
        ? "review"
        : message.list || message.gone === "list"
          ? "list"
          : message.saga
            ? "saga"
            : work
              ? "work"
              : null;

  return {
    id: message.id,
    mine: message.mine,
    deleted,
    spoiler: !deleted && message.spoiler,
    text: hidden ? null : message.text,
    attachment,
    title: poll?.question ?? work?.title ?? null,
    imageUrl: work?.imageUrl ?? null,
  };
}

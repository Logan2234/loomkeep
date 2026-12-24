<script lang="ts">
  // "Partager à un ami": a work's comment, quoted in a private message to
  // each friend picked, with the work's card and a link back to the comment
  // in its discussion — a comment's "Transférer".
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import { recommendWork } from "#lib/api/chat.js";
  import { chatPreview, mentionToken } from "#lib/chat/chat-markdown.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { WorkTargetType } from "@loomkeep/shared/enums";
  import SendToFriendsModal from "./SendToFriendsModal.svelte";

  let {
    comment,
    targetType,
    targetId,
    title,
    href,
    onclose,
  }: {
    comment: CommentDto;
    targetType: WorkTargetType;
    targetId: string;
    /** The work's title and page: the card the message carries. */
    title: string;
    href: string;
    onclose: () => void;
  } = $props();

  const QUOTE_MAX = 280;

  // The comment quoted line by line — still behind a spoiler if it was one —
  // then who wrote it, and where, linked back to it.
  function messageText(): string {
    const text = (comment.text ?? "").slice(0, QUOTE_MAX);
    const body = comment.spoilerTag ? `||${text}||` : text;
    const quote = body
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
    const author = comment.author?.displayName ?? m.common_deleted_user();
    const link = `${href}?work=${targetType}:${targetId}&comment=${comment.id}`;
    return `${quote}\n— ${author} · ${mentionToken(title, link)}`;
  }
</script>

<SendToFriendsModal
  title={m.chat_share_comment()}
  preview={comment.spoilerTag
    ? m.chat_spoiler_reveal()
    : chatPreview(comment.text ?? "")}
  icon="send"
  sendLabel={(count) =>
    count > 1
      ? m.chat_recommend_send_many({ count })
      : m.chat_recommend_send_one()}
  send={(usernames) =>
    recommendWork({ usernames, text: messageText(), work: href })}
  {onclose} />

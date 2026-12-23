<script lang="ts">
  // "Transférer": a copy of the message to each friend picked, in their own
  // conversation, marked forwarded.
  import type {
    ConversationDto,
    MessageDto,
  } from "#lib/api/generated/contracts.js";
  import { forwardMessage } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { chatPreview } from "#lib/chat/chat-markdown.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import SendToFriendsModal from "./SendToFriendsModal.svelte";

  let {
    message,
    onclose,
  }: {
    message: MessageDto;
    onclose: () => void;
  } = $props();

  // The conversation it comes from: it isn't forwarded back there.
  const origin = useQueryClient().getQueryData<ConversationDto>(
    keys.chat.conversation(message.conversationId),
  )?.peer?.username;

  const preview = $derived(
    message.spoiler
      ? m.chat_spoiler_reveal()
      : message.text
        ? chatPreview(message.text)
        : message.works.map((work) => work.title).join(", "),
  );
</script>

<SendToFriendsModal
  title={m.chat_forward()}
  {preview}
  icon="forward"
  exclude={origin ? [origin] : []}
  sendLabel={(count) =>
    count > 1 ? m.chat_forward_to_many({ count }) : m.chat_forward()}
  send={(usernames) => forwardMessage(message.id, { usernames })}
  {onclose} />

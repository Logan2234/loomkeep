<script lang="ts">
  // Something quoted, sent into the conversation of each friend picked.
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import ChatFriendPicker from "./ChatFriendPicker.svelte";

  let {
    title,
    preview,
    icon,
    exclude = [],
    sendLabel,
    send,
    onclose,
  }: {
    title: string;
    /** The start of what is sent. */
    preview: string;
    icon: IconName;
    /** Friends it can't go to. */
    exclude?: string[];
    /** The button's name, for how many friends are picked. */
    sendLabel: (count: number) => string;
    send: (usernames: string[]) => Promise<{ sent: number }>;
    onclose: () => void;
  } = $props();

  let picked = $state<string[]>([]);

  const sendMut = createApiMutation(() => ({
    mutate: () => send(picked),
    onSuccess: ({ sent }) => {
      toast.success(
        sent > 1
          ? m.chat_forward_sent_many({ count: sent })
          : m.chat_forward_sent_one(),
      );
      onclose();
    },
    invalidates: invalidate.chatConversations(),
    errorToast: true,
  }));
</script>

<Modal {title} {onclose}>
  <div class="flex flex-col gap-4">
    <p class="bg-surface-2 text-dim line-clamp-3 rounded-xl px-3 py-2 text-sm">
      {preview}
    </p>
    <ChatFriendPicker bind:picked label={m.chat_forward_to()} {exclude} />
  </div>

  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={picked.length === 0 || sendMut.loading}
        onclick={() => sendMut.mutate()}>
        <Icon name={icon} class="h-4 w-4" />
        {sendLabel(picked.length)}
      </button>
    </div>
  {/snippet}
</Modal>

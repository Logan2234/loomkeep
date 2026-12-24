<script lang="ts">
  // "Amis" and "Œuvres" over a conversation list, each with its unread count.
  import { chat } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";

  let {
    unread,
    worksUnread,
    size,
    onfriends,
  }: {
    unread: number;
    worksUnread: number;
    /** A tab's height and text: the sheet's are larger, for touch. */
    size: string;
    /** Once back on the friends' tab. */
    onfriends: () => void;
  } = $props();
</script>

{#snippet tab(
  id: "friends" | "works",
  label: string,
  count: number,
  onclick: () => void,
)}
  <button
    type="button"
    role="tab"
    aria-selected={chat.tab === id}
    class="flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-150 {size}
      {chat.tab === id ? 'bg-surface-2 text-fg' : 'text-dim'}"
    {onclick}>
    {label}
    {#if count > 0}
      <span
        class="bg-accent text-accent-fg grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-mono text-[0.68rem] font-bold">
        {count > 99 ? "99+" : count}
      </span>
    {/if}
  </button>
{/snippet}

<div role="tablist" class="bg-bg grid grid-cols-2 gap-1 rounded-xl p-1">
  {@render tab("friends", m.common_friends(), unread, () => {
    chat.tab = "friends";
    onfriends();
  })}
  {@render tab(
    "works",
    m.common_works(),
    worksUnread,
    () => (chat.tab = "works"),
  )}
</div>

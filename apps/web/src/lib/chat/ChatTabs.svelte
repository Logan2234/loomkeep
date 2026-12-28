<script lang="ts">
  // "Amis" and "Œuvres" over a conversation list, each with its unread count.
  import Tabs from "#lib/ui/Tabs.svelte";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";

  let {
    unread,
    worksUnread,
    onfriends,
  }: {
    unread: number;
    worksUnread: number;
    /** Once back on the friends' tab. */
    onfriends: () => void;
  } = $props();
</script>

<!-- The list slides between them on its own (tabSwipe around it). -->
<Tabs
  class="mx-0!"
  swipe={false}
  label={m.chat_title()}
  tabs={[
    { value: "friends", label: m.common_friends(), count: unread },
    { value: "works", label: m.common_works(), count: worksUnread },
  ]}
  current={chat.tab}
  onSelect={(next) => {
    chat.tab = next;
    if (next === "friends") onfriends();
  }} />

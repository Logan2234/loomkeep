<script lang="ts">
  // Messages on the compact shell: a full-screen veil, opened from the edge
  // tab.
  import { chat } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { tabSwipe } from "#lib/ui/tab-swipe.js";
  import { fly } from "svelte/transition";
  import ChatColumn from "./ChatColumn.svelte";

  const reduced = prefersReducedMotion();
</script>

<div
  role="dialog"
  use:tabSwipe={(step) => {
    chat.tab = step > 0 ? "works" : "friends";
    if (step < 0) chat.activeId = null;
  }}
  aria-modal="true"
  aria-label={m.chat_title()}
  transition:fly={{ y: 24, duration: reduced ? 0 : 240 }}
  class="bg-surface v2:bg-bg fixed inset-0 z-50 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
  <ChatColumn mode="sheet" />
</div>

<script lang="ts">
  import { goto } from "$app/navigation";
  import { getConversations, getWorkThreads } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fly } from "svelte/transition";
  import ChatColumn from "./ChatColumn.svelte";
  import InviteFriendModal from "./InviteFriendModal.svelte";
  import {
    conversationStep,
    escapeReaches,
    neighbourConversation,
    neighbourWork,
    shortcutsReach,
  } from "./conversation-presentation";

  const reduced = prefersReducedMotion();

  let inviting = $state(false);

  const conversationsQuery = createApiQuery(() => ({
    key: keys.chat.conversations(),
    fetch: () => getConversations(),
  }));
  const conversations = $derived(conversationsQuery.data?.items ?? []);

  const threadsQuery = createApiQuery(() => ({
    key: keys.chat.workThreads(),
    fetch: getWorkThreads,
  }));
  const threads = $derived(threadsQuery.data ?? []);

  function expand() {
    const id = chat.activeId;
    chat.close();
    void goto(
      chat.tab === "friends" && id ? `/app/messages/${id}` : "/app/messages",
    );
  }

  let panel = $state<HTMLElement | null>(null);

  // Alt+↑/↓ moves between conversations wherever the focus sits, as long as
  // it isn't typing elsewhere. Escape folds the list, then closes the panel,
  // after the composer, the menus and the page's own dialogs had theirs.
  function onkeydown(event: KeyboardEvent) {
    const step = conversationStep(event);
    if (step && shortcutsReach(panel)) {
      if (chat.tab === "friends") {
        const next = neighbourConversation(conversations, chat.activeId, step);
        if (next) {
          event.preventDefault();
          chat.select(next);
        }
      } else {
        const next = neighbourWork(threads, chat.activeWork, step);
        if (next) {
          event.preventDefault();
          chat.showWork(next);
        }
      }
      return;
    }

    if (event.key !== "Escape" || event.defaultPrevented) return;
    // A menu listens on the window too, after the panel: it closes first.
    if (!escapeReaches(panel)) return;
    if (chat.drawer) chat.drawer = false;
    else chat.close();
  }
</script>

<svelte:window {onkeydown} />

<section
  bind:this={panel}
  aria-label={m.chat_title()}
  transition:fly={{ y: 10, duration: reduced ? 0 : 200, opacity: 0 }}
  class="border-border bg-surface fixed right-6 bottom-[90px] z-40 flex h-[min(640px,calc(100dvh-120px))] w-105 max-w-[calc(100vw-3rem)] flex-col
    overflow-hidden rounded-[20px] border shadow-2xl"
  style="transform-origin: bottom right;">
  <ChatColumn mode="panel" onexpand={expand} />
</section>

{#if inviting}
  <InviteFriendModal onclose={() => (inviting = false)} />
{/if}

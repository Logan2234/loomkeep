<script lang="ts">
  import { tabSwipe } from "#lib/ui/tab-swipe.js";
  // /app/messages[/<id>]: Messages as a page — the conversation list beside
  // the open conversation. "Réduire" puts it back in the floating panel.
  import { getWorkThreads } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { goto } from "$app/navigation";
  import { useChatInbox } from "./chat-inbox.svelte";
  import ChatTabs from "./ChatTabs.svelte";
  import ChatConversationRow from "./ChatConversationRow.svelte";
  import ChatNewMessage from "./ChatNewMessage.svelte";
  import ChatSearchField from "./ChatSearchField.svelte";
  import ChatThread from "./ChatThread.svelte";
  import ChatWorkList from "./ChatWorkList.svelte";
  import ChatWorkThread from "./ChatWorkThread.svelte";
  import InviteFriendModal from "./InviteFriendModal.svelte";
  import {
    conversationStep,
    escapeReaches,
    neighbourConversation,
    neighbourWork,
  } from "./conversation-presentation";

  let { conversationId }: { conversationId: string | null } = $props();

  let composing = $state(false);
  let inviting = $state(false);
  // A personal link only works while anyone may sign up.
  const canInvite = $derived(appConfig.registrationEnabled);
  let root = $state<HTMLElement | null>(null);

  const inbox = useChatInbox();
  const worksTab = $derived(chat.tab === "works");
  const threadsQuery = createApiQuery(() => ({
    key: keys.chat.workThreads(),
    fetch: getWorkThreads,
  }));
  const threads = $derived(threadsQuery.data ?? []);

  function open(id: string) {
    composing = false;
    void goto(`/app/messages/${id}`);
  }

  function onkeydown(event: KeyboardEvent) {
    // Escape leaves the page as "Réduire" does, once nothing else wants it.
    if (event.key === "Escape") {
      if (!event.defaultPrevented && !layout.compact && escapeReaches(root)) {
        shrink();
      }
      return;
    }

    const step = conversationStep(event);
    if (!step) return;
    if (worksTab) {
      const next = neighbourWork(threads, chat.activeWork, step);
      if (next) {
        event.preventDefault();
        chat.activeWork = next;
      }
      return;
    }
    const next = neighbourConversation(
      inbox.conversations,
      conversationId,
      step,
    );
    if (next) {
      event.preventDefault();
      open(next);
    }
  }

  // Back to where Messages was opened from, however many conversations
  // were browsed since — not one step back.
  function shrink() {
    if (worksTab && chat.activeWork) chat.showWork(chat.activeWork);
    else if (conversationId) chat.show(conversationId);
    void goto(chat.returnTo ?? "/app");
  }

  /** Under it, the list would leave the conversation less than a phone does. */
  const TWO_COLUMNS_MIN = 760;
  let width = $state(0);
  // One column: the list, or the conversation. On the compact shell, and on a
  // tablet, more so with its sidebar pinned.
  const single = $derived(
    layout.compact || (width > 0 && width < TWO_COLUMNS_MIN),
  );
  const showList = $derived(
    !single || (worksTab ? !chat.activeWork : !conversationId && !composing),
  );
  const showThread = $derived(!single || !showList);
</script>

<svelte:window {onkeydown} />

<!-- One screen tall: the list and the conversation scroll on their own. On
     the compact shell, the bottom bar keeps its share of the height. -->
<div
  use:tabSwipe={(step) => {
    if (layout.compact) chat.tab = step > 0 ? "works" : "friends";
  }}
  bind:this={root}
  bind:clientWidth={width}
  class="flex min-h-0 {layout.compact
    ? 'h-[calc(100dvh-env(safe-area-inset-top)-var(--bottom-bar-space))]'
    : 'h-dvh'}">
  {#if showList}
    <aside
      aria-label={m.chat_conversations()}
      class="flex min-h-0 shrink-0 flex-col gap-2 px-2.5 pt-5 pb-2.5
        {single ? 'bg-bg w-full' : 'bg-surface w-85 px-3.5'}">
      <div class="flex items-center px-2">
        <h1 class="font-display min-w-0 flex-1 text-3xl font-extrabold">
          {m.chat_title()}
        </h1>
        {#if chat.tab === "friends" && canInvite}
          <button
            type="button"
            class="btn-icon"
            aria-label={m.chat_invite()}
            title={m.chat_invite()}
            onclick={() => (inviting = true)}>
            <Icon name="user-plus" class="h-5 w-5" />
          </button>
        {/if}
        {#if chat.tab === "friends"}
          <button
            type="button"
            class="btn-icon"
            aria-label={m.chat_new_message()}
            onclick={() => (composing = true)}>
            <Icon name="plus" class="h-5 w-5" />
          </button>
        {/if}
      </div>
      <ChatTabs
        unread={inbox.unread}
        worksUnread={inbox.worksUnread}
        onfriends={() => {
          // In one column, the list and a conversation share the screen.
          if (single && conversationId) void goto("/app/messages");
        }} />
      {#if chat.tab === "friends"}
        <ChatSearchField bind:value={inbox.search} height="h-11.5 " />
        <div class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {#each inbox.shown as conversation (conversation.id)}
            <ChatConversationRow
              {conversation}
              active={conversation.id === conversationId && !composing}
              onselect={open} />
          {:else}
            {#if inbox.loading}
              <!-- Nothing until the list is known. -->
            {:else if !inbox.search && canInvite}
              <div
                class="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <Icon name="user-plus" class="text-accent h-8 w-8" />
                <p class="font-display text-lg font-bold">
                  {m.chat_invite_empty_title()}
                </p>
                <p class="text-dim max-w-[32ch] text-sm">
                  {m.chat_invite_empty_body()}
                </p>
                <button
                  type="button"
                  class="btn btn-primary mt-2"
                  onclick={() => (inviting = true)}>
                  {m.chat_invite_title()}
                </button>
              </div>
            {:else}
              <p class="text-dim px-3 py-6 text-center text-sm">
                {inbox.search
                  ? m.common_no_results()
                  : m.chat_no_conversation()}
              </p>
            {/if}
          {/each}
        </div>
      {:else}
        <ChatWorkList
          active={chat.activeWork}
          onselect={(work) => (chat.activeWork = work)} />
      {/if}
    </aside>
  {/if}

  {#if showThread}
    <main class="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {#if worksTab && chat.activeWork}
        {#key `${chat.activeWork.targetType}:${chat.activeWork.targetId}`}
          <ChatWorkThread
            work={chat.activeWork}
            mode={single ? "sheet" : "full"}
            onshrink={shrink}
            onback={() => (chat.activeWork = null)} />
        {/key}
      {:else if worksTab}
        <div
          class="text-dim flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <Icon name="tv" class="h-9 w-9" />
          <p class="max-w-[34ch] text-sm">{m.chat_works_pick()}</p>
        </div>
      {:else if composing}
        <ChatNewMessage
          mode={single ? "sheet" : "full"}
          onopen={open}
          onback={() => (composing = false)} />
      {:else if conversationId}
        {#key conversationId}
          <ChatThread
            {conversationId}
            mode={single ? "sheet" : "full"}
            onshrink={shrink}
            onback={() => void goto("/app/messages")} />
        {/key}
      {:else}
        <div
          class="text-dim flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <Icon name="message" class="h-9 w-9" />
          <p class="max-w-[34ch] text-sm">{m.chat_pick_conversation()}</p>
        </div>
      {/if}
    </main>
  {/if}
</div>

{#if inviting}
  <InviteFriendModal onclose={() => (inviting = false)} />
{/if}

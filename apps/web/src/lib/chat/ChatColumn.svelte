<script lang="ts">
  import EmptyArt from "#lib/ui/EmptyArt.svelte";
  // Messages in one column: the list, and what it opens over it. The phone's
  // sheet and, in the V2, the computer's floating panel.
  import { chat } from "#lib/chat/chat.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import ChatSearchField from "./ChatSearchField.svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";
  import { useChatInbox } from "./chat-inbox.svelte";
  import ChatTabs from "./ChatTabs.svelte";
  import ChatConversationRow from "./ChatConversationRow.svelte";
  import ChatNewMessage from "./ChatNewMessage.svelte";
  import ChatThread from "./ChatThread.svelte";
  import ChatWorkList from "./ChatWorkList.svelte";
  import ChatWorkThread from "./ChatWorkThread.svelte";
  import InviteFriendModal from "./InviteFriendModal.svelte";

  let { mode, onexpand }: { mode: "sheet" | "panel"; onexpand?: () => void } =
    $props();

  const reduced = prefersReducedMotion();
  const inPanel = $derived(mode === "panel");
  const headerButton = $derived(
    inPanel ? "btn-icon h-9 w-9" : "btn-icon h-11 w-11",
  );

  let inviting = $state(false);
  const canInvite = $derived(appConfig.registrationEnabled);
  const slide = {
    x: "100%",
    opacity: 1,
    duration: reduced ? 0 : 260,
    easing: cubicOut,
  };
  // Over the list, which stays put beneath: a conversation slides in from the
  // right and back out the same way. The veil's padding isn't inherited here.
  const pane = $derived(
    inPanel
      ? "bg-surface absolute inset-0 flex flex-col"
      : "bg-surface v2:bg-bg absolute inset-0 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
  );
  // On a phone, the swipe around the sheet moves the list by itself.
  const fromSide = (x: number) => ({
    x,
    duration: reduced || !inPanel ? 0 : 200,
  });

  const showsWork = $derived(chat.tab === "works" && !!chat.activeWork);
  const showsConversation = $derived(
    !chat.composing && chat.tab === "friends" && !!chat.activeId,
  );
  const paneOpen = $derived(showsWork || chat.composing || showsConversation);

  const inbox = useChatInbox();
</script>

<div class="flex min-h-0 flex-1 flex-col" inert={paneOpen}>
  <header
    class="flex items-center gap-1 pb-1 {inPanel
      ? 'pt-4 pr-3 pl-5'
      : 'px-2 pt-3'}">
    {#if !inPanel}
      <button
        type="button"
        class={headerButton}
        aria-label={m.chat_close()}
        onclick={() => chat.close()}>
        <Icon name="x" class="h-5 w-5" />
      </button>
    {/if}
    <h2
      class="font-display min-w-0 flex-1 text-2xl font-extrabold {inPanel
        ? ''
        : 'v2:text-3xl'}">
      {m.chat_title()}
    </h2>
    {#if chat.tab === "friends" && canInvite}
      <button
        type="button"
        class={headerButton}
        aria-label={m.chat_invite()}
        onclick={() => (inviting = true)}>
        <Icon name="user-plus" class="h-5 w-5" />
      </button>
    {/if}
    {#if chat.tab === "friends"}
      <button
        type="button"
        class={headerButton}
        aria-label={m.chat_new_message()}
        onclick={() => chat.newMessage()}>
        <Icon name="plus" class="h-5 w-5" />
      </button>
    {/if}
    {#if inPanel}
      <button
        type="button"
        class={headerButton}
        aria-label={m.chat_fullscreen()}
        title={m.chat_fullscreen()}
        onclick={onexpand}>
        <Icon name="maximize" class="h-4.5 w-4.5" />
      </button>
      <button
        type="button"
        class={headerButton}
        aria-label={m.common_close()}
        onclick={() => chat.close()}>
        <Icon name="x" class="h-5 w-5" />
      </button>
    {/if}
  </header>

  <div class="pt-1 pb-2.5 {inPanel ? 'px-3' : 'px-4'}">
    <ChatTabs
      unread={inbox.unread}
      worksUnread={inbox.worksUnread}
      size="h-10"
      onfriends={() => {
        // The tabs show from the list: a conversation still selected from before
        // (a work opened over it) mustn't open instead.
        chat.activeId = null;
      }} />
  </div>

  {#if chat.tab === "friends"}
    <div class="flex min-h-0 flex-1 flex-col" in:fly={fromSide(-18)}>
      <div class="px-4 pb-1.5">
        <ChatSearchField
          bind:value={inbox.search}
          height="v2:h-11.5 h-11 text-base" />
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-2">
        {#each inbox.shown as conversation (conversation.id)}
          <ChatConversationRow
            {conversation}
            size={inPanel ? 44 : 48}
            onselect={(id) => chat.select(id)} />
        {:else}
          {#if !inbox.loading}
            <div
              class="text-dim flex flex-col items-center gap-3 px-6 py-10 text-center text-sm">
              {#if !inbox.search}<EmptyArt name="chat" class="h-20 w-28" />{/if}
              <p>
                {inbox.search
                  ? m.common_no_results()
                  : m.chat_no_conversation()}
              </p>
              {#if !inbox.search}
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  onclick={() => chat.newMessage()}>
                  {m.chat_new_message()}
                </button>
                {#if canInvite}
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    onclick={() => (inviting = true)}>
                    <Icon name="user-plus" class="h-4 w-4" />
                    {m.chat_invite_title()}
                  </button>
                {/if}
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    </div>
  {:else}
    <div class="flex min-h-0 flex-1 flex-col" in:fly={fromSide(18)}>
      <ChatWorkList {mode} onselect={(work) => (chat.activeWork = work)} />
    </div>
  {/if}
</div>

{#if showsWork}
  <div class={pane} transition:fly={slide}>
    {#key `${chat.activeWork?.targetType}:${chat.activeWork?.targetId}`}
      <ChatWorkThread
        work={chat.activeWork!}
        {mode}
        onclose={() => chat.close()}
        onback={() => (chat.activeWork = null)}
        {onexpand} />
    {/key}
  </div>
{/if}
{#if chat.composing}
  <div class={pane} transition:fly={slide}>
    <ChatNewMessage
      {mode}
      onclose={() => chat.close()}
      onopen={(id) => chat.select(id)}
      onback={() => chat.back()} />
  </div>
{/if}
{#if showsConversation}
  <div class={pane} transition:fly={slide}>
    {#key chat.activeId}
      <ChatThread
        conversationId={chat.activeId!}
        {mode}
        onclose={() => chat.close()}
        onback={() => chat.back()}
        {onexpand} />
    {/key}
  </div>
{/if}

{#if inviting}
  <InviteFriendModal onclose={() => (inviting = false)} />
{/if}

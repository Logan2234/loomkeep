<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import type {
    ConversationDto,
    WorkThreadDto,
  } from "#lib/api/generated/contracts.js";
  import { chat, type ChatTab } from "#lib/chat/chat.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import ChatSearchField from "./ChatSearchField.svelte";
  import type { IconName } from "#lib/types/icon-name.js";
  import Poster from "#lib/work/Poster.svelte";
  import { fade, scale } from "svelte/transition";
  import {
    conversationName,
    conversationPreview,
    conversationTime,
    badgeTone,
    matchingConversations,
    matchingWorkThreads,
    shownUnread,
    workThreadContext,
    workThreadPreview,
    workThreadTime,
  } from "./conversation-presentation";

  let {
    conversations,
    threads,
  }: { conversations: ConversationDto[]; threads: WorkThreadDto[] } = $props();

  const v2 = isUiV2();
  /** Around the one being read, folded. */
  const RING = "ring-accent ring-offset-bg ring-2 ring-offset-2";

  // A dot on each tab with something unread, whichever is shown.
  const tabUnread = $derived<Record<ChatTab, boolean>>({
    friends: conversations.some((c) => shownUnread(c) > 0),
    works: threads.some((t) => t.unread > 0 && !t.muted),
  });

  const TABS: { id: ChatTab; icon: IconName; label: string }[] = [
    { id: "friends", icon: "users", label: m.common_friends() },
    { id: "works", icon: "tv", label: m.common_works() },
  ];

  const reduced = prefersReducedMotion();
  let search = $state("");
  let workSearch = $state("");
  let hovered = $state<{
    conversation: ConversationDto;
    top: number;
    left: number;
  } | null>(null);
  let hoveredWork = $state<{
    thread: WorkThreadDto;
    top: number;
    left: number;
  } | null>(null);

  // Unfolded, the rail itself widens: the same avatars, with their names and
  // last message beside them. Folded, a hover card stands in for those.
  const unfolded = $derived(chat.drawer);
  const friendsTab = $derived(chat.tab === "friends");
  const shown = $derived(
    unfolded ? matchingConversations(conversations, search) : conversations,
  );
  const shownWorks = $derived(
    unfolded ? matchingWorkThreads(threads, workSearch) : threads,
  );

  function hover(event: Event, conversation: ConversationDto) {
    if (unfolded) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    hovered = { conversation, top: box.top - 4, left: box.right + 12 };
  }

  function hoverWork(event: Event, thread: WorkThreadDto) {
    if (unfolded) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    hoveredWork = { thread, top: box.top - 4, left: box.right + 12 };
  }

  const activeWork = (thread: WorkThreadDto) =>
    chat.activeWork?.targetType === thread.targetType &&
    chat.activeWork.targetId === thread.targetId;

  function toggle() {
    hovered = null;
    hoveredWork = null;
    chat.drawer = !chat.drawer;
  }
</script>

<nav
  aria-label={m.chat_conversations()}
  class="bg-bg border-border v2:rounded-l-[20px] v2:border-transparent v2:py-3.5 flex shrink-0 flex-col gap-1.5 overflow-x-hidden overflow-y-auto rounded-l-2xl border-r py-2.5 transition-[width] duration-200 ease-out motion-reduce:transition-none
    {unfolded ? 'w-71' : 'w-19'}">
  <div
    class="flex shrink-0 gap-1.5 px-4
      {unfolded ? 'flex-row items-center' : 'flex-col items-center'}">
    <button
      type="button"
      class="btn-icon shrink-0"
      aria-label={unfolded ? m.chat_fold_list() : m.chat_unfold_list()}
      title={unfolded ? m.chat_fold_list() : m.chat_unfold_list()}
      aria-expanded={unfolded}
      onclick={toggle}>
      <Icon
        name="chevron-left"
        class="h-4.5 w-4.5 transition-transform duration-200 motion-reduce:transition-none
          {unfolded ? 'rotate-180' : ''}" />
    </button>

    <div
      role="tablist"
      aria-orientation={unfolded ? "horizontal" : "vertical"}
      class="bg-surface flex gap-1 rounded-xl p-1
        {unfolded ? 'min-w-0 flex-1 flex-row' : 'flex-col'}">
      {#each TABS as tab (tab.id)}
        {@const selected = chat.tab === tab.id}
        <button
          type="button"
          role="tab"
          aria-selected={selected}
          aria-label={tab.label}
          title={unfolded ? undefined : tab.label}
          class="relative flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors duration-150
            {unfolded ? 'min-w-0 flex-1 px-2' : 'w-9'}
            {selected ? 'bg-surface-2 text-fg' : 'text-dim hover:text-fg'}"
          onclick={() => (chat.tab = tab.id)}>
          <Icon name={tab.icon} class="h-4.5 w-4.5 shrink-0" />
          {#if tabUnread[tab.id]}
            <span
              transition:scale={{ duration: reduced ? 0 : 150 }}
              class="bg-accent ring-surface absolute top-1 right-1 h-2 w-2 rounded-full ring-2"
              aria-hidden="true"></span>
          {/if}
          {#if unfolded}
            <span
              in:fade={{ duration: reduced ? 0 : 150, delay: reduced ? 0 : 80 }}
              class="truncate">
              {tab.label}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  </div>

  {#if unfolded && (friendsTab || (v2 && threads.length > 0))}
    <div
      transition:fade={{ duration: reduced ? 0 : 150 }}
      class="shrink-0 px-3 pt-1">
      {#if friendsTab}
        <ChatSearchField bind:value={search} />
      {:else}
        <ChatSearchField bind:value={workSearch} label={m.reviews_search()} />
      {/if}
    </div>
  {/if}

  <span class="bg-border v2:opacity-0 mx-5.5 my-1 h-px shrink-0"></span>

  {#if !friendsTab}
    {#each shownWorks as thread (`${thread.targetType}:${thread.targetId}`)}
      {@const active = activeWork(thread)}
      {@const context = workThreadContext(thread)}
      <div class="group relative w-full shrink-0 px-1.5">
        {#if !v2}
          <span
            class="absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r transition-[height,opacity] duration-200
            {active
              ? 'bg-accent h-9 opacity-100'
              : 'bg-fg h-2 opacity-0 group-hover:h-4 group-hover:opacity-60'}"
            aria-hidden="true"></span>
        {/if}
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-xl py-1 pr-2 pl-2.5 text-left transition-colors duration-150
            {unfolded && active ? 'bg-surface-2' : ''}
            {unfolded ? 'hover:bg-surface-2' : ''}"
          aria-label={thread.unread
            ? m.chat_conversation_unread({
                name: thread.title,
                count: thread.unread,
              })
            : thread.title}
          aria-current={active ? "true" : undefined}
          onmouseenter={(e) => hoverWork(e, thread)}
          onfocus={(e) => hoverWork(e, thread)}
          onmouseleave={() => (hoveredWork = null)}
          onblur={() => (hoveredWork = null)}
          onclick={() =>
            chat.showWork({
              targetType: thread.targetType,
              targetId: thread.targetId,
            })}>
          <span
            class="relative ml-1 w-9 shrink-0 rounded-md transition-transform duration-150 motion-reduce:transition-none
              {unfolded ? '' : 'group-hover:scale-105'}
              {v2 && active && !unfolded ? RING : ''}">
            <span class="block overflow-hidden rounded-md">
              <Poster
                src={thread.imageUrl}
                title={thread.title}
                alt=""
                caption={false} />
            </span>
            {#if thread.unread > 0}
              <span
                class="ring-bg text-micro absolute -top-1.5 -right-2.5 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 font-mono font-bold ring-2 {badgeTone(
                  thread.muted,
                )}">
                {cappedCount(thread.unread, 99)}
              </span>
            {/if}
            {#if thread.muted}
              <span
                class="bg-surface-2 text-dim ring-bg absolute -bottom-1 -left-1.5 grid h-4.5 w-4.5 place-items-center rounded-full ring-2">
                <Icon name="bell-off" class="h-2.5 w-2.5" />
              </span>
            {/if}
          </span>
          {#if unfolded}
            <span
              in:fade={{ duration: reduced ? 0 : 150, delay: reduced ? 0 : 80 }}
              class="min-w-0 flex-1"
              aria-hidden="true">
              <span class="flex items-baseline justify-between gap-2">
                <span class="truncate font-semibold">{thread.title}</span>
                <span
                  class="text-micro v2:text-sm v2:font-sans shrink-0 font-mono {thread.unread
                    ? 'text-accent'
                    : 'text-dim'}">
                  {workThreadTime(thread)}
                </span>
              </span>
              {#if context}
                <span
                  class={v2
                    ? "text-dim block text-sm"
                    : "text-accent text-micro block font-mono font-bold tracking-wider uppercase"}>
                  {context}
                </span>
              {/if}
              <span
                class="block truncate text-[0.8rem] {thread.unread
                  ? 'text-fg'
                  : 'text-dim'}">
                {workThreadPreview(thread)}
              </span>
            </span>
          {/if}
        </button>
      </div>
    {/each}
  {:else}
    {#each shown as conversation (conversation.id)}
      {@const active = chat.activeId === conversation.id && !chat.composing}
      {@const unread = conversation.unread}
      {@const peer = conversation.peer}
      {@const online =
        conversation.peerOnline !== null && peer
          ? (chat.presence[peer.id] ?? conversation.peerOnline)
          : false}
      <div class="group relative w-full shrink-0 px-1.5">
        {#if !v2}
          <span
            class="absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r transition-[height,opacity] duration-200
            {active
              ? 'bg-accent h-9 opacity-100'
              : 'bg-fg h-2 opacity-0 group-hover:h-4 group-hover:opacity-60'}"
            aria-hidden="true"></span>
        {/if}
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-xl py-1 pr-2 pl-2.5 text-left transition-colors duration-150
            {unfolded && active ? 'bg-surface-2' : ''}
            {unfolded ? 'hover:bg-surface-2' : ''}"
          aria-label={unread
            ? m.chat_conversation_unread({
                name: conversationName(conversation),
                count: unread,
              })
            : conversationName(conversation)}
          aria-current={active ? "true" : undefined}
          onmouseenter={(e) => hover(e, conversation)}
          onfocus={(e) => hover(e, conversation)}
          onmouseleave={() => (hovered = null)}
          onblur={() => (hovered = null)}
          onclick={() => chat.select(conversation.id)}>
          <span
            class="relative shrink-0 rounded-xl transition-transform duration-150 motion-reduce:transition-none
              {unfolded ? '' : 'group-hover:scale-105'}
              {v2 && active && !unfolded ? RING : ''}
              {conversation.readOnly ? 'opacity-60' : ''}">
            <Avatar
              seed={peer?.username ?? "?"}
              url={peer?.avatarUrl}
              size={44} />
            {#if online}
              <span
                class="bg-success ring-bg absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2"
              ></span>
            {/if}
            {#if unread > 0}
              <span
                class="ring-bg text-micro absolute -top-1.5 -right-2 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 font-mono font-bold ring-2 {badgeTone(
                  conversation.muted,
                )}">
                {cappedCount(unread, 99)}
              </span>
            {/if}
            {#if conversation.muted}
              <span
                class="bg-surface-2 text-dim ring-bg absolute -bottom-1 -left-1.5 grid h-4.5 w-4.5 place-items-center rounded-full ring-2">
                <Icon name="bell-off" class="h-2.5 w-2.5" />
              </span>
            {/if}
          </span>
          {#if unfolded}
            <span
              in:fade={{ duration: reduced ? 0 : 150, delay: reduced ? 0 : 80 }}
              class="min-w-0 flex-1"
              aria-hidden="true">
              <span class="flex items-baseline justify-between gap-2">
                <span class="truncate font-semibold">
                  {conversationName(conversation)}
                </span>
                <span
                  class="text-micro v2:text-sm v2:font-sans shrink-0 font-mono {unread
                    ? 'text-accent'
                    : 'text-dim'}">
                  {conversationTime(conversation)}
                </span>
              </span>
              <span
                class="flex items-center gap-1 text-[0.8rem] {unread
                  ? 'text-fg'
                  : 'text-dim'}">
                {#if conversation.readOnly}
                  <Icon name="lock" class="h-3 w-3 shrink-0" />
                {/if}
                <span class="truncate">
                  {conversationPreview(conversation)}
                </span>
              </span>
            </span>
          {/if}
        </button>
      </div>
    {:else}
      {#if unfolded && search.trim()}
        <p class="text-dim px-3 py-4 text-center text-sm">
          {m.common_no_results()}
        </p>
      {/if}
    {/each}

    <div class="flex-1"></div>
    <div class="shrink-0 px-1.5">
      <button
        type="button"
        class="group text-accent hover:bg-surface-2 flex w-full items-center gap-3 rounded-xl py-1 pr-2 pl-3 text-sm font-semibold transition-colors duration-150"
        aria-label={m.chat_new_message()}
        title={unfolded ? undefined : m.chat_new_message()}
        onclick={() => chat.newMessage()}>
        <span
          class="border-border text-fg group-hover:border-accent grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dashed transition-colors duration-150">
          <Icon name="plus" class="h-4.5 w-4.5" />
        </span>
        {#if unfolded}
          <span
            in:fade={{ duration: reduced ? 0 : 150, delay: reduced ? 0 : 80 }}
            class="truncate"
            aria-hidden="true">
            {m.chat_new_message()}
          </span>
        {/if}
      </button>
    </div>
  {/if}
</nav>

{#if hoveredWork && !unfolded}
  {@const card = hoveredWork.thread}
  {@const context = workThreadContext(card)}
  <div
    transition:scale={{ duration: reduced ? 0 : 120, start: 0.96 }}
    class="border-border bg-surface pointer-events-none fixed z-60 flex w-64 flex-col gap-1 rounded-xl border px-3.5 py-3 shadow-xl"
    style="top: {hoveredWork.top}px; left: {hoveredWork.left}px; transform-origin: left top;"
    aria-hidden="true">
    <span class="flex items-baseline justify-between gap-2">
      <b class="truncate font-semibold">{card.title}</b>
      <span
        class="text-micro v2:text-sm v2:font-sans font-mono {card.unread
          ? 'text-accent'
          : 'text-dim'}">
        {workThreadTime(card)}
      </span>
    </span>
    {#if context}
      <span
        class={v2
          ? "text-dim block text-sm"
          : "text-accent text-micro font-mono font-bold tracking-wider uppercase"}>
        {context}
      </span>
    {/if}
    <span class="text-dim truncate text-[0.8rem]">
      {workThreadPreview(card)}
    </span>
    {#if card.unread > 0}
      <span
        class={v2
          ? "text-dim block text-sm"
          : "text-accent text-micro font-mono font-bold tracking-wider uppercase"}>
        {m.chat_unread_count({ count: card.unread })}
      </span>
    {/if}
  </div>
{/if}

{#if hovered && !unfolded}
  {@const card = hovered.conversation}
  {@const unread = card.unread}
  <div
    transition:scale={{ duration: reduced ? 0 : 120, start: 0.96 }}
    class="border-border bg-surface pointer-events-none fixed z-60 flex w-64 flex-col gap-1 rounded-xl border px-3.5 py-3 shadow-xl"
    style="top: {hovered.top}px; left: {hovered.left}px; transform-origin: left top;"
    aria-hidden="true">
    <span class="flex items-baseline justify-between gap-2">
      <b class="truncate font-semibold">{conversationName(card)}</b>
      <span
        class="text-micro v2:text-sm v2:font-sans font-mono {unread
          ? 'text-accent'
          : 'text-dim'}">
        {conversationTime(card)}
      </span>
    </span>
    <span class="text-dim truncate text-[0.8rem]">
      {conversationPreview(card)}
    </span>
    {#if unread > 0}
      <span
        class={v2
          ? "text-dim block text-sm"
          : "text-accent text-micro font-mono font-bold tracking-wider uppercase"}>
        {m.chat_unread_count({ count: unread })}
      </span>
    {:else if card.readOnly}
      <span
        class={v2
          ? "text-dim block text-sm"
          : "text-dim text-micro font-mono font-bold tracking-wider uppercase"}>
        {m.chat_read_only()}
      </span>
    {:else if card.muted}
      <span
        class={v2
          ? "text-dim block text-sm"
          : "text-dim text-micro font-mono font-bold tracking-wider uppercase"}>
        {m.chat_muted()}
      </span>
    {/if}
  </div>
{/if}

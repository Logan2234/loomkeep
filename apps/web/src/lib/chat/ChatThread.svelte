<script lang="ts">
  import { bubble } from "#lib/ui/entrances.js";
  import { profilePath } from "@loomkeep/shared/rules";
  import type {
    ConversationDto,
    MessageDto,
  } from "#lib/api/generated/contracts.js";
  import {
    getPinnedMessages,
    pinMessage,
    getConversation,
    getMessages,
    markConversationRead,
    searchMessages,
    muteConversation,
    reportMessage,
  } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chronological, seenMessageId } from "#lib/chat/chat-cache.js";
  import { chatPreview } from "#lib/chat/chat-markdown.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ReportModal from "#lib/reports/ReportModal.svelte";
  import { formatDate, formatTime } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { localDayKey } from "#lib/gamification/xp-history.js";
  import type { PagedResult } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { tick } from "svelte";
  import { fade, fly, slide } from "svelte/transition";
  import ChatComposer from "./ChatComposer.svelte";
  import ChatMessageItem from "./ChatMessageItem.svelte";
  import ChatSearchBar from "./ChatSearchBar.svelte";
  import ChatSharedWorks from "./ChatSharedWorks.svelte";
  import { messageHit, shortcutsReach } from "./conversation-presentation";

  let {
    conversationId,
    mode,
    onclose,
    onexpand,
    onshrink,
    onback,
  }: {
    conversationId: string;
    /** The floating panel, the full-screen page or the compact sheet. */
    mode: "panel" | "full" | "sheet";
    onclose?: () => void;
    onexpand?: () => void;
    onshrink?: () => void;
    onback?: () => void;
  } = $props();

  const v2 = isUiV2();
  // The full-screen page keeps its list beside.
  const returns = $derived(mode !== "full" && !!onback);

  const reduced = prefersReducedMotion();
  const queryClient = useQueryClient();

  const conversationQuery = createApiQuery(() => ({
    key: keys.chat.conversation(conversationId),
    fetch: () => getConversation(conversationId),
  }));
  const conversation = $derived(conversationQuery.data);

  const messagesQuery = createPagedQuery(() => ({
    key: keys.chat.messages(conversationId),
    fetch: (page) => getMessages(conversationId, page),
  }));
  const messages = $derived(chronological(messagesQuery.pages));
  // What comes after is new: it rises from the field.
  const openedAt = new Date().toISOString();

  const pinsQuery = createApiQuery(() => ({
    key: keys.chat.pins(conversationId),
    fetch: () => getPinnedMessages(conversationId),
  }));
  const pins = $derived(pinsQuery.data ?? []);

  const unpinMut = createApiMutation(() => ({
    mutate: (messageId: string) => pinMessage(messageId, false),
    invalidates: invalidate.chatPins(conversationId),
    errorToast: true,
  }));

  let searching = $state(false);
  let showingWorks = $state(false);

  // Brings a message into view, lit for a moment — reading older pages
  // until it's there, for a pin or a search result from long ago.
  let highlightedId = $state<string | null>(null);
  async function reveal(messageId: string) {
    const find = () =>
      scroller?.querySelector(`[data-message-id="${messageId}"]`);

    for (let wait = 0; !find() && wait < 40; wait++) {
      if (!messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) {
        break;
      }
      if (!messagesQuery.isFetchingNextPage) messagesQuery.fetchNextPage();
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    find()?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "center",
    });
    highlightedId = messageId;
    setTimeout(() => (highlightedId = null), 1600);
  }

  // Where the "new" line goes: the first message from the other member the
  // viewer hadn't read on opening — or the one marked unread since. Read
  // once, so reading the conversation doesn't take it away at once.
  let unreadFrom = $state<string | null>(null);
  let unreadPlaced = false;
  $effect(() => {
    if (unreadPlaced || !conversation || messages.length === 0) return;
    unreadPlaced = true;
    const readAt = conversation.lastReadAt;
    unreadFrom =
      messages.find((message) => !message.mine && message.createdAt > readAt)
        ?.id ?? null;
    if (!unreadFrom) return;

    // Opens on the line rather than at the bottom — from the bottom, once
    // laid out: left at the top, the older pages would start loading.
    void tick().then(() =>
      requestAnimationFrame(() => {
        const line = scroller?.querySelector("[data-unread-line]");
        if (!line) return;
        stuckToBottom = false;
        line.scrollIntoView({ block: "center" });
        // No scroll event when the line was in view already, at the bottom.
        onscroll();
      }),
    );
  });

  // Marked unread from a message: the cached conversation says so too, or
  // reopening it would neither draw the line nor read it again.
  function markedUnread(from: MessageDto) {
    unreadFrom = from.id;
    // Still on screen, it stays unread until a new message or a reopening.
    readUpTo = messages.at(-1)?.id ?? null;
    const lastReadAt = new Date(Date.parse(from.createdAt) - 1).toISOString();
    const unread = messages.filter(
      (message) => !message.mine && message.createdAt >= from.createdAt,
    ).length;
    queryClient.setQueryData<ConversationDto>(
      keys.chat.conversation(conversationId),
      (c) => c && { ...c, unread, lastReadAt },
    );
  }

  // Ctrl+F searches the conversation rather than the page — from the
  // full-screen page, or from inside the panel.
  function onwindowkeydown(event: KeyboardEvent) {
    const mod = event.ctrlKey || event.metaKey;
    if (!mod || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== "f") return;
    // The scroller sits in its own wrapper, inside the thread's container.
    const root = scroller?.parentElement?.parentElement;
    if (mode !== "full" && !shortcutsReach(root)) return;
    event.preventDefault();
    if (searching) {
      root?.querySelector<HTMLInputElement>("[data-chat-search]")?.focus();
    } else {
      searching = true;
    }
  }

  // ↑ in an empty field edits the viewer's last message, as on Discord.
  function editLast() {
    if (!writable) return;
    const last = messages.findLast(
      (message) => message.mine && !message.deleted && message.text,
    );
    if (last) startEdit(last);
  }

  // A message is edited or answered, never both at once.
  function startEdit(message: MessageDto) {
    replying = null;
    editing = message;
  }

  async function startReply(message: MessageDto) {
    editing = null;
    replying = message;
    // Within the gesture, so a phone brings its keyboard up.
    await tick();
    composer?.focus();
  }

  $effect(() => {
    void conversationId;
    replying = null;
  });

  const peer = $derived(conversation?.peer ?? null);
  const peerName = $derived(peer?.displayName ?? m.chat_deleted_account());
  const peerLoading = $derived(!conversation && conversationQuery.loading);
  const online = $derived(
    conversation?.peerOnline === null || !peer
      ? null
      : (chat.presence[peer.id] ?? conversation?.peerOnline ?? null),
  );
  const writable = $derived(!!conversation && conversation.readOnly === null);
  const seenId = $derived(
    seenMessageId(messages, conversation?.peerLastReadAt ?? null),
  );
  const typing = $derived(
    online !== null && writable && !!chat.typing[conversationId],
  );

  let editing = $state<MessageDto | null>(null);
  let replying = $state<MessageDto | null>(null);
  let composer = $state<ChatComposer | null>(null);
  let reporting = $state<MessageDto | null>(null);
  let scroller = $state<HTMLDivElement | null>(null);
  let content = $state<HTMLDivElement | null>(null);
  let topSentinel = $state<HTMLDivElement | null>(null);
  let stuckToBottom = true;
  let farFromBottom = $state(false);

  type Entry =
    | { kind: "day"; key: string; label: string }
    | {
        kind: "message";
        message: MessageDto;
        endOfGroup: boolean;
        gap: boolean;
      };

  function dayLabel(iso: string): string {
    const day = localDayKey(new Date(iso));
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (day === localDayKey(today)) return m.common_today();
    if (day === localDayKey(yesterday)) return m.common_yesterday();
    return formatDate(iso, { day: "numeric", month: "long" });
  }

  const entries = $derived.by(() => {
    const out: Entry[] = [];
    let lastDay: string | null = null;

    messages.forEach((message, i) => {
      const day = localDayKey(new Date(message.createdAt));
      if (day !== lastDay) {
        out.push({ kind: "day", key: day, label: dayLabel(message.createdAt) });
        lastDay = day;
      }
      const prev = messages[i - 1];
      const next = messages[i + 1];
      out.push({
        kind: "message",
        message,
        gap: !!prev && prev.mine !== message.mine,
        endOfGroup:
          !next ||
          next.mine !== message.mine ||
          localDayKey(new Date(next.createdAt)) !== day,
      });
    });

    return out;
  });

  // Keeps the newest message in view as messages arrive, unless the reader
  // scrolled up to read older ones.
  $effect(() => {
    void messages.length;
    void typing;
    if (!scroller || !stuckToBottom) return;
    const el = scroller;
    void tick().then(() => (el.scrollTop = el.scrollHeight));
  });

  // A card, a link preview or an image can grow the thread after its
  // message arrived: the bottom stays in view if it was.
  $effect(() => {
    if (!content || !scroller) return;
    const el = scroller;
    const observer = new ResizeObserver(() => {
      if (stuckToBottom) el.scrollTop = el.scrollHeight;
    });
    observer.observe(content);
    // What opens above it (the pinned message, a search) takes its height.
    observer.observe(scroller);
    return () => observer.disconnect();
  });

  function onscroll() {
    if (!scroller) return;
    const distance =
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    stuckToBottom = distance < 48;
    farFromBottom = distance > 160;
  }

  function scrollToBottom() {
    scroller?.scrollTo({
      top: scroller.scrollHeight,
      behavior: reduced ? "auto" : "smooth",
    });
  }

  // Older pages load when the top comes into view; the scroll position is
  // kept on the message that was on screen.
  let restoreFrom: number | null = null;

  $effect(() => {
    if (!topSentinel || !scroller) return;
    const el = scroller;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || !messagesQuery.hasNextPage) return;
        if (messagesQuery.isFetchingNextPage) return;
        restoreFrom = el.scrollHeight;
        messagesQuery.fetchNextPage();
      },
      { root: el },
    );
    observer.observe(topSentinel);
    return () => observer.disconnect();
  });

  $effect(() => {
    void messagesQuery.pages.length;
    if (restoreFrom === null || !scroller) return;
    const el = scroller;
    const before = restoreFrom;
    restoreFrom = null;
    void tick().then(() => (el.scrollTop += el.scrollHeight - before));
  });

  // Read as soon as it's on screen: on opening, and as messages arrive.
  let readUpTo: string | null = null;
  $effect(() => {
    const last = messages.at(-1);
    if (!conversation || !last || last.id === readUpTo) return;
    if (last.mine && conversation.unread === 0) return;
    readUpTo = last.id;

    void markConversationRead(conversationId).then(() => {
      // Reopened from the cache, it must not place the "new" line again.
      const lastReadAt = new Date().toISOString();
      const clear = (c: ConversationDto) => ({ ...c, unread: 0, lastReadAt });
      queryClient.setQueryData<ConversationDto>(
        keys.chat.conversation(conversationId),
        (c) => c && clear(c),
      );
      queryClient.setQueryData<PagedResult<ConversationDto>>(
        keys.chat.conversations(),
        (list) =>
          list && {
            ...list,
            items: list.items.map((c) =>
              c.id === conversationId ? clear(c) : c,
            ),
          },
      );
      void queryClient.invalidateQueries({ queryKey: keys.chat.unread() });
    });
  });

  $effect(() => {
    if (mode !== "full") return;
    chat.fullscreenId = conversationId;
    return () => {
      if (chat.fullscreenId === conversationId) chat.fullscreenId = null;
    };
  });

  const muteMut = createApiMutation(() => ({
    mutate: (muted: boolean) => muteConversation(conversationId, muted),
    invalidates: invalidate.chatConversation(conversationId),
    errorToast: true,
  }));

  const reportMut = createApiMutation(() => ({
    mutate: (vars: Parameters<typeof reportMessage>) => reportMessage(...vars),
    onSuccess: () => {
      reporting = null;
      toast.success(m.chat_reported());
    },
    errorToast: true,
  }));

  const readOnlyNotice = $derived(
    conversation?.readOnly === "unfollowed"
      ? m.chat_read_only_unfollowed()
      : conversation?.readOnly === "blocked"
        ? m.chat_read_only_blocked()
        : conversation?.readOnly === "deleted"
          ? m.chat_read_only_deleted()
          : null,
  );

  function pinText(pin: MessageDto): string {
    if (pin.spoiler) return m.chat_spoiler_reveal();
    return pin.text
      ? chatPreview(pin.text)
      : pin.works.map((work) => work.title).join(", ");
  }
</script>

{#snippet pinnedLine(pin: MessageDto)}
  <Icon name="pin" class="text-accent h-4.5 w-4.5 shrink-0" />
  <span class="min-w-0 flex-1 truncate text-left">{pinText(pin)}</span>
{/snippet}

{#snippet pinList(close: () => void)}
  <div class="flex max-h-80 flex-col overflow-y-auto">
    {#each pins as pin (pin.id)}
      <div class="group/pin relative">
        <button
          role="menuitem"
          type="button"
          class="btn-icon absolute top-1.5 right-1.5 h-7 w-7 opacity-0 transition-opacity duration-150 group-focus-within/pin:opacity-100 group-hover/pin:opacity-100 focus-visible:opacity-100"
          aria-label={m.chat_unpin()}
          title={m.chat_unpin()}
          disabled={unpinMut.loading || !writable}
          onclick={() => unpinMut.mutate(pin.id)}>
          <Icon name="x" class="h-3.5 w-3.5" />
        </button>
        <button
          role="menuitem"
          class="menu-item w-full flex-col items-start! gap-0.5 pr-10! whitespace-normal!"
          onclick={() => {
            close();
            void reveal(pin.id);
          }}>
          <span class="text-dim text-micro font-mono">
            {pin.mine ? m.common_you() : peerName} · {formatDate(
              pin.createdAt,
              { day: "2-digit", month: "2-digit" },
            )}
          </span>
          <!-- A long pin shows its first lines, never a sideways scroll. -->
          <span
            class="line-clamp-5 w-full text-left text-sm [overflow-wrap:anywhere]">
            {pinText(pin)}
          </span>
        </button>
      </div>
    {/each}
  </div>
{/snippet}

<svelte:window onkeydown={onwindowkeydown} />

{#snippet sharedWorks(close: () => void)}
  <button
    role="menuitem"
    class="menu-item"
    onclick={() => {
      close();
      showingWorks = true;
    }}>
    <Icon name="library" class="h-4 w-4" />
    {m.chat_shared_works()}
  </button>
{/snippet}

<!-- On the full-screen page, the V1 fixes the notification bell in the same
     top-right corner: the header leaves it room. -->
<header
  class="border-border v2:gap-1 v2:border-b-0 v2:pt-3 v2:pb-2.5 shrink-0 items-center gap-2.5 border-b py-2.5
    {v2 && searching ? 'hidden' : 'flex'}
    {returns ? 'pl-1' : mode === 'full' ? 'v2:pl-6 pl-4' : 'pl-4'}
    {mode === 'full' ? 'v2:pr-5 pr-20' : 'pr-2.5'}">
  {#if returns}
    <button
      type="button"
      class="btn-icon {mode === 'sheet' ? 'h-11 w-11' : 'h-9 w-9'}"
      aria-label={m.common_back()}
      onclick={onback}>
      <Icon name="chevron-left" class="h-5 w-5" />
    </button>
  {/if}
  {#snippet portrait()}
    <span class="relative flex shrink-0">
      {#if peerLoading}
        <span
          class="bg-surface-2 v2:h-10 v2:w-10 v2:rounded-[10px] h-[38px] w-[38px] animate-pulse rounded-full"
        ></span>
      {:else}
        <Avatar
          seed={peer?.username ?? "?"}
          url={peer?.avatarUrl}
          size={v2 ? 40 : 38} />
      {/if}
      {#if online}
        <span
          class="bg-success ring-surface absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2"
        ></span>
      {/if}
    </span>
  {/snippet}
  {#snippet who()}
    {@render portrait()}
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5 text-lg leading-tight font-bold">
        {#if peerLoading}
          <span
            class="bg-surface-2 my-1 h-4 w-28 animate-pulse rounded"
            role="status"
            aria-label={m.common_loading()}></span>
        {:else}
          <span class="truncate">{peerName}</span>
        {/if}
        {#if conversation?.muted}
          <Icon name="bell-off" class="text-dim h-3.5 w-3.5 shrink-0" />
        {/if}
      </span>
      {#if conversation?.readOnly === "unfollowed"}
        <span class="text-dim block text-sm">{m.chat_read_only()}</span>
      {:else if online}
        <span
          class="text-success block text-sm"
          transition:fade={{ duration: reduced ? 0 : 150 }}>
          {m.common_online()}
        </span>
      {/if}
    </span>
  {/snippet}

  {#if v2}
    <div class="flex min-w-0 flex-1">
      {#if peer}
        <a
          href={profilePath(peer.username)}
          class="hover:bg-surface-2 flex min-w-0 items-center gap-3 rounded-xl py-1 pr-3 pl-1.5 transition-colors duration-150"
          onclick={() => chat.close()}>
          {@render who()}
        </a>
      {:else}
        <span class="flex min-w-0 items-center gap-3 py-1 pl-1.5">
          {@render who()}
        </span>
      {/if}
    </div>
  {:else}
    {#if mode !== "panel"}{@render portrait()}{/if}
    <div class="min-w-0 flex-1">
      <p
        class="flex items-center gap-1.5 truncate font-semibold
        {mode === 'full' ? 'font-display text-xl font-extrabold' : ''}">
        {#if peerLoading}
          <span
            class="bg-surface-2 my-1 h-4 w-28 animate-pulse rounded"
            role="status"
            aria-label={m.common_loading()}></span>
        {:else if peer}
          <a
            href={profilePath(peer.username)}
            class="truncate underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current"
            onclick={() => chat.close()}>
            {peerName}
          </a>
        {:else}
          <span class="truncate">{peerName}</span>
        {/if}
        {#if conversation?.muted}
          <Icon name="bell-off" class="text-dim h-3.5 w-3.5 shrink-0" />
        {/if}
      </p>
      {#if conversation?.readOnly === "unfollowed"}
        <p class="text-dim text-xs">{m.chat_read_only()}</p>
      {:else if online}
        <p
          class="text-success text-xs"
          transition:fade={{ duration: reduced ? 0 : 150 }}>
          {m.common_online()}
        </p>
      {/if}
    </div>
  {/if}

  {#if !v2 && pins.length > 0}
    <Dropdown placement="bottom-end" class="w-80 max-w-[calc(100vw-2rem)]">
      {#snippet trigger({ open, toggle, onkeydown })}
        <button
          type="button"
          class="btn-icon relative"
          aria-label={m.chat_pins({ count: pins.length })}
          title={m.chat_pins({ count: pins.length })}
          aria-haspopup="menu"
          aria-expanded={open}
          {onkeydown}
          onclick={toggle}>
          <Icon name="pin" class="h-4.5 w-4.5" />
          <span
            class="text-accent text-micro absolute -top-0.5 -right-0.5 font-mono font-bold">
            {pins.length}
          </span>
        </button>
      {/snippet}
      {#snippet children({ close })}
        {@render pinList(close)}
      {/snippet}
    </Dropdown>
  {/if}

  {#if v2 && conversation && conversation.readOnly !== "deleted"}
    <button
      type="button"
      class="btn-icon h-9 w-9"
      aria-label={m.chat_search_messages()}
      title={m.chat_search_messages()}
      aria-expanded={searching}
      onclick={() => (searching = !searching)}>
      <Icon name="search" class="h-5 w-5" />
    </button>
  {/if}

  {#if conversation && conversation.readOnly !== "deleted"}
    <Dropdown placement="bottom-end" class="min-w-52">
      {#snippet trigger({ open, toggle, onkeydown })}
        <button
          type="button"
          class="btn-icon v2:h-9 v2:w-9"
          aria-label={m.common_more_actions()}
          aria-haspopup="menu"
          aria-expanded={open}
          {onkeydown}
          onclick={toggle}>
          <Icon name="dots-horizontal" class="v2:h-5 v2:w-5 h-4.5 w-4.5" />
        </button>
      {/snippet}
      {#snippet children({ close })}
        {#if peer}
          <a
            role="menuitem"
            class="menu-item"
            href={profilePath(peer.username)}
            onclick={() => chat.close()}>
            <Icon name="user" class="h-4 w-4" />
            {m.chat_view_profile()}
          </a>
        {/if}
        {#if v2}{@render sharedWorks(close)}{/if}
        <button
          role="menuitem"
          class="menu-item"
          onclick={() => {
            close();
            muteMut.mutate(!conversation.muted);
          }}>
          <Icon
            name={conversation.muted ? "bell" : "bell-off"}
            class="h-4 w-4" />
          {conversation.muted ? m.chat_unmute() : m.chat_mute()}
        </button>
        {#if !v2}
          <button
            role="menuitem"
            class="menu-item"
            onclick={() => {
              close();
              searching = true;
            }}>
            <Icon name="search" class="h-4 w-4" />
            {m.chat_search_messages()}
          </button>
          {@render sharedWorks(close)}
        {/if}
      {/snippet}
    </Dropdown>
  {/if}

  {#if mode === "panel"}
    <button
      type="button"
      class="btn-icon v2:h-9 v2:w-9"
      aria-label={m.chat_fullscreen()}
      title={m.chat_fullscreen()}
      onclick={onexpand}>
      <Icon name="maximize" class="h-4.5 w-4.5" />
    </button>
    <button
      type="button"
      class="btn-icon v2:h-9 v2:w-9"
      aria-label={m.common_close()}
      onclick={onclose}>
      <Icon name="x" class="v2:h-5 v2:w-5 h-4.5 w-4.5" />
    </button>
  {:else if mode === "full"}
    <button type="button" class="btn btn-ghost btn-sm" onclick={onshrink}>
      <Icon name="minimize" class="h-4 w-4" />
      {m.common_collapse()}
    </button>
  {/if}
</header>

{#if v2 && pins.length > 0}
  <div
    transition:slide={{ duration: reduced ? 0 : 180 }}
    class="bg-hover flex h-11 shrink-0 items-center gap-2.5 text-[0.95rem] {mode ===
    'full'
      ? 'pr-5 pl-8'
      : 'pr-2.5 pl-4'}">
    {#if pins.length === 1}
      <button
        type="button"
        class="flex h-full min-w-0 flex-1 items-center gap-2.5"
        onclick={() => void reveal(pins[0].id)}>
        {@render pinnedLine(pins[0])}
      </button>
      {#if writable}
        <button
          type="button"
          class="btn-icon h-8 w-8"
          aria-label={m.chat_unpin()}
          title={m.chat_unpin()}
          disabled={unpinMut.loading}
          onclick={() => unpinMut.mutate(pins[0].id)}>
          <Icon name="x" class="h-4 w-4" />
        </button>
      {/if}
    {:else}
      <Dropdown placement="bottom-end" class="w-96 max-w-[calc(100vw-2rem)]">
        {#snippet trigger({ open, toggle, onkeydown })}
          <button
            type="button"
            class="flex h-full min-w-0 flex-1 items-center gap-2.5"
            aria-label={m.chat_pins({ count: pins.length })}
            aria-haspopup="menu"
            aria-expanded={open}
            {onkeydown}
            onclick={toggle}>
            {@render pinnedLine(pins[0])}
            <span class="text-dim shrink-0 text-sm">
              {m.chat_pins_of({ count: pins.length })}
            </span>
            <Icon
              name="chevron-down"
              class="text-dim h-4 w-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none {open
                ? 'rotate-180'
                : ''}" />
          </button>
        {/snippet}
        {#snippet children({ close })}
          {@render pinList(close)}
        {/snippet}
      </Dropdown>
    {/if}
  </div>
{/if}

{#if searching}
  <ChatSearchBar
    {mode}
    key={(query) => keys.chat.search(conversationId, query)}
    search={(query) =>
      searchMessages(conversationId, query).then((found) =>
        found.map((message) => messageHit(message, peer, peerName)),
      )}
    onpick={(messageId) => {
      searching = false;
      void reveal(messageId);
    }}
    onclose={() => (searching = false)} />
{/if}

<div class="relative flex min-h-0 flex-1 flex-col">
  <div
    bind:this={scroller}
    {onscroll}
    class="flex min-h-0 flex-1 flex-col overflow-y-auto pt-3
    {mode === 'full' ? 'px-8' : 'px-4'}">
    <!-- The bottom padding lives here: a scroller's own is lost under its
         flex content. -->
    <div
      bind:this={content}
      class="v2:gap-1.5 flex min-h-full flex-col gap-1 pb-4">
      <div bind:this={topSentinel} class="h-px shrink-0"></div>
      {#if messagesQuery.isFetchingNextPage}
        <p class="text-dim self-center text-xs">{m.common_loading()}</p>
      {/if}
      <div class="flex-1"></div>

      {#if !messagesQuery.loading && !peerLoading && messages.length === 0}
        <p class="text-dim self-center py-6 text-center text-sm">
          {m.chat_empty_conversation({ name: peerName })}
        </p>
      {/if}

      {#each entries as entry (entry.kind === "day" ? entry.key : entry.message.id)}
        {#if entry.kind === "day"}
          <p
            class="text-dim my-2 self-center {v2
              ? 'text-sm'
              : 'border-border rounded-full border px-2.5 py-0.5 font-mono text-[0.68rem] tracking-wider uppercase'}">
            {entry.label}
          </p>
        {:else}
          {#if entry.message.id === unreadFrom}
            <div
              transition:fade={{ duration: reduced ? 0 : 200 }}
              role="separator"
              data-unread-line
              aria-label={m.chat_unread_from_here()}
              class="text-accent my-2 flex items-center gap-2">
              <span class="bg-accent v2:opacity-40 h-px flex-1"></span>
              <span
                class={v2
                  ? "text-sm font-semibold"
                  : "text-micro font-mono font-bold tracking-widest uppercase"}>
                {v2 ? m.chat_unread_from_here() : m.common_new()}
              </span>
              <span class="bg-accent v2:opacity-40 h-px flex-1"></span>
            </div>
          {/if}
          <div
            in:bubble|global={{
              fresh: entry.message.createdAt > openedAt,
              mine: entry.message.mine,
            }}
            class="-mx-2 flex flex-col rounded-xl px-2 transition-colors duration-500
          {entry.gap ? 'mt-2' : ''}
          {highlightedId === entry.message.id ? 'bg-accent/10' : ''}">
            <ChatMessageItem
              message={entry.message}
              {writable}
              endOfGroup={entry.endOfGroup}
              time={formatTime(entry.message.createdAt)}
              seenAt={entry.message.id === seenId &&
              conversation?.peerLastReadAt
                ? formatTime(conversation.peerLastReadAt)
                : null}
              {peerName}
              onedit={startEdit}
              onreply={startReply}
              onquote={reveal}
              onmarkedunread={markedUnread}
              onreport={(message) => (reporting = message)} />
          </div>
        {/if}
      {/each}

      {#if typing}
        <p
          transition:fade={{ duration: reduced ? 0 : 150 }}
          class="text-dim mt-1.5 flex items-center gap-2 self-start text-xs">
          <span
            class="bg-surface-2 flex gap-1 rounded-full px-2.5 py-2"
            aria-hidden="true">
            {#each [0, 1, 2] as dot (dot)}
              <span
                class="bg-dim h-1.5 w-1.5 animate-pulse rounded-full motion-reduce:animate-none"
                style="animation-delay: {dot * 160}ms"></span>
            {/each}
          </span>
          {m.chat_typing({ name: peer?.displayName ?? "" })}
        </p>
      {/if}
    </div>
  </div>

  {#if farFromBottom}
    <button
      type="button"
      transition:fly={{ y: 8, duration: reduced ? 0 : 160 }}
      class="border-border bg-surface text-dim hover:text-fg hover:border-accent/60 absolute right-4 bottom-3 z-10 grid h-8 w-8 place-items-center rounded-full border shadow-lg transition-[color,border-color,transform] duration-150 hover:-translate-y-0.5 active:scale-95 motion-reduce:transition-none"
      title={m.comments_jump_to_latest()}
      aria-label={m.comments_jump_to_latest()}
      onclick={scrollToBottom}>
      <Icon name="chevron-down" class="h-3.5 w-3.5" />
    </button>
  {/if}
</div>

{#if readOnlyNotice}
  <p
    class="border-border text-dim v2:border-t-0 v2:text-sm flex shrink-0 items-start gap-2.5 border-t px-4 py-3 text-xs">
    <Icon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />
    {readOnlyNotice}
  </p>
{:else if conversation}
  <ChatComposer
    roomy={mode === "full"}
    bind:this={composer}
    {replying}
    oncancelreply={() => (replying = null)}
    onreplied={() => {
      stuckToBottom = true;
      void tick().then(scrollToBottom);
    }}
    {conversationId}
    {peerName}
    {editing}
    oneditlast={editLast}
    oncanceledit={() => (editing = null)} />
{/if}

{#if reporting}
  {@const target = reporting}
  <ReportModal
    title={m.chat_report_title()}
    targetType="MESSAGE"
    subject={{
      title: peerName,
      detail: target.text ? chatPreview(target.text) : null,
    }}
    onClose={() => (reporting = null)}
    onSubmit={({ category, motif, reason }) =>
      reportMut.mutate([target.id, category, motif, reason])} />
{/if}

{#if showingWorks}
  <ChatSharedWorks
    {conversationId}
    {peerName}
    onclose={() => (showingWorks = false)} />
{/if}

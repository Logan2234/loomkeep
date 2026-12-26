<script lang="ts">
  // A work's discussion in the "Œuvres" tab: its comments, as on its page,
  // under a header naming the work. Read as long as it's on screen.
  import type {
    CommentDto,
    WorkThreadDto,
  } from "#lib/api/generated/contracts.js";
  import {
    getWorkThread,
    markWorkThreadRead,
    markWorkThreadUnread,
    muteWorkThread,
  } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { searchComments } from "#lib/api/comments.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat, type WorkThreadRef } from "#lib/chat/chat.svelte.js";
  import CommentThread from "#lib/comments/CommentThread.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { joinRealtimeRoom, onRealtimeEvent } from "#lib/realtime/socket.js";
  import { revealSpoilersOnOpen } from "#lib/work/spoiler-default.js";
  import { RealtimeEvent, RealtimeCommand } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import ChatSearchBar from "./ChatSearchBar.svelte";
  import {
    commentHit,
    shortcutsReach,
    workThreadContext,
  } from "./conversation-presentation";

  let {
    work,
    mode,
    onclose,
    onexpand,
    onshrink,
    onback,
  }: {
    work: WorkThreadRef;
    mode: "panel" | "full" | "sheet";
    onclose?: () => void;
    onexpand?: () => void;
    onshrink?: () => void;
    onback?: () => void;
  } = $props();

  const v2 = isUiV2();
  const returns = $derived(mode !== "full" && !!onback);
  const queryClient = useQueryClient();

  const threadQuery = createApiQuery(() => ({
    key: keys.chat.workThread(work.targetType, work.targetId),
    fetch: () => getWorkThread(work.targetType, work.targetId),
  }));
  const thread = $derived(threadQuery.data);

  const muteMut = createApiMutation(() => ({
    mutate: (muted: boolean) =>
      muteWorkThread(work.targetType, work.targetId, muted),
    invalidates: invalidate.chatWorkThread(work.targetType, work.targetId),
    errorToast: true,
  }));
  const context = $derived(thread ? workThreadContext(thread) : null);

  let showSpoilers = $state(
    untrack(() => revealSpoilersOnOpen(work.revealSpoilers ?? false)),
  );
  let peopleHere = $state(1);
  let searching = $state(false);
  let root = $state<HTMLElement | null>(null);
  // A search result, or what the link that opened it points at.
  let focusCommentId = $state(untrack(() => work.focusCommentId ?? null));
  // A reply missing from the page is shown through its comment.
  const parents = new Map<string, string>();

  function focusHit(id: string) {
    searching = false;
    focusCommentId = document.getElementById(`comment-${id}`)
      ? id
      : (parents.get(id) ?? id);
  }

  // Ctrl+F searches the discussion rather than the page, as in a
  // conversation.
  function onwindowkeydown(event: KeyboardEvent) {
    const mod = event.ctrlKey || event.metaKey;
    if (!mod || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== "f") return;
    if (mode !== "full" && !shortcutsReach(root?.parentElement)) return;
    event.preventDefault();
    if (searching) {
      root?.parentElement
        ?.querySelector<HTMLInputElement>("[data-chat-search]")
        ?.focus();
    } else {
      searching = true;
    }
  }
  const peopleHereLabel = $derived(
    peopleHere === 1
      ? m.comments_person_here()
      : m.comments_people_here({ count: peopleHere }),
  );

  const isThis = (event: { targetType: string; targetId: string }) =>
    event.targetType === work.targetType && event.targetId === work.targetId;

  // The reading position both caches keep: reopened from them, the
  // discussion must neither draw an old line nor miss a new one.
  function patchRead(lastReadAt: string, unread: number) {
    const patch = (t: WorkThreadDto) => ({ ...t, unread, lastReadAt });
    queryClient.setQueryData<WorkThreadDto[]>(keys.chat.workThreads(), (list) =>
      list?.map((t) => (isThis(t) ? patch(t) : t)),
    );
    queryClient.setQueryData<WorkThreadDto>(
      keys.chat.workThread(work.targetType, work.targetId),
      (t) => t && patch(t),
    );
  }

  function markRead() {
    void markWorkThreadRead(work.targetType, work.targetId).then(() => {
      patchRead(new Date().toISOString(), 0);
      void queryClient.invalidateQueries({ queryKey: keys.chat.unread() });
    });
  }

  function markUnread(comment: CommentDto) {
    void markWorkThreadUnread(work.targetType, work.targetId, comment.id).then(
      () => {
        patchRead(
          new Date(Date.parse(comment.createdAt) - 1).toISOString(),
          thread?.unread ?? 0,
        );
        void queryClient.invalidateQueries({
          queryKey: keys.chat.workThreads(),
        });
        void queryClient.invalidateQueries({ queryKey: keys.chat.unread() });
      },
    );
  }

  // Where the "new" line goes, read once the discussion is known: then it
  // reads as seen.
  let openedReadAt = $state<string | null | undefined>(undefined);
  $effect(() => {
    if (openedReadAt !== undefined || !thread) return;
    openedReadAt = thread.lastReadAt;
    untrack(markRead);
  });

  $effect(() => {
    const { targetType, targetId } = work;
    const onScreen = `${targetType}:${targetId}`;
    chat.workOnScreen = onScreen;

    // The room brings the thread's own changes (CommentThread listens to
    // them) and who else is reading it.
    const leave = joinRealtimeRoom(
      RealtimeCommand.JOIN_COMMENTS,
      RealtimeCommand.LEAVE_COMMENTS,
      {
        targetType,
        targetId,
      },
    );
    const offs = [
      onRealtimeEvent("comment-presence", (event) => {
        if (isThis(event)) peopleHere = event.count;
      }),
      onRealtimeEvent("comment-changed", (event) => {
        if (!isThis(event)) return;
        void queryClient.invalidateQueries({
          queryKey: keys.chat.workThreads(),
        });
      }),
      onRealtimeEvent(RealtimeEvent.CHAT_WORK_ACTIVITY, (event) => {
        if (isThis(event)) markRead();
      }),
    ];

    return () => {
      for (const off of offs) off();
      leave();
      if (chat.workOnScreen === onScreen) chat.workOnScreen = null;
    };
  });
</script>

<svelte:window onkeydown={onwindowkeydown} />

<!-- On the full-screen page, the V1 fixes the notification bell in the same
     top-right corner: the header leaves it room. -->
<header
  bind:this={root}
  class="border-border v2:gap-1.5 v2:border-b-0 v2:py-3 shrink-0 items-center gap-2.5 border-b py-2.5
    {v2 && searching ? 'hidden' : 'flex'}
    {returns ? 'pl-1' : 'pl-4'}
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
  {#if thread}
    <span
      class="v2:mr-2 v2:w-10 v2:rounded-md w-8 shrink-0 overflow-hidden rounded">
      <Poster
        src={thread.imageUrl}
        title={thread.title}
        alt=""
        caption={false} />
    </span>
  {:else}
    <span
      class="bg-surface-2 h-12 w-8 shrink-0 animate-pulse rounded"
      aria-hidden="true"></span>
  {/if}
  <div class="min-w-0 flex-1">
    <p
      class="v2:font-display v2:text-xl v2:font-bold v2:leading-tight truncate font-semibold
        {mode === 'full' ? 'font-display text-xl font-extrabold' : ''}">
      {#if thread?.href}
        <a
          href={thread.href}
          class="underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current"
          onclick={() => chat.close()}>
          {thread.title}
        </a>
      {:else if thread}
        {thread.title}
      {:else}
        <span
          class="bg-surface-2 my-1 block h-3.5 w-40 max-w-full animate-pulse rounded"
          aria-hidden="true"></span>
      {/if}
    </p>
    <p class="text-dim v2:text-sm flex min-w-0 items-center gap-1.5 text-xs">
      {#if context}
        <span
          class="text-accent v2:font-sans v2:font-semibold font-mono font-bold">
          {context}
        </span>
        <span aria-hidden="true">·</span>
      {/if}
      <span class="bg-accent v2:bg-success h-1.5 w-1.5 shrink-0 rounded-full"
      ></span>
      <span class="truncate">{peopleHereLabel}</span>
    </p>
  </div>
  <button
    type="button"
    class="btn-icon v2:h-9 v2:w-9 transition-colors duration-150 {showSpoilers
      ? 'text-accent bg-accent/10'
      : ''}"
    aria-pressed={showSpoilers}
    aria-label={m.comments_show_spoilers()}
    title={m.comments_show_spoilers()}
    onclick={() => (showSpoilers = !showSpoilers)}>
    <Icon name={showSpoilers ? "eye" : "eye-off"} class="h-4.5 w-4.5" />
  </button>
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
        <Icon name="dots-horizontal" class="h-4.5 w-4.5" />
      </button>
    {/snippet}
    {#snippet children({ close })}
      {#if thread?.href}
        <a
          role="menuitem"
          class="menu-item"
          href={thread.href}
          onclick={() => chat.close()}>
          <Icon name="arrow-right" class="h-4 w-4" />
          {m.chat_work_go_to()}
        </a>
      {/if}
      {#if thread}
        <button
          role="menuitem"
          class="menu-item"
          onclick={() => {
            close();
            muteMut.mutate(!thread.muted);
          }}>
          <Icon name={thread.muted ? "bell" : "bell-off"} class="h-4 w-4" />
          {thread.muted ? m.chat_unmute() : m.chat_mute()}
        </button>
      {/if}
      <button
        role="menuitem"
        class="menu-item"
        onclick={() => {
          close();
          searching = true;
        }}>
        <Icon name="search" class="h-4 w-4" />
        {m.chat_search_discussion()}
      </button>
    {/snippet}
  </Dropdown>
  {#if mode === "panel"}
    {#if onexpand}
      <button
        type="button"
        class="btn-icon v2:h-9 v2:w-9"
        aria-label={m.chat_fullscreen()}
        title={m.chat_fullscreen()}
        onclick={onexpand}>
        <Icon name="maximize" class="h-4.5 w-4.5" />
      </button>
    {/if}
    {#if onclose}
      <button
        type="button"
        class="btn-icon v2:h-9 v2:w-9"
        aria-label={m.common_close()}
        onclick={onclose}>
        <Icon name="x" class="h-4.5 w-4.5" />
      </button>
    {/if}
  {:else if mode === "full" && onshrink}
    <button type="button" class="btn btn-ghost btn-sm" onclick={onshrink}>
      <Icon name="minimize" class="h-4 w-4" />
      {m.common_collapse()}
    </button>
  {/if}
</header>

{#if searching}
  <ChatSearchBar
    {mode}
    key={(query) =>
      keys.chat.commentSearch(work.targetType, work.targetId, query)}
    search={(query) =>
      searchComments(work.targetType, work.targetId, query).then((found) =>
        found.map((comment) => {
          if (comment.parentId) parents.set(comment.id, comment.parentId);
          return commentHit(comment);
        }),
      )}
    label={m.chat_search_discussion()}
    onpick={focusHit}
    onclose={() => (searching = false)} />
{/if}

{#if thread && openedReadAt !== undefined}
  <CommentThread
    targetType={work.targetType}
    targetId={work.targetId}
    canParticipate={thread.canParticipate}
    {focusCommentId}
    unreadAfter={openedReadAt}
    onmarkunread={markUnread}
    share={thread.href
      ? { title: thread.title, href: thread.href.split("#")[0] }
      : null}
    seriesHref={thread.kind === "SERIES" || thread.kind === "ANIME"
      ? (thread.href?.split("#")[0] ?? null)
      : null}
    {showSpoilers} />
{/if}

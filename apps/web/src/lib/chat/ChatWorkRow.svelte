<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import type { WorkThreadDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    markWorkThreadRead,
    muteWorkThread,
    pinWorkThread,
    unfollowWorkThread,
  } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import {
    badgeTone,
    workThreadContext,
    workThreadPreview,
    workThreadTime,
  } from "./conversation-presentation";

  let {
    thread,
    active = false,
    onselect,
  }: {
    thread: WorkThreadDto;
    active?: boolean;
    onselect: (thread: WorkThreadDto) => void;
  } = $props();

  const context = $derived(workThreadContext(thread));
  // The phone's long-press sheet: what the open discussion's menu offers,
  // without opening it.
  let sheetOpen = $state(false);

  const readMut = createApiMutation(() => ({
    mutate: () => markWorkThreadRead(thread.targetType, thread.targetId),
    invalidates: invalidate.chatWorkThread(thread.targetType, thread.targetId),
    errorToast: true,
  }));

  const muteMut = createApiMutation(() => ({
    mutate: (muted: boolean) =>
      muteWorkThread(thread.targetType, thread.targetId, muted),
    invalidates: invalidate.chatWorkThread(thread.targetType, thread.targetId),
    errorToast: true,
  }));

  const pinMut = createApiMutation(() => ({
    mutate: (pinned: boolean) =>
      pinWorkThread(thread.targetType, thread.targetId, pinned),
    invalidates: invalidate.chatWorkThreads(),
    errorToast: true,
  }));

  const unfollowMut = createApiMutation(() => ({
    mutate: () => unfollowWorkThread(thread.targetType, thread.targetId),
    invalidates: invalidate.chatWorkThread(thread.targetType, thread.targetId),
    onSuccess: () => toast.success(m.chat_work_unfollowed()),
    errorToast: true,
  }));

  function run(close: () => void, action: () => void) {
    close();
    action();
  }
</script>

{#snippet badge()}
  {#if thread.unread > 0}
    <span
      class="text-micro grid h-5 min-w-5 shrink-0 place-items-center rounded-lg px-1.5 font-sans font-bold {badgeTone(
        thread.muted,
      )}">
      {cappedCount(thread.unread, 99)}
    </span>
  {/if}
{/snippet}

{#snippet actions(close: () => void)}
  {#if thread.unread > 0}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => run(close, () => readMut.mutate())}>
      <Icon name="check-check" class="h-4 w-4" />
      {m.chat_mark_read()}
    </button>
  {/if}
  <button
    role="menuitem"
    class="menu-item"
    onclick={() => run(close, () => muteMut.mutate(!thread.muted))}>
    <Icon name={thread.muted ? "bell" : "bell-off"} class="h-4 w-4" />
    {thread.muted ? m.chat_unmute() : m.chat_mute()}
  </button>
  <button
    role="menuitem"
    class="menu-item"
    onclick={() => run(close, () => pinMut.mutate(!thread.pinned))}>
    <Icon name={thread.pinned ? "pin-filled" : "pin"} class="h-4 w-4" />
    {thread.pinned ? m.chat_unpin() : m.chat_pin()}
  </button>
  {#if thread.href}
    <a
      role="menuitem"
      class="menu-item"
      href={thread.href}
      onclick={() => {
        close();
        chat.close();
      }}>
      <Icon name="arrow-right" class="h-4 w-4" />
      {m.chat_work_go_to()}
    </a>
  {/if}
  <button
    role="menuitem"
    class="menu-item border-border border-t"
    onclick={() => run(close, () => unfollowMut.mutate())}>
    <Icon name="eye-off" class="h-4 w-4" />
    {m.chat_work_unfollow()}
  </button>
{/snippet}

{#snippet row()}
  <button
    type="button"
    class="hover:bg-surface-2 group-hover:bg-surface-2 relative flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors duration-150
    {active ? 'bg-surface-2' : ''}"
    aria-current={active ? "true" : undefined}
    use:longpress={{
      onLongPress: () => (sheetOpen = true),
      enabled: layout.compact,
    }}
    onclick={() => onselect(thread)}>
    <span class="relative w-10.5 shrink-0">
      <span class="block overflow-hidden rounded-md">
        <Poster
          src={thread.imageUrl}
          title={thread.title}
          alt=""
          caption={false} />
      </span>
      {#if thread.muted}
        <span
          role="img"
          aria-label={m.chat_muted()}
          title={m.chat_muted()}
          class="bg-surface-2 text-dim ring-surface absolute -right-1.5 -bottom-1 grid h-4.5 w-4.5 place-items-center rounded-full ring-2">
          <Icon name="bell-off" class="h-2.5 w-2.5" />
        </span>
      {/if}
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-baseline justify-between gap-2">
        <span class="truncate font-semibold">{thread.title}</span>
        <span
          class="flex shrink-0 items-center gap-1 font-sans text-sm group-has-[[aria-expanded=true]]:invisible group-has-[[aria-haspopup]:focus-visible]:invisible {layout.compact
            ? ''
            : 'group-hover:invisible'} {thread.unread
            ? 'text-accent'
            : 'text-dim'}">
          {#if thread.pinned}
            <span role="img" aria-label={m.chat_pinned()} class="text-dim">
              <Icon name="pin-filled" class="h-3 w-3" />
            </span>
          {/if}
          {workThreadTime(thread)}
        </span>
      </span>
      {#if context}
        <span class="text-dim block text-sm">
          {context}
        </span>
      {/if}
      <span
        class="flex items-center gap-2 text-[0.95rem] {thread.unread
          ? 'text-fg'
          : 'text-dim'}">
        <span class="flex-1 truncate">{workThreadPreview(thread)}</span>
        {@render badge()}
      </span>
    </span>
  </button>
{/snippet}

<div class="group relative">
  {@render row()}
  {#if !layout.compact}
    <div class="absolute top-1.5 right-2">
      <Dropdown placement="bottom-end" class="min-w-52">
        {#snippet trigger({ open, toggle, onkeydown })}
          <button
            type="button"
            class="border-border bg-surface text-dim hover:text-fg grid h-7 w-7 place-items-center rounded-full border opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
            aria-label={m.common_more_actions()}
            aria-haspopup="menu"
            aria-expanded={open}
            {onkeydown}
            onclick={toggle}>
            <Icon name="dots-horizontal" class="h-4 w-4" />
          </button>
        {/snippet}
        {#snippet children({ close })}
          {@render actions(close)}
        {/snippet}
      </Dropdown>
    </div>
  {/if}
</div>

{#if sheetOpen}
  <Drawer onclose={() => (sheetOpen = false)} zIndex={60} label={thread.title}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      <div class="flex items-center gap-3 px-5 pb-1">
        <span class="w-10 shrink-0 overflow-hidden rounded">
          <Poster
            src={thread.imageUrl}
            title={thread.title}
            alt=""
            caption={false} />
        </span>
        <span class="min-w-0">
          <span class="block truncate font-semibold">{thread.title}</span>
          {#if context}
            <span class="text-dim block text-sm">
              {context}
            </span>
          {/if}
          <span class="text-dim block truncate text-[0.8rem]">
            {workThreadPreview(thread)}
          </span>
        </span>
      </div>
      <div class="flex flex-col" data-menu-sheet role="menu">
        {@render actions(() => (sheetOpen = false))}
      </div>
    </div>
  </Drawer>
{/if}

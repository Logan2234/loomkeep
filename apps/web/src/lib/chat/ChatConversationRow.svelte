<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import { profilePath } from "@loomkeep/shared/rules";
  import type { ConversationDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    hideConversation,
    markConversationRead,
    muteConversation,
    pinConversation,
  } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import StaffBadge from "#lib/profile/StaffBadge.svelte";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fade } from "svelte/transition";
  import {
    conversationName,
    conversationPreview,
    conversationTime,
    badgeTone,
  } from "./conversation-presentation";

  let {
    conversation,
    active = false,
    size = 44,
    onselect,
  }: {
    conversation: ConversationDto;
    active?: boolean;
    size?: number;
    onselect: (id: string) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const peer = $derived(conversation.peer);
  const online = $derived(
    conversation.peerOnline !== null && peer
      ? (chat.presence[peer.id] ?? conversation.peerOnline)
      : false,
  );
  const unread = $derived(conversation.unread);
  // Typing is as private as being online: hidden with it.
  const typing = $derived(
    conversation.peerOnline !== null &&
      conversation.readOnly === null &&
      !!chat.typing[conversation.id],
  );
  // Null as well when either member hides read receipts: nothing to tell.
  const receipt = $derived.by(() => {
    const last = conversation.lastMessage;
    const readAt = conversation.peerLastReadAt;
    if (!last?.mine || last.deleted || !readAt) return null;
    return last.createdAt <= readAt ? "seen" : "sent";
  });
  // The phone's long-press sheet: what the open conversation's menu offers,
  // without opening it.
  let sheetOpen = $state(false);
  let confirmingDelete = $state(false);

  const readMut = createApiMutation(() => ({
    mutate: () => markConversationRead(conversation.id),
    invalidates: invalidate.chatInbox(),
    errorToast: true,
  }));

  const muteMut = createApiMutation(() => ({
    mutate: (muted: boolean) => muteConversation(conversation.id, muted),
    invalidates: invalidate.chatConversation(conversation.id),
    errorToast: true,
  }));

  const pinMut = createApiMutation(() => ({
    mutate: (pinned: boolean) => pinConversation(conversation.id, pinned),
    invalidates: invalidate.chatConversations(),
    errorToast: true,
  }));

  const hideMut = createApiMutation(() => ({
    mutate: () => hideConversation(conversation.id),
    invalidates: invalidate.chatInbox(),
    onSuccess: () => close(),
    errorToast: true,
  }));

  function openSheet() {
    confirmingDelete = false;
    sheetOpen = true;
  }

  function close() {
    sheetOpen = false;
    confirmingDelete = false;
  }
</script>

{#snippet badge()}
  {#if unread > 0}
    <span
      class="text-micro grid h-5 min-w-5 shrink-0 place-items-center rounded-lg px-1.5 font-sans font-bold {badgeTone(
        conversation.muted,
      )}">
      {cappedCount(unread, 99)}
    </span>
  {/if}
{/snippet}

{#snippet actions(close: () => void)}
  {#if confirmingDelete}
    <div
      in:fade={{ duration: reduced ? 0 : 150 }}
      class="flex flex-col gap-2 px-2.5 py-2 text-sm">
      <p class="font-semibold">{m.chat_conversation_delete_confirm()}</p>
      <p class="text-dim text-xs">{m.chat_conversation_delete_hint()}</p>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          onclick={() => (confirmingDelete = false)}>
          {m.common_cancel()}
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          disabled={hideMut.loading}
          onclick={() => hideMut.mutate()}>
          {m.common_delete()}
        </button>
      </div>
    </div>
  {:else}
    {#if unread > 0}
      <button
        role="menuitem"
        class="menu-item"
        onclick={() => {
          close();
          readMut.mutate();
        }}>
        <Icon name="check-check" class="h-4 w-4" />
        {m.chat_mark_read()}
      </button>
    {/if}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        muteMut.mutate(!conversation.muted);
      }}>
      <Icon name={conversation.muted ? "bell" : "bell-off"} class="h-4 w-4" />
      {conversation.muted ? m.chat_unmute() : m.chat_mute()}
    </button>
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        pinMut.mutate(!conversation.pinned);
      }}>
      <Icon name={conversation.pinned ? "pin-filled" : "pin"} class="h-4 w-4" />
      {conversation.pinned ? m.chat_unpin() : m.chat_pin()}
    </button>
    {#if peer}
      <a
        role="menuitem"
        class="menu-item"
        href={profilePath(peer.username)}
        onclick={() => {
          close();
          chat.close();
        }}>
        <Icon name="user" class="h-4 w-4" />
        {m.chat_view_profile()}
      </a>
    {/if}
    <button
      role="menuitem"
      class="menu-item menu-item-danger border-border border-t"
      onclick={() => (confirmingDelete = true)}>
      <Icon name="trash" class="h-4 w-4" />
      {m.chat_conversation_delete_ellipsis()}
    </button>
  {/if}
{/snippet}

{#snippet row()}
  <button
    type="button"
    class="hover:bg-surface-2 group-hover:bg-surface-2 relative flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors duration-150
    {active ? 'bg-surface-2' : ''}"
    aria-current={active ? "true" : undefined}
    use:longpress={{ onLongPress: openSheet, enabled: layout.compact }}
    onclick={() => onselect(conversation.id)}>
    <span class="relative shrink-0">
      <Avatar seed={peer?.username ?? "?"} url={peer?.avatarUrl} {size} />
      {#if online}
        <span
          class="bg-success ring-surface absolute -right-0.5 h-3 w-3 rounded-full ring-2
          {conversation.muted ? '-top-0.5' : '-bottom-0.5'}"></span>
      {/if}
      {#if conversation.muted}
        <!-- The online dot moves up to leave it the corner. -->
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
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="truncate font-semibold">
            {conversationName(conversation)}
          </span>
          {#if peer?.isAdmin}
            <StaffBadge variant="icon" />
          {/if}
        </span>
        <span
          class="flex shrink-0 items-center gap-1 font-sans text-sm group-has-[[aria-expanded=true]]:invisible group-has-[[aria-haspopup]:focus-visible]:invisible {layout.compact
            ? ''
            : 'group-hover:invisible'} {unread ? 'text-accent' : 'text-dim'}">
          {#if conversation.pinned}
            <span role="img" aria-label={m.chat_pinned()} class="text-dim">
              <Icon name="pin-filled" class="h-3 w-3" />
            </span>
          {/if}
          {conversationTime(conversation)}
        </span>
      </span>
      <span
        class="flex items-center gap-2 truncate text-[0.95rem] {unread
          ? 'text-fg'
          : 'text-dim'}">
        {#if conversation.readOnly}
          <Icon name="lock" class="h-3 w-3 shrink-0" />
        {/if}
        {#if typing}
          <span class="text-accent flex-1 truncate italic">
            {m.chat_typing_preview()}
          </span>
        {:else}
          <span class="flex min-w-0 flex-1 items-center gap-1">
            {#if receipt}
              <span
                role="img"
                aria-label={receipt === "seen"
                  ? m.chat_receipt_seen()
                  : m.chat_receipt_sent()}
                class="shrink-0 {receipt === 'seen' ? 'text-accent' : ''}">
                <Icon
                  name={receipt === "seen" ? "check-check" : "check"}
                  class="h-3.5 w-3.5" />
              </span>
            {/if}
            <span class="truncate">{conversationPreview(conversation)}</span>
          </span>
        {/if}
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
            onclick={(event) => {
              confirmingDelete = false;
              toggle(event);
            }}>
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
  <Drawer onclose={close} zIndex={60} label={conversationName(conversation)}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      <div class="flex items-center gap-3 px-5 pb-1">
        <Avatar seed={peer?.username ?? "?"} url={peer?.avatarUrl} size={40} />
        <span class="min-w-0">
          <span class="block truncate font-semibold">
            {conversationName(conversation)}
          </span>
          <span class="text-dim block truncate text-[0.8rem]">
            {conversationPreview(conversation)}
          </span>
        </span>
      </div>
      <div class="flex flex-col" data-menu-sheet role="menu">
        {@render actions(close)}
      </div>
    </div>
  </Drawer>
{/if}

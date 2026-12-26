<script lang="ts">
  import EmoteCount from "#lib/ui/EmoteCount.svelte";
  import type { MessageDto } from "#lib/api/generated/contracts.js";
  import { doubletap } from "#lib/actions/doubletap.js";
  import { longpress } from "#lib/actions/longpress.js";
  import { swipeReply } from "#lib/actions/swipe-reply.js";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import {
    deleteMessage,
    markUnreadFrom,
    pinMessage,
    reactToMessage,
    unreactToMessage,
  } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { isJumboEmoji } from "#lib/chat/emoji.js";
  import { tapFeedback } from "#lib/native/haptics.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { messageLinks } from "@loomkeep/shared/rules";
  import { joinMeta } from "#lib/ui/format.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { type Emote } from "@loomkeep/shared/enums";
  import { fade, scale } from "svelte/transition";
  import ChatForwardModal from "./ChatForwardModal.svelte";
  import ChatMessageText from "./ChatMessageText.svelte";
  import ChatListCard from "./ChatListCard.svelte";
  import ChatPickCard from "./ChatPickCard.svelte";
  import ChatPollCard from "./ChatPollCard.svelte";
  import ChatQuote from "./ChatQuote.svelte";
  import ChatSagaCard from "./ChatSagaCard.svelte";
  import ChatWhereCard from "./ChatWhereCard.svelte";
  import ChatReviewCard from "./ChatReviewCard.svelte";
  import ChatWorkCard from "./ChatWorkCard.svelte";

  let {
    message: received,
    writable,
    endOfGroup,
    time,
    seenAt = null,
    onedit,
    onreport,
    onmarkedunread,
    peerName = "",
    onreply,
    onquote,
  }: {
    message: MessageDto;
    /** Reacting needs a conversation still open to writing. */
    writable: boolean;
    endOfGroup: boolean;
    time: string;
    /** Set under the viewer's last message once the other member read it. */
    seenAt?: string | null;
    onedit: (message: MessageDto) => void;
    onreport: (message: MessageDto) => void;
    /** The thread draws its "new" line above this message. */
    onmarkedunread?: (message: MessageDto) => void;
    /** Who the quoted message is from, when it isn't the viewer's. */
    peerName?: string;
    onreply?: (message: MessageDto) => void;
    /** Brings the quoted message into view. */
    onquote?: (messageId: string) => void;
  } = $props();

  const v2 = isUiV2();

  const reduced = prefersReducedMotion();
  // Shown as deleted while the undo toast shows, then deleted for real.
  let removing = $state(false);
  const message = $derived(
    removing ? { ...received, deleted: true, text: null } : received,
  );
  let wallRevealed = $state(false);
  // The phone's long-press sheet, standing in for the hover pills.
  let sheetOpen = $state(false);
  let forwarding = $state(false);

  const reactMut = createApiMutation(() => ({
    mutate: (emote: Emote) =>
      message.myReaction === emote
        ? unreactToMessage(message.id)
        : reactToMessage(message.id, emote),
    errorToast: true,
  }));

  const deleteMut = createApiMutation(() => ({
    mutate: (messageId: string) => deleteMessage(messageId),
    onError: () => (removing = false),
    errorToast: true,
  }));

  function remove() {
    const messageId = message.id;
    sheetOpen = false;
    deferUndoable({
      message: m.chat_message_deleted(),
      hide: () => (removing = true),
      restore: () => (removing = false),
      commit: () => deleteMut.mutate(messageId),
    });
  }

  const pinMut = createApiMutation(() => ({
    mutate: () => pinMessage(message.id, !message.pinned),
    invalidates: invalidate.chatPins(message.conversationId),
    errorToast: true,
  }));

  const unreadMut = createApiMutation(() => ({
    mutate: () => markUnreadFrom(message.id),
    invalidates: invalidate.chatInbox(),
    onSuccess: () => onmarkedunread?.(message),
    errorToast: true,
  }));

  /** As long as the text, so the bubble keeps its size once read. */
  const veiled = (text: string) =>
    text.slice(0, 280).replace(/\p{L}|\p{N}/gu, "x");

  const hasActions = $derived(!message.deleted);
  const canReply = $derived(writable && hasActions && !!onreply);
  // /pick and /where draw their work as their own card.
  const commandCard = $derived(
    (!!message.pick || message.where) && message.works.length > 0,
  );
  const peerFirstName = $derived((peerName ?? "").split(" ")[0]);
  // Attached with `/reco`, not the card of a link in the text.
  const recommended = $derived(
    v2 &&
      !commandCard &&
      message.works.length === 1 &&
      messageLinks(message.text ?? "").length === 0,
  );
  // A few emoji alone read as a reaction: large, out of the bubble.
  const jumbo = $derived(
    !!message.text &&
      message.works.length === 0 &&
      !message.review &&
      !message.list &&
      !message.gone &&
      !message.replyTo &&
      isJumboEmoji(message.text),
  );
  const EMOTES = Object.entries(EMOTE_GLYPHS) as [Emote, string][];

  function react(emote: Emote) {
    sheetOpen = false;
    reactMut.mutate(emote);
  }

  // A heart over the bubble answers the double tap at once, before the
  // reaction comes back.
  let heartShown = $state(false);
  let heartTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(heartTimer));

  function toggleHeart() {
    tapFeedback();
    if (message.myReaction !== "LOVE") {
      heartShown = true;
      clearTimeout(heartTimer);
      heartTimer = setTimeout(() => (heartShown = false), 500);
    }
    react("LOVE");
  }

  async function copyText() {
    sheetOpen = false;
    try {
      await navigator.clipboard.writeText(message.text ?? "");
      toast.success(m.chat_text_copied());
    } catch {
      toast.error(m.chat_copy_failed());
    }
  }

  function openSheet() {
    sheetOpen = true;
  }
</script>

{#snippet words()}
  {#if message.replyTo}
    {@const quoted = message.replyTo}
    <button
      type="button"
      class="border-accent flex w-full items-center gap-2.5 border-l-[3px] text-left {v2
        ? 'pl-2.5'
        : 'bg-bg/55 min-w-44 rounded-lg px-2.5 py-1.5'} leading-snug transition-[filter] duration-150 hover:brightness-110
                  {message.text ? '' : 'mb-0.5'}"
      aria-label={m.chat_quote_open()}
      onclick={() => onquote?.(quoted.id)}>
      <ChatQuote
        quote={quoted}
        label={quoted.mine ? m.common_you() : peerName} />
    </button>
  {/if}
  {#if message.text}
    <ChatMessageText
      text={message.text}
      cardHrefs={message.works.map((work) => work.href)} />
  {/if}
{/snippet}

{#snippet cards()}
  {#if message.pick && message.works[0]}
    <ChatPickCard pick={message.pick} work={message.works[0]} />
  {:else if message.where && message.works[0]}
    <ChatWhereCard messageId={message.id} work={message.works[0]} />
  {/if}
  {#each commandCard ? message.works.slice(1) : message.works as work (work.href)}
    <div in:fade={{ duration: reduced ? 0 : 150 }}>
      <ChatWorkCard
        {work}
        from={recommended
          ? { mine: message.mine, name: peerFirstName }
          : undefined} />
    </div>
  {/each}
  {#if message.poll}
    <ChatPollCard {message} poll={message.poll} {writable} />
  {/if}
  {#if message.saga}
    <ChatSagaCard messageId={message.id} />
  {/if}
  {#if message.review}
    <ChatReviewCard
      review={message.review}
      mine={message.mine}
      peerName={peerFirstName} />
  {:else if message.list}
    <ChatListCard list={message.list} />
  {:else if message.gone}
    <p
      class="border-border text-dim rounded-xl border border-dashed px-3 py-2 text-sm italic">
      {message.gone === "review" ? m.chat_review_gone() : m.chat_list_gone()}
    </p>
  {/if}
{/snippet}

{#snippet emotePicker(onpicked: () => void)}
  <div class="flex gap-0.5" role="group" aria-label={m.common_react()}>
    {#each EMOTES as [emote, glyph] (emote)}
      <button
        type="button"
        class="hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full text-lg transition-[transform,background-color] duration-150 hover:scale-110 motion-reduce:transition-none
          {message.myReaction === emote ? 'bg-accent/20' : ''}"
        aria-pressed={message.myReaction === emote}
        onclick={() => {
          onpicked();
          react(emote);
        }}>
        {glyph}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet actionItems(close: () => void)}
  {#if canReply}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        onreply?.(message);
      }}>
      <Icon name="reply" class="h-4 w-4" />
      {m.common_reply()}
    </button>
  {/if}
  {#if message.mine && writable && message.text}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        onedit(message);
      }}>
      <Icon name="edit" class="h-4 w-4" />
      {m.common_edit()}
    </button>
  {/if}
  {#if message.text && !message.spoiler}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        void copyText();
      }}>
      <Icon name="copy" class="h-4 w-4" />
      {m.chat_copy_text()}
    </button>
  {/if}
  <button
    role="menuitem"
    class="menu-item"
    onclick={() => {
      close();
      forwarding = true;
    }}>
    <Icon name="forward" class="h-4 w-4" />
    {m.chat_forward_ellipsis()}
  </button>
  {#if writable}
    <button
      role="menuitem"
      class="menu-item"
      disabled={pinMut.loading}
      onclick={() => {
        close();
        pinMut.mutate();
      }}>
      <Icon name={message.pinned ? "pin-filled" : "pin"} class="h-4 w-4" />
      {message.pinned ? m.chat_unpin() : m.chat_pin()}
    </button>
  {/if}
  {#if !message.mine}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        unreadMut.mutate();
      }}>
      <Icon name="mark-unread" class="h-4 w-4" />
      {m.chat_mark_unread()}
    </button>
  {/if}
  {#if message.mine && writable}
    <button
      role="menuitem"
      class="menu-item menu-item-danger border-border border-t"
      onclick={() => {
        close();
        remove();
      }}>
      <Icon name="trash" class="h-4 w-4" />
      {m.common_delete()}
    </button>
  {/if}
  {#if !message.mine}
    <button
      role="menuitem"
      class="menu-item menu-item-danger border-border border-t"
      onclick={() => {
        close();
        onreport(message);
      }}>
      <Icon name="flag" class="h-4 w-4" />
      {m.common_report()}
    </button>
  {/if}
{/snippet}

<div
  class="group v2:md:max-w-[90%] relative flex max-w-[78%] flex-col
    {message.mine ? 'items-end self-end' : 'items-start self-start'}"
  data-message-id={message.id}>
  {#if message.forwarded && !message.deleted}
    <p class="text-dim mx-1 mb-0.5 flex items-center gap-1 text-[0.7rem]">
      <Icon name="forward" class="h-3 w-3" />
      {m.chat_forwarded()}
    </p>
  {/if}
  <!-- The pills sit beside the bubble, on the conversation's side: they
       never cover its text nor the message above. -->
  <div
    class="flex max-w-full items-center gap-1.5
      {message.mine ? 'flex-row-reverse' : ''}">
    <div class="group/swipe relative min-w-0">
      {#if layout.compact && canReply}
        <span
          class="bg-surface-2 text-dim group-data-armed/swipe:bg-accent group-data-armed/swipe:text-accent-fg pointer-events-none absolute top-1/2 grid h-8 w-8 place-items-center rounded-full transition-colors duration-150
            {message.mine ? 'right-0' : 'left-0'}"
          style="opacity: var(--swipe, 0); transform: translateY(-50%) scale(calc(0.6 + 0.4 * var(--swipe, 0)));"
          aria-hidden="true">
          <Icon name="reply" class="h-4 w-4" />
        </span>
      {/if}
      <div
        class="relative min-w-0"
        role="presentation"
        use:swipeReply={{
          direction: message.mine ? -1 : 1,
          onReply: () => onreply?.(message),
          enabled: layout.compact && canReply,
        }}
        use:doubletap={{
          onDoubleTap: toggleHeart,
          enabled: layout.compact && writable && hasActions,
        }}
        use:longpress={{
          onLongPress: openSheet,
          enabled: layout.compact && hasActions,
        }}>
        {#if message.pinned && !message.deleted}
          <!-- On the bubble's outer corner, so a pin shows while reading. -->
          <span
            transition:scale={{ duration: reduced ? 0 : 150, start: 0.6 }}
            class="bg-accent text-accent-fg ring-surface absolute -top-1.5 z-10 grid h-5 w-5 place-items-center rounded-full ring-2
              {message.mine ? '-left-1.5' : '-right-1.5'}"
            role="img"
            aria-label={m.chat_pinned()}
            title={m.chat_pinned()}>
            <Icon name="pin-filled" class="h-3 w-3" />
          </span>
        {/if}
        {#if message.deleted}
          <p
            class="border-border text-dim rounded-2xl border border-dashed px-3 py-2 text-sm italic">
            {message.deletedByAdmin
              ? m.chat_message_removed_by_admin()
              : m.chat_message_deleted()}
          </p>
        {:else if message.spoiler && !wallRevealed && v2 && message.text}
          <button
            type="button"
            class="group/wall bg-surface-2 text-fg relative block overflow-hidden rounded-2xl px-3.5 py-2.5 text-left {message.mine
              ? 'rounded-br-[4px]'
              : 'rounded-bl-[4px]'}"
            onclick={() => (wallRevealed = true)}>
            <!-- Its length only: the words themselves stay out of reach. -->
            <span
              class="block min-h-6 min-w-56 opacity-60 blur-[6px] select-none"
              aria-hidden="true">
              {veiled(message.text)}
            </span>
            <span
              class="absolute inset-0 flex items-center justify-center gap-2 text-[0.9375rem] font-semibold transition-transform duration-150 group-hover/wall:scale-103 motion-reduce:transition-none">
              <Icon name="eye-off" class="h-4.5 w-4.5" />
              {m.chat_spoiler_touch()}
            </span>
          </button>
        {:else if message.spoiler && !wallRevealed}
          <button
            type="button"
            class="text-fg flex items-center gap-2 rounded-2xl px-3.5 py-2.5 font-semibold {v2
              ? 'bg-surface-2'
              : 'bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--accent)_22%,transparent)_0_8px,var(--surface-2)_8px_16px)] text-sm'} transition-[filter] duration-150
              hover:brightness-110
              {message.mine
              ? 'v2:rounded-br-[4px] rounded-br-md'
              : 'v2:rounded-bl-[4px] rounded-bl-md'}"
            onclick={() => (wallRevealed = true)}>
            <Icon name="eye-off" class="h-4 w-4" />
            {m.chat_spoiler_reveal()}
          </button>
        {:else}
          {#if v2}
            <div
              in:fade={{ duration: reduced ? 0 : 150 }}
              class="flex flex-col gap-2 {message.mine
                ? 'items-end'
                : 'items-start'}">
              {#if message.replyTo || message.text}
                <div
                  class="flex flex-col gap-1.5 {jumbo
                    ? 'text-[2.5rem] leading-tight'
                    : `rounded-2xl px-3.5 py-2.5 leading-snug ${
                        message.mine
                          ? 'rounded-br-[4px] bg-[color-mix(in_srgb,var(--btn)_24%,var(--surface))]'
                          : 'bg-surface-2 rounded-bl-[4px]'
                      }`}">
                  {@render words()}
                </div>
              {/if}
              {@render cards()}
              {#if message.spoiler}
                <button
                  type="button"
                  class="text-dim hover:text-fg relative flex items-center gap-1.5 text-sm transition-colors duration-150 after:absolute after:-inset-2.5"
                  onclick={() => (wallRevealed = false)}>
                  <Icon name="eye" class="h-4 w-4" />
                  {m.chat_spoiler_hide()}
                </button>
              {/if}
            </div>
          {:else}
            <div
              in:fade={{ duration: reduced ? 0 : 150 }}
              class="flex flex-col gap-1.5 rounded-2xl
              {jumbo
                ? 'text-[2.5rem] leading-tight'
                : `text-sm leading-relaxed ${message.text ? 'px-3 py-2' : 'p-1.5'} ${
                    message.mine
                      ? 'bg-accent/20 text-fg rounded-br-md'
                      : 'bg-surface-2 rounded-bl-md'
                  }`}">
              {@render words()}
              {@render cards()}
            </div>
          {/if}
        {/if}
      </div>
      {#if heartShown}
        <span
          in:scale={{ duration: reduced ? 0 : 200, start: 0.6 }}
          out:fade={{ duration: reduced ? 0 : 150 }}
          class="pointer-events-none absolute inset-0 grid place-items-center text-4xl"
          aria-hidden="true">
          {EMOTE_GLYPHS.LOVE}
        </span>
      {/if}
    </div>

    {#if hasActions && !layout.compact}
      <div
        class="flex shrink-0 gap-1 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100">
        {#if canReply}
          <button
            type="button"
            class="border-border bg-surface text-dim hover:text-fg grid h-7 w-7 place-items-center rounded-full border transition-colors duration-150"
            aria-label={m.common_reply()}
            title={m.common_reply()}
            onclick={() => onreply?.(message)}>
            <Icon name="reply" class="h-4 w-4" />
          </button>
        {/if}
        {#if writable}
          <Dropdown
            placement={message.mine ? "bottom-end" : "bottom-start"}
            role="presentation"
            class="rounded-full! p-1!">
            {#snippet trigger({ open, toggle, onkeydown })}
              <button
                type="button"
                class="border-border bg-surface text-dim hover:text-fg grid h-7 w-7 place-items-center rounded-full border transition-colors duration-150"
                aria-label={m.common_react()}
                aria-haspopup="true"
                aria-expanded={open}
                {onkeydown}
                onclick={toggle}>
                <Icon name="smile" class="h-4 w-4" />
              </button>
            {/snippet}
            {#snippet children({ close })}
              {@render emotePicker(close)}
            {/snippet}
          </Dropdown>
        {/if}
        <Dropdown
          placement={message.mine ? "bottom-end" : "bottom-start"}
          class="min-w-52">
          {#snippet trigger({ open, toggle, onkeydown })}
            <button
              type="button"
              class="border-border bg-surface text-dim hover:text-fg grid h-7 w-7 place-items-center rounded-full border transition-colors duration-150"
              aria-label={m.common_more_actions()}
              aria-haspopup="menu"
              aria-expanded={open}
              {onkeydown}
              onclick={toggle}>
              <Icon name="dots-horizontal" class="h-4 w-4" />
            </button>
          {/snippet}
          {#snippet children({ close })}
            {@render actionItems(close)}
          {/snippet}
        </Dropdown>
      </div>
    {/if}
  </div>

  {#if message.reactions.length > 0}
    <div class="mt-1 flex flex-wrap gap-1">
      {#each message.reactions as reaction (reaction.emote)}
        <button
          type="button"
          disabled={!writable}
          class="v2:h-7 v2:rounded-[9px] v2:border-transparent v2:px-2.5 v2:text-sm flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors duration-150
            {message.myReaction === reaction.emote
            ? 'border-accent bg-accent/15'
            : 'v2:bg-surface-2 border-border bg-surface'}"
          aria-pressed={message.myReaction === reaction.emote}
          onclick={() => react(reaction.emote)}>
          <EmoteCount
            glyph={EMOTE_GLYPHS[reaction.emote]}
            count={reaction.count}
            mine={message.myReaction === reaction.emote} />
        </button>
      {/each}
    </div>
  {/if}

  {#if v2}
    {#if (endOfGroup || seenAt) && !message.deleted}
      <p class="text-dim mx-1 mt-1 text-sm">
        {joinMeta(
          message.edited ? m.chat_edited() : null,
          seenAt ? m.chat_seen_at({ time: seenAt }) : time,
        )}
      </p>
    {/if}
  {:else}
    {#if endOfGroup && !message.deleted}
      <p
        class="text-dim text-micro mx-1 mt-1 flex items-center gap-1 font-mono">
        {message.edited ? `${time} · ${m.chat_edited()}` : time}
      </p>
    {/if}

    {#if seenAt}
      <p
        transition:fade={{ duration: reduced ? 0 : 150 }}
        class="text-dim mt-0.5 flex items-center gap-1 text-[0.7rem]">
        <Icon name="check" class="text-accent h-3.5 w-3.5" />
        {m.chat_seen_at({ time: seenAt })}
      </p>
    {/if}
  {/if}
</div>

{#if sheetOpen}
  <!-- Above the Messages sheet (z-50). -->
  <Drawer onclose={() => (sheetOpen = false)} zIndex={60}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      {#if writable}
        <div class="self-center">
          {@render emotePicker(() => {})}
        </div>
      {/if}
      <div class="flex flex-col" data-menu-sheet role="menu">
        {@render actionItems(() => (sheetOpen = false))}
      </div>
    </div>
  </Drawer>
{/if}

{#if forwarding}
  <ChatForwardModal {message} onclose={() => (forwarding = false)} />
{/if}

<script lang="ts">
  import EmoteCount from "#lib/ui/EmoteCount.svelte";
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import type { Emote } from "@loomkeep/shared/enums";
  import CommentEmotePicker from "./CommentEmotePicker.svelte";
  import CommentMenuItems, {
    type CommentActions,
  } from "./CommentMenuItems.svelte";

  const v2 = isUiV2();

  // Under a comment: the reactions it got, then reacting and its menu.
  let {
    comment,
    canParticipate,
    actions,
    onreact,
  }: {
    comment: CommentDto;
    canParticipate: boolean;
    actions: CommentActions;
    onreact: (emote: Emote) => void;
  } = $props();
</script>

{#snippet react(buttonClass: string, iconClass: string)}
  <Dropdown
    placement="bottom-end"
    role="presentation"
    class="rounded-full! p-1!">
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class={buttonClass}
        aria-label={m.common_react()}
        aria-haspopup="true"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle}>
        <Icon name="smile" class={iconClass} />
      </button>
    {/snippet}
    {#snippet children({ close })}
      <CommentEmotePicker
        current={comment.myReaction}
        onpick={(emote) => {
          close();
          onreact(emote);
        }} />
    {/snippet}
  </Dropdown>
{/snippet}

<div class="relative mt-1 flex flex-wrap items-center gap-1">
  {#each Object.entries(EMOTE_GLYPHS) as [emote, glyph] (emote)}
    {@const count =
      comment.reactions.find((r) => r.emote === emote)?.count ?? 0}
    {#if count > 0 || comment.myReaction === emote}
      <button
        class="v2:h-7 v2:rounded-[9px] v2:px-2.5 v2:text-sm v2:font-semibold v2:inline-flex v2:items-center v2:gap-1.5 rounded-full px-2 py-0.5 text-xs transition-[transform,background-color,color,box-shadow] hover:-translate-y-px hover:scale-[1.035] active:scale-95 {comment.myReaction ===
        emote
          ? 'bg-accent/20 text-accent hover:bg-accent/30 hover:ring-accent/30 hover:ring-1'
          : 'bg-surface-2 text-dim hover:bg-surface hover:text-fg hover:shadow-sm'}"
        disabled={!canParticipate}
        onclick={() => onreact(emote as Emote)}>
        <EmoteCount {glyph} {count} mine={comment.myReaction === emote} />
      </button>
    {/if}
  {/each}

  {#if v2 && canParticipate}
    {@render react(
      `btn-icon h-8 w-8 ${comment.reactions.length > 0 ? "" : "-ml-2"}`,
      "h-4.5 w-4.5",
    )}
    {#if actions.reply}
      <button
        type="button"
        class="text-dim hover:text-fg hover:bg-hover h-8 rounded-[9px] px-2 text-sm font-semibold transition-colors duration-150"
        onclick={actions.reply}>
        {m.common_reply()}
      </button>
    {/if}
  {/if}

  <!-- The same two pills as a message in Messages; a long press opens
       their sheet on touch screens. -->
  <div
    class="pointer-events-none absolute -top-1 right-0 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100">
    {#if canParticipate && !v2}
      {@render react(
        "border-border bg-surface text-dim hover:text-fg grid h-7 w-7 place-items-center rounded-full border transition-colors duration-150",
        "h-4 w-4",
      )}
    {/if}
    <Dropdown placement="bottom-end" class="min-w-52">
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
        <CommentMenuItems {actions} {close} />
      {/snippet}
    </Dropdown>
  </div>
</div>

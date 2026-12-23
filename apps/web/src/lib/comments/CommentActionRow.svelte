<script lang="ts">
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import type { Emote } from "@loomkeep/shared/enums";
  import CommentEmotePicker from "./CommentEmotePicker.svelte";
  import CommentMenuItems, {
    type CommentActions,
  } from "./CommentMenuItems.svelte";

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

<div class="relative mt-1 flex flex-wrap items-center gap-1">
  {#each Object.entries(EMOTE_GLYPHS) as [emote, glyph] (emote)}
    {@const count =
      comment.reactions.find((r) => r.emote === emote)?.count ?? 0}
    {#if count > 0 || comment.myReaction === emote}
      <button
        class="rounded-full px-2 py-0.5 text-xs transition-[transform,background-color,color,box-shadow] hover:-translate-y-px hover:scale-[1.035] active:scale-95 {comment.myReaction ===
        emote
          ? 'bg-accent/20 text-accent hover:bg-accent/30 hover:ring-accent/30 hover:ring-1'
          : 'bg-surface-2 text-dim hover:bg-surface hover:text-fg hover:shadow-sm'}"
        disabled={!canParticipate}
        onclick={() => onreact(emote as Emote)}>
        {glyph}
        {count > 0 ? count : ""}
      </button>
    {/if}
  {/each}

  <!-- The same two pills as a message in Messages; a long press opens
       their sheet on touch screens. -->
  <div
    class="pointer-events-none absolute -top-1 right-0 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100">
    {#if canParticipate}
      <Dropdown
        placement="bottom-end"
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
          <CommentEmotePicker
            current={comment.myReaction}
            onpick={(emote) => {
              close();
              onreact(emote);
            }} />
        {/snippet}
      </Dropdown>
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

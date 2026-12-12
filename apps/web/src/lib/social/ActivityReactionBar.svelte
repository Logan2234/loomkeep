<script lang="ts">
  import { COMMENT_EMOTE_DISPLAY } from "#lib/constants/comment-emotes.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import {
    ACTIVITY_EMOTES,
    type ActivityReactionState,
  } from "./activity-reactions.svelte.js";

  let {
    reactions,
    onreply,
  }: {
    reactions: ActivityReactionState;
    onreply?: () => void;
  } = $props();

  const mine = $derived(reactions.current.mine);

  // The bar stays open while focus is inside the card; a pointer click leaves
  // focus on the button, so release it (a keyboard press, detail 0, keeps it).
  function releasePointerFocus(e: MouseEvent & { currentTarget: HTMLElement }) {
    if (e.detail > 0) e.currentTarget.blur();
  }
</script>

<!-- Inside the card: the home widget's list scrolls and would clip it above. -->
<div
  class="border-border bg-surface pointer-events-none absolute top-1.5 right-1.5 z-10 flex translate-y-1 scale-[0.96] items-center gap-px rounded-full border px-1 py-0.5 opacity-0 shadow-lg transition-[opacity,translate,scale] duration-[180ms] ease-out group-focus-within/activity:pointer-events-auto group-focus-within/activity:translate-y-0 group-focus-within/activity:scale-100 group-focus-within/activity:opacity-100 group-hover/activity:pointer-events-auto group-hover/activity:translate-y-0 group-hover/activity:scale-100 group-hover/activity:opacity-100 motion-reduce:transition-none"
  role="group"
  aria-label={m.common_react()}>
  {#each ACTIVITY_EMOTES as emote (emote)}
    <button
      type="button"
      class="hover:bg-surface-2 grid h-8 w-8 place-items-center rounded-full text-lg transition-[translate,scale,background-color] duration-150 hover:-translate-y-0.5 hover:scale-[1.18] motion-reduce:transition-none
        {mine === emote
        ? 'bg-accent/15 ring-accent ring-[1.5px] ring-inset'
        : ''}"
      aria-pressed={mine === emote}
      onclick={(e) => {
        reactions.toggle(emote);
        releasePointerFocus(e);
      }}>
      {COMMENT_EMOTE_DISPLAY[emote]}
    </button>
  {/each}
  {#if onreply}
    <span class="bg-border mx-0.5 h-5 w-px" aria-hidden="true"></span>
    <button
      type="button"
      class="text-dim hover:text-fg flex h-8 items-center gap-1 rounded-full px-2.5 text-[0.8125rem] font-bold transition-colors duration-150"
      onclick={(e) => {
        onreply();
        releasePointerFocus(e);
      }}>
      <Icon name="message" class="h-3.5 w-3.5" />
      {m.common_reply()}
    </button>
  {/if}
</div>

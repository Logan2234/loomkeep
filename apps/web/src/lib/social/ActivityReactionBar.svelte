<script lang="ts">
  import { ACTIVITY_EMOTES, EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { type ActivityReactionState } from "./activity-reactions.svelte.js";

  let {
    reactions,
    onreply,
    class: className = "",
  }: {
    reactions: ActivityReactionState;
    onreply?: () => void;
    /** Where it sits in the line, clear of the cover. */
    class?: string;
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
  class="{`inset-y-0 bg-inherit mask-[linear-gradient(to_right,transparent,#000_2rem)] pl-9 ${className}`} pointer-events-none absolute z-10 flex translate-y-1 scale-[0.96] items-center opacity-0 transition-[opacity,translate,scale] duration-[180ms] ease-out group-focus-within/activity:pointer-events-auto group-focus-within/activity:translate-y-0 group-focus-within/activity:scale-100 group-focus-within/activity:opacity-100 group-hover/activity:pointer-events-auto group-hover/activity:translate-y-0 group-hover/activity:scale-100 group-hover/activity:opacity-100 motion-reduce:transition-none"
  role="group"
  aria-label={m.common_react()}>
  {#each ACTIVITY_EMOTES as emote (emote)}
    <button
      type="button"
      class="grid h-9 w-9 place-items-center rounded-[11px] text-xl transition-[translate,scale,background-color] duration-150 hover:-translate-y-0.5 hover:scale-[1.18] hover:bg-(--surface-2-hover) motion-reduce:transition-none
        {mine === emote
        ? 'bg-accent/15 ring-accent ring-[1.5px] ring-inset'
        : ''}"
      aria-pressed={mine === emote}
      onclick={(e) => {
        reactions.toggle(emote);
        releasePointerFocus(e);
      }}>
      {EMOTE_GLYPHS[emote]}
    </button>
  {/each}
  {#if onreply}
    <button
      type="button"
      class="bg-surface-2 ml-2 flex h-9 items-center gap-1.5 rounded-[11px] px-3 text-sm font-semibold transition-colors duration-150 hover:bg-(--surface-2-hover)"
      onclick={(e) => {
        onreply();
        releasePointerFocus(e);
      }}>
      <Icon name="message" class="h-3.5 w-3.5" />
      {m.common_reply()}
    </button>
  {/if}
</div>

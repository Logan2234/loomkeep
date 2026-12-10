<script lang="ts">
  import type { Emote } from "@loomkeep/shared/enums";
  import { portal } from "#lib/actions/portal.js";
  import { COMMENT_EMOTE_DISPLAY } from "#lib/constants/comment-emotes.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { onMount } from "svelte";
  import { fade, scale } from "svelte/transition";
  import {
    ACTIVITY_EMOTES,
    type ActivityReactionState,
  } from "./activity-reactions.svelte.js";

  let {
    reactions,
    anchor,
    onreply,
  }: {
    reactions: ActivityReactionState;
    /** The card held: the wheel opens above it, the reply below. */
    anchor: HTMLElement;
    onreply?: () => void;
  } = $props();

  const WHEEL_HEIGHT = 56;
  const GAP = 8;
  const reduced = prefersReducedMotion();
  const mine = $derived(reactions.current.mine);

  const rect = $derived(anchor.getBoundingClientRect());
  // Below the card when there's no room above it.
  const wheelTop = $derived(
    rect.top - WHEEL_HEIGHT - GAP > GAP
      ? rect.top - WHEEL_HEIGHT - GAP
      : rect.bottom + GAP,
  );
  const replyTop = $derived(
    Math.min(
      wheelTop > rect.top ? wheelTop + WHEEL_HEIGHT + GAP : rect.bottom + GAP,
      innerHeight - 48,
    ),
  );

  let wheel: HTMLDivElement | undefined = $state();
  onMount(() => {
    wheel?.querySelector("button")?.focus({ preventScroll: true });
  });

  function close() {
    reactions.wheelOpen = false;
  }

  function pickEmote(emote: Emote) {
    close();
    reactions.toggle(emote);
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && close()} />

<div use:portal class="fixed inset-0 z-50">
  <button
    type="button"
    class="absolute inset-0 bg-black/35"
    aria-label={m.common_close()}
    onclick={close}
    transition:fade={{ duration: reduced ? 0 : 150 }}></button>

  <div
    bind:this={wheel}
    class="border-border bg-surface absolute left-1/2 flex -translate-x-1/2 gap-1 rounded-full border px-2 py-1.5 shadow-lg"
    style="top: {wheelTop}px"
    role="group"
    aria-label={m.common_react()}
    transition:scale={{ duration: reduced ? 0 : 180, start: 0.85 }}>
    {#each ACTIVITY_EMOTES as emote (emote)}
      <button
        type="button"
        class="grid h-[42px] w-[42px] place-items-center rounded-full text-[26px] transition-[translate,scale,background-color] duration-150 active:-translate-y-1.5 active:scale-125 motion-reduce:transition-none
          {mine === emote ? 'bg-accent/15' : ''}"
        aria-pressed={mine === emote}
        onclick={() => pickEmote(emote)}>
        {COMMENT_EMOTE_DISPLAY[emote]}
      </button>
    {/each}
  </div>

  {#if onreply}
    <button
      type="button"
      class="border-border bg-surface text-fg absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[0.8125rem] font-bold whitespace-nowrap shadow-lg"
      style="top: {replyTop}px"
      onclick={onreply}
      transition:scale={{ duration: reduced ? 0 : 180, start: 0.85 }}>
      <Icon name="message" class="h-4 w-4" />
      {m.activity_reply_privately()}
    </button>
  {/if}
</div>

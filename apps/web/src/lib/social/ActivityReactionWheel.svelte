<script lang="ts">
  import type { Emote } from "@loomkeep/shared/enums";
  import { portal } from "#lib/actions/portal.js";
  import { ACTIVITY_EMOTES, EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { onMount } from "svelte";
  import { fade, scale } from "svelte/transition";
  import { type ActivityReactionState } from "./activity-reactions.svelte.js";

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

  const WHEEL_HEIGHT = 70;
  const REPLY_HEIGHT = 60;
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
      innerHeight - REPLY_HEIGHT,
    ),
  );

  let wheel: HTMLDivElement | undefined = $state();
  // The group rather than its first emote, which would look picked.
  onMount(() => {
    wheel?.focus({ preventScroll: true });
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
    class="absolute inset-0"
    aria-label={m.common_close()}
    onclick={close}
    in:fade={{ duration: reduced ? 0 : 150 }}></button>

  <!-- Everything but the line held goes dark. -->
  <div
    class="pointer-events-none absolute rounded-2xl shadow-[0_0_0_100vmax_rgb(0_0_0/0.72)]"
    style="top: {rect.top}px; left: {rect.left}px; width: {rect.width}px; height: {rect.height}px"
    in:fade={{ duration: reduced ? 0 : 150 }}>
  </div>

  <div
    bind:this={wheel}
    tabindex="-1"
    class="bg-surface-2 absolute inset-x-3 flex justify-between rounded-[20px] p-2 shadow-xl shadow-black/50 outline-none!"
    style="top: {wheelTop}px"
    role="group"
    aria-label={m.common_react()}
    in:scale={{ duration: reduced ? 0 : 180, start: 0.85 }}>
    {#each ACTIVITY_EMOTES as emote (emote)}
      <button
        type="button"
        class="grid h-13.5 flex-1 place-items-center rounded-[14px] text-[1.875rem] transition-[translate,scale,background-color] duration-150 active:-translate-y-1.5 active:scale-125 motion-reduce:transition-none
          {mine === emote ? ' bg-btn/24' : ''}"
        aria-pressed={mine === emote}
        onclick={() => pickEmote(emote)}>
        {EMOTE_GLYPHS[emote]}
      </button>
    {/each}
  </div>

  {#if onreply}
    <button
      type="button"
      class="text-fg bg-surface-2 absolute inset-x-3 flex h-13 items-center gap-3 rounded-2xl px-4.5 font-semibold whitespace-nowrap shadow-xl shadow-black/50"
      style="top: {replyTop}px"
      onclick={onreply}
      in:scale={{ duration: reduced ? 0 : 180, start: 0.85 }}>
      <Icon name="message" class="h-5 w-5" />
      {m.activity_reply_privately()}
    </button>
  {/if}
</div>

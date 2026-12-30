<script lang="ts">
  import Medal from "#lib/gamification/Medal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import type { AchievementGroup } from "#lib/gamification/achievement-groups.js";
  import {
    achievementDescription,
    achievementName,
    groupIcon,
  } from "../labels";
  import TierPips from "./TierPips.svelte";

  // A family of tiers: its medal and where it stands. The goal shows
  // on hover, everything else once opened.
  let {
    group,
    highlighted = false,
    onselect,
  }: {
    group: AchievementGroup;
    /** What the unlock bubble led to: scrolled to and lit once. */
    highlighted?: boolean;
    onselect: () => void;
  } = $props();

  const focusEntry = $derived(group.next ?? group.entries.at(-1)!);
  const progress = $derived(group.next?.progress ?? null);
  const standing = $derived(
    group.masked
      ? null
      : group.next === null
        ? m.gamification_stamp_unlocked()
        : progress
          ? m.gamification_progress({
              current: formatNumber(progress.current),
              target: formatNumber(progress.target),
            })
          : m.gamification_locked(),
  );

  let node = $state<HTMLElement>();
  $effect(() => {
    if (!highlighted || !node) return;
    const tile = node;
    // Next frame: SvelteKit's reset to the top right after the navigation
    // would undo it.
    const frame = requestAnimationFrame(() =>
      tile.scrollIntoView({
        block: "center",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      }),
    );
    return () => cancelAnimationFrame(frame);
  });
</script>

{#snippet tile()}
  <button
    type="button"
    class="tile flex w-full flex-col items-center rounded-2xl px-1 py-3 text-center max-[359px]:px-0"
    aria-haspopup="dialog"
    onclick={onselect}>
    <span class="medal-box">
      <Medal
        icon={groupIcon(group)}
        tier={group.reachedTier}
        family={group.family}
        size={layout.compact ? 80 : 92}
        progress={group.next === null
          ? null
          : progress
            ? (progress.current / progress.target) * 100
            : 0}
        pinned={group.entries.some((entry) => entry.equipped)} />
    </span>
    <span
      class="mt-2.5 text-sm leading-tight font-semibold text-balance {group.reachedTier
        ? ''
        : 'text-dim'}">
      {achievementName(focusEntry)}
    </span>
    {#if standing}<span class="text-dim text-sm">{standing}</span>{/if}
    {#if group.entries.length > 1}
      <span class="mt-1.5"><TierPips entries={group.entries} /></span>
    {/if}
  </button>
{/snippet}

<div bind:this={node} class="min-w-0 rounded-2xl" class:lit={highlighted}>
  <!-- A finger opens the details at once: a bubble would only cover them. -->
  {#if layout.compact}
    {@render tile()}
  {:else}
    <Tooltip text={achievementDescription(focusEntry)} class="block w-full">
      {@render tile()}
    </Tooltip>
  {/if}
</div>

<style>
  .medal-box {
    transition: transform 300ms cubic-bezier(0.3, 1.4, 0.5, 1);
  }

  @media (hover: hover) {
    .tile:hover .medal-box {
      transform: scale(1.06);
    }
  }

  .tile:active .medal-box {
    transform: scale(0.96);
  }

  .lit {
    animation: lit 2.4s ease-out;
  }

  @keyframes lit {
    0%,
    45% {
      background: color-mix(in srgb, var(--btn) 18%, transparent);
    }
    100% {
      background: transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .medal-box {
      transition: none;
    }
  }
</style>

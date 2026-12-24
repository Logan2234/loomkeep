<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { AchievementTier } from "@loomkeep/shared/contracts";

  // An achievement as a medal, in the metal of the tier reached, inside the
  // ring of what is done towards the next one. Not earned, it is a blank.
  let {
    icon,
    tier,
    size = 88,
    progress = null,
    pinned = false,
  }: {
    icon: IconName;
    tier: AchievementTier | null;
    /** In pixels, the ring included. */
    size?: number;
    /** 0-100 towards the next tier; null draws no ring. */
    progress?: number | null;
    /** Shown on the profile. */
    pinned?: boolean;
  } = $props();

  const RING = 4;
  const radius = $derived(size / 2 - RING / 2);
  const length = $derived(2 * Math.PI * radius);
</script>

<span
  class="medal relative inline-grid shrink-0 place-items-center"
  style:width={`${size}px`}
  style:height={`${size}px`}>
  {#if progress !== null}
    <svg
      class="absolute inset-0 -rotate-90"
      viewBox="0 0 {size} {size}"
      fill="none"
      aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="var(--surface-2)"
        stroke-width={RING} />
      {#if progress > 0}
        <circle
          class="done"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="var(--accent)"
          stroke-width={RING}
          stroke-linecap="round"
          stroke-dasharray={length}
          stroke-dashoffset={length * (1 - Math.min(progress, 100) / 100)}
          style:--length={length} />
      {/if}
    </svg>
  {/if}
  <span
    class="disc absolute grid place-items-center rounded-full {tier ?? 'blank'}"
    style:inset={progress === null ? "0" : `${Math.round(size * 0.1)}px`}>
    <Icon name={icon} class="h-[42%] w-[42%]" />
  </span>
  {#if pinned}
    <span
      class="bg-fg text-bg ring-bg absolute -right-0.5 -bottom-0.5 grid h-6 w-6 place-items-center rounded-full ring-3">
      <Icon name="pin-filled" class="h-3 w-3" />
    </span>
  {/if}
</span>

<style>
  .disc {
    color: #14100a;
    background: radial-gradient(circle at 32% 24%, var(--light), var(--shade));
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.28);
  }

  .gold {
    --light: #f5b841;
    --shade: #8a5f0a;
  }

  .silver {
    --light: #c3cad6;
    --shade: #5b6472;
  }

  .bronze {
    --light: #cf8547;
    --shade: #6d3f17;
  }

  .blank {
    color: var(--dim);
    background: var(--surface);
    box-shadow: inset 0 0 0 1px var(--border);
  }

  .done {
    animation: fill 900ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @keyframes fill {
    from {
      stroke-dashoffset: var(--length);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .done {
      animation: none;
    }
  }

  :global(.a11y-reduce-motion) .done {
    animation: none;
  }
</style>

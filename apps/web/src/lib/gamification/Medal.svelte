<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type {
    AchievementFamily,
    AchievementTier,
  } from "@loomkeep/shared/contracts";
  import {
    type AchievementGlyphName,
    isAchievementGlyph,
  } from "./achievement-glyphs.js";
  import AchievementGlyph from "./AchievementGlyph.svelte";
  import { medalOutline } from "./medal-shape.js";

  // An achievement as a medal: the metal and the outline are the tier's, the
  // enamel its family's. Around it, the ring of what is done towards the next
  // tier. Not earned, it is a blank.
  let {
    icon,
    tier,
    family,
    size = 88,
    progress = null,
    pinned = false,
  }: {
    icon: IconName | AchievementGlyphName;
    tier: AchievementTier | null;
    family: AchievementFamily;
    /** In pixels, the ring included. */
    size?: number;
    /** 0-100 towards the next tier; null draws no ring. */
    progress?: number | null;
    /** Shown on the profile. */
    pinned?: boolean;
  } = $props();

  const RING = 4;
  const FACE = 37;
  const BEADS = FACE + 2.8;
  /** Under this size, in pixels, the beads would only blur the rim. */
  const BEADS_FROM = 48;

  const id = $props.id();
  const outline = $derived(medalOutline(tier, 48));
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
    class="disc absolute {tier ?? 'blank'} {family}"
    style:inset={progress === null ? "0" : `${Math.round(size * 0.1)}px`}>
    <svg class="block h-full w-full" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="{id}-rim" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stop-color="var(--shine)" />
          <stop offset="0.38" stop-color="var(--metal)" />
          <stop offset="0.62" stop-color="var(--deep)" />
          <stop offset="0.8" stop-color="var(--metal)" />
          <stop offset="1" stop-color="var(--shade)" />
        </linearGradient>
        <linearGradient id="{id}-bevel" x1="0.85" y1="1" x2="0.15" y2="0">
          <stop offset="0" stop-color="var(--shine)" />
          <stop offset="0.5" stop-color="var(--metal)" />
          <stop offset="1" stop-color="var(--shade)" />
        </linearGradient>
        <radialGradient id="{id}-face" cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stop-color="var(--enamel)" />
          <stop offset="1" stop-color="var(--enamel-deep)" />
        </radialGradient>
        <linearGradient id="{id}-glint" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.3" stop-color="#fff" stop-opacity="0" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0.3" />
          <stop offset="0.7" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
        <clipPath id="{id}-outline"><path d={outline} /></clipPath>
      </defs>
      {#if tier}
        <path d={outline} transform="translate(0 2)" opacity="0.2" />
      {/if}
      <path d={outline} fill="url(#{id}-rim)" />
      {#if tier && size >= BEADS_FROM}
        <circle
          cx="50"
          cy="50"
          r={BEADS}
          fill="none"
          stroke="var(--shade)"
          stroke-opacity="0.55"
          stroke-width="2.2"
          stroke-linecap="round"
          pathLength="64"
          stroke-dasharray="0 1" />
      {/if}
      <circle cx="50" cy="50" r={FACE + 1.5} fill="url(#{id}-bevel)" />
      <circle cx="50" cy="50" r={FACE} fill="url(#{id}-face)" />
      {#if tier}
        <path
          d="M18 42a33 33 0 0 1 64 0c-14-9-50-9-64 0Z"
          fill="#fff"
          opacity="0.12" />
        <g clip-path="url(#{id}-outline)">
          <rect
            class="glint"
            x="-50"
            y="-50"
            width="200"
            height="200"
            fill="url(#{id}-glint)" />
        </g>
      {/if}
    </svg>
    {#if isAchievementGlyph(icon)}
      <AchievementGlyph
        name={icon}
        class="glyph absolute inset-[26%] h-[48%] w-[48%]" />
    {:else}
      <Icon name={icon} class="glyph absolute inset-[28.5%] h-[43%] w-[43%]" />
    {/if}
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
    color: var(--shine);
  }

  .disc:not(.blank) :global(.glyph) {
    filter: drop-shadow(0 1px 0 rgb(0 0 0 / 0.55));
  }

  .gold {
    --shine: #fff0b8;
    --metal: #eeb03a;
    --deep: #b57a14;
    --shade: #7a4c06;
  }

  .silver {
    --shine: #fff;
    --metal: #aeb8c6;
    --deep: #79849a;
    --shade: #4a5361;
  }

  .bronze {
    --shine: #ffd9b0;
    --metal: #c87f45;
    --deep: #8a4d20;
    --shade: #5e3110;
  }

  .volume {
    --enamel: #2f7f8c;
    --enamel-deep: #0d3a45;
  }

  .ritual {
    --enamel: #b0452f;
    --enamel-deep: #4d1710;
  }

  .exploration {
    --enamel: #3a8a5c;
    --enamel-deep: #123d29;
  }

  .completion {
    --enamel: #4b63b8;
    --enamel-deep: #1a2559;
  }

  .seasonal {
    --enamel: #c26a1f;
    --enamel-deep: #562608;
  }

  .social {
    --enamel: #a8437c;
    --enamel-deep: #481432;
  }

  .account {
    --enamel: #586579;
    --enamel-deep: #1f2733;
  }

  .misc {
    --enamel: #7650ac;
    --enamel-deep: #2e1a50;
  }

  .blank {
    --shine: #fff;
    --metal: #cfc9bd;
    --deep: #cfc9bd;
    --shade: #cfc9bd;
    --enamel: #e9e5dd;
    --enamel-deep: #e9e5dd;
    color: var(--dim);
  }

  :global(.dark) .blank {
    --shine: #343946;
    --metal: #1f222a;
    --deep: #1f222a;
    --shade: #1f222a;
    --enamel: #191b22;
    --enamel-deep: #191b22;
  }

  /* Lit by `use:tilt` on the medal or around it. */
  .glint {
    opacity: var(--tilt-on, 0);
    transform: translate(
      calc(var(--tilt-x, 0) * 70px),
      calc(var(--tilt-y, 0) * 70px)
    );
    transition: opacity 250ms ease-out;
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

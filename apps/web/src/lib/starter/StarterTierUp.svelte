<script lang="ts">
  import { successFeedback } from "#lib/native/haptics.js";
  import { playChime } from "#lib/ui/deck-sound.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { StarterTier } from "./starter-deck";

  let {
    cover,
    tier,
    frame,
    label,
    rank,
    ondone,
  }: {
    cover: string | null;
    tier: StarterTier;
    /** The frame's classes on the cards: its colour, or the platinum foil. */
    frame: string;
    label: string;
    /** V2: what the frame makes of its owner, "Connoisseur". */
    rank: string;
    ondone: () => void;
  } = $props();

  const v2 = isUiV2();
  const TRACE_MS = 800;
  // Long enough to read what the frame is.
  const HOLD_MS = v2 ? 2400 : 1300;

  // The stroke's metal, light to dark to light, as the cards' frames read.
  const METAL: Record<StarterTier, string[]> = {
    bronze: ["#F1BE88", "#9A5B26", "#E3A86C", "#8A4E1E"],
    silver: ["#FFFFFF", "#9AA4B2", "#E6EBF2", "#8C96A5"],
    gold: ["#FFF0A8", "#C98F12", "#FFD65A", "#B07A08"],
    platinum: ["#EEF2F8", "#FFB8E8", "#B8EAFF", "#C9FFB8", "#FFF0B8"],
  };

  // Each half of the frame, from the top's middle down to the bottom's,
  // drawn along the ring's centre line, 6.5px outside the poster.
  const HALVES = [
    "M90 6.5H155.5Q173.5 6.5 173.5 24.5V235.5Q173.5 253.5 155.5 253.5H90",
    "M90 6.5H24.5Q6.5 6.5 6.5 24.5V235.5Q6.5 253.5 24.5 253.5H90",
  ];

  // Thrown up and out from where the two halves meet.
  const SPARKS = Array.from({ length: 14 }, (_, i) => {
    const angle = Math.PI * (1 + i / 13);
    const reach = 45 + ((i * 37) % 45);
    return {
      dx: Math.round(Math.cos(angle) * reach),
      dy: Math.round(Math.sin(angle) * reach * 0.8 + 20),
    };
  });

  $effect(() => {
    if (prefersReducedMotion()) return ondone();
    const closed = setTimeout(() => {
      playChime();
      successFeedback();
    }, TRACE_MS);
    const done = setTimeout(ondone, TRACE_MS + HOLD_MS);
    return () => {
      clearTimeout(closed);
      clearTimeout(done);
    };
  });
</script>

<!-- A spark of light draws the new frame around the lot's last poster. -->
<button
  type="button"
  class="grid h-full w-full {v2
    ? 'content-center justify-items-center'
    : 'place-items-center'}"
  aria-label={v2 ? rank : label}
  onclick={ondone}>
  <span class="relative block {v2 ? 'h-66 w-44 md:h-72 md:w-48' : 'h-60 w-40'}">
    {#if v2}
      <span
        aria-hidden="true"
        class="halo absolute -inset-16 rounded-full"
        style:--metal={METAL[tier][2]}></span>
    {/if}
    <span
      class="poster bg-surface-2 absolute inset-0 overflow-hidden rounded-2xl shadow-xl">
      {#if cover}
        <img src={cover} alt="" class="h-full w-full object-cover" />
      {/if}
      <span aria-hidden="true" class="shine absolute inset-0"></span>
    </span>
    <span aria-hidden="true" class="ring {frame} absolute"></span>
    <svg
      aria-hidden="true"
      class="trace-layer absolute"
      viewBox="0 0 180 260"
      preserveAspectRatio="none">
      <defs>
        <linearGradient id="tier-up-metal" x1="0" y1="0" x2="1" y2="1">
          {#each METAL[tier] as color, i (i)}
            <stop offset={i / (METAL[tier].length - 1)} stop-color={color} />
          {/each}
        </linearGradient>
      </defs>
      {#each HALVES as d (d)}
        <path class="trace" pathLength="100" {d} />
        <path class="head" pathLength="100" {d} />
      {/each}
    </svg>
    {#each SPARKS as spark, i (i)}
      <span
        aria-hidden="true"
        class="spark absolute"
        style:--dx={`${spark.dx}px`}
        style:--dy={`${spark.dy}px`}></span>
    {/each}
    {#if !v2}
      <span
        class="pill timecode absolute -bottom-3 left-1/2 rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wider text-black uppercase {frame}">
        {label}
      </span>
    {/if}
  </span>
  {#if v2}
    <span class="rank relative mt-7 block px-4 text-center">
      <span class="font-display block text-3xl font-extrabold">{rank}</span>
      <span class="text-soft mt-1 block text-balance">
        {m.starter_tier_up_lead({ tier: label.toLowerCase() })}
      </span>
    </span>
  {/if}
</button>

<style>
  .halo {
    background: radial-gradient(
      closest-side,
      color-mix(in srgb, var(--metal) 65%, transparent),
      transparent
    );
    opacity: 0;
    animation: appear 600ms 800ms ease-out forwards;
  }

  .rank {
    opacity: 0;
    animation: rise 420ms 1000ms cubic-bezier(0.2, 0.9, 0.3, 1.2) forwards;
  }

  .trace-layer {
    inset: -10px;
    width: calc(100% + 20px);
    height: calc(100% + 20px);
    overflow: visible;
    animation: fade-out 250ms 850ms forwards;
  }

  .trace {
    fill: none;
    stroke: url(#tier-up-metal);
    stroke-width: 7;
    stroke-linecap: round;
    stroke-dasharray: 100 100;
    stroke-dashoffset: 100;
    animation: draw 800ms cubic-bezier(0.55, 0.1, 0.35, 1) forwards;
  }

  /* The spark at the front of each half. */
  .head {
    fill: none;
    stroke: #fff;
    stroke-width: 9;
    stroke-linecap: round;
    stroke-dasharray: 0.6 200;
    stroke-dashoffset: 0.6;
    filter: drop-shadow(0 0 6px #fff) drop-shadow(0 0 14px #fff);
    animation: run 800ms cubic-bezier(0.55, 0.1, 0.35, 1) forwards;
  }

  /* The drawn stroke hands over to the cards' own frame, foil included. */
  .ring {
    inset: -7px;
    border-radius: 1.375rem;
    padding: 7px;
    mask:
      linear-gradient(#000 0 0) content-box exclude,
      linear-gradient(#000 0 0);
    opacity: 0;
    animation-name: appear, starter-iris;
    animation-duration: 0s, 9s;
    animation-delay: 800ms, 0s;
    animation-timing-function: linear;
    animation-iteration-count: 1, infinite;
    animation-fill-mode: forwards, none;
  }

  .spark {
    left: 50%;
    bottom: -7px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 8px #fff;
    opacity: 0;
    animation: spark 700ms 780ms cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
  }

  .poster {
    animation: pulse 500ms 800ms ease-out;
  }

  .shine {
    background: linear-gradient(
      105deg,
      transparent 35%,
      rgb(255 255 255 / 0.55) 50%,
      transparent 65%
    );
    background-size: 300% 100%;
    background-position: 120% 0;
    mix-blend-mode: overlay;
    animation: sweep 900ms 950ms ease-in-out forwards;
  }

  .pill {
    translate: -50% 0;
    scale: 0;
    animation:
      pop 450ms 1050ms cubic-bezier(0.2, 0.9, 0.3, 1.6) forwards,
      starter-iris 9s linear infinite;
  }

  @keyframes rise {
    from {
      translate: 0 0.75rem;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes draw {
    to {
      stroke-dashoffset: 0;
    }
  }

  @keyframes run {
    92% {
      opacity: 1;
    }
    to {
      opacity: 0;
      stroke-dashoffset: -99.4;
    }
  }

  @keyframes fade-out {
    to {
      opacity: 0;
    }
  }

  @keyframes appear {
    to {
      opacity: 1;
    }
  }

  @keyframes spark {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
      translate: var(--dx) var(--dy);
      scale: 0.3;
    }
  }

  @keyframes pulse {
    40% {
      scale: 1.04;
    }
  }

  @keyframes sweep {
    to {
      background-position: -20% 0;
    }
  }

  @keyframes pop {
    to {
      scale: 1;
    }
  }
</style>

<script lang="ts">
  import { DOMAINS } from "#lib/constants/domains.js";

  const hues = Object.values(DOMAINS)
    .filter((domain) => !domain.comingSoon)
    .map((domain) => domain.accent);

  // More swags than the widest home holds: those that don't fit wrap out of
  // sight, and the others share the whole width.
  const SWAGS = 14;
  const BULBS = [
    { left: 17, top: 9 },
    { left: 50, top: 13 },
    { left: 83, top: 9 },
  ];
  const LIT_EVERY_MS = 25;
</script>

<!-- Hangs in the space under the title rather than adding to it. -->
<div
  class="-mt-3 mb-1 flex h-7 flex-wrap overflow-hidden md:-mt-6 md:mb-4"
  aria-hidden="true"
  data-testid="garland">
  {#each { length: SWAGS } as _, swag (swag)}
    <div class="relative h-7 min-w-21 flex-1 basis-21">
      <svg
        viewBox="0 0 100 28"
        preserveAspectRatio="none"
        class="text-dim absolute inset-0 h-full w-full opacity-60">
        <path
          d="M0 3Q50 23 100 3"
          fill="none"
          stroke="currentColor"
          stroke-width="1.25"
          vector-effect="non-scaling-stroke" />
      </svg>
      {#each BULBS as bulb, i (i)}
        {@const index = swag * BULBS.length + i}
        <span
          class="bulb"
          style:left={`${bulb.left}%`}
          style:top={`${bulb.top}px`}
          style:--hue={hues[index % hues.length]}
          style:animation-delay={`${index * LIT_EVERY_MS}ms`}></span>
      {/each}
    </div>
  {/each}
</div>

<style>
  .bulb {
    position: absolute;
    width: 6px;
    height: 9px;
    margin-left: -3px;
    border-radius: 45% 45% 50% 50%;
    background: var(--hue);
    box-shadow: 0 1px 8px 1px color-mix(in srgb, var(--hue) 65%, transparent);
    animation: bulb-on 200ms ease-out backwards;
  }

  @keyframes bulb-on {
    from {
      background: var(--border);
      box-shadow: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bulb {
      animation: none;
    }
  }
</style>

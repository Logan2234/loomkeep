<script lang="ts">
  import type {
    MessageWorkDto,
    PickReelWorkDto,
  } from "#lib/api/generated/contracts.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import type { PickDomain } from "@loomkeep/shared/contracts";
  import { untrack } from "svelte";

  // The V2's draw: the pile's covers roll by and stop on the one drawn, which
  // stands in the middle.
  let {
    domain,
    work,
    reel,
    rolling = $bindable(false),
  }: {
    domain: PickDomain;
    /** Null while drawing, or with nothing to draw from. */
    work: MessageWorkDto | null;
    /** Other works of the pile. */
    reel: PickReelWorkDto[];
    rolling?: boolean;
  } = $props();

  const reduced = prefersReducedMotion();
  const square = $derived(hasSquareCovers(domain));
  const WIDTH = 92;
  const GAP = 12;
  const STEP = WIDTH + GAP;
  /** On each side of the middle one. */
  const SIDE = 2;
  const TURNS = 14;
  const ROLL_MS = 2200;

  // A strip long enough to roll, its end being the drawn work and two more.
  const strip = $derived.by(() => {
    if (!work) return [];
    const others = reel.length > 0 ? reel : [work];
    const at = (i: number) => others[i % others.length];
    const start = reel.length > 0 && !reduced ? TURNS : SIDE;
    return [
      ...Array.from({ length: start }, (_, i) => at(i)),
      work,
      ...Array.from({ length: SIDE }, (_, i) => at(start + i)),
    ];
  });
  const middle = $derived(strip.length - 1 - SIDE);
  let index = $state(0);

  $effect(() => {
    const target = middle;
    if (!work) {
      index = 0;
      return;
    }

    if (target <= SIDE || untrack(() => reduced)) {
      index = target;
      rolling = false;
      return;
    }

    index = SIDE;
    rolling = true;
    let timer: ReturnType<typeof setTimeout>;
    // Painted at its start once, so that the roll has somewhere to come from.
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        index = target;
        timer = setTimeout(() => (rolling = false), ROLL_MS);
      }),
    );
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  });
</script>

<div
  class="reel relative overflow-hidden"
  style:height={`${(square ? WIDTH : WIDTH * 1.5) + 16}px`}
  aria-hidden="true">
  {#if work}
    <div
      class="absolute top-2 left-1/2 flex"
      style:gap={`${GAP}px`}
      style:transform={`translateX(${-index * STEP - WIDTH / 2}px)`}
      style:transition={rolling && index === middle
        ? `transform ${ROLL_MS}ms cubic-bezier(0.12, 0.72, 0.12, 1)`
        : "none"}>
      {#each strip as item, i (i)}
        {@const off = Math.abs(i - middle)}
        <span
          class="shrink-0 overflow-hidden rounded-[10px] transition-[scale,opacity,box-shadow] duration-300 motion-reduce:transition-none
            {rolling
            ? 'opacity-90'
            : off === 0
              ? 'shadow-[0_0_0_3px_var(--btn),0_10px_30px_rgb(0_0_0/0.45)]'
              : off === 1
                ? 'scale-[0.88] opacity-50'
                : 'scale-[0.78] opacity-25'}"
          style:width={`${WIDTH}px`}>
          <Poster
            src={item.imageUrl}
            title={item.title}
            alt=""
            caption={false}
            {square} />
        </span>
      {/each}
    </div>
  {:else}
    <div class="absolute top-2 left-1/2 -translate-x-1/2">
      <span
        class="skeleton block rounded-[10px]"
        style:width={`${WIDTH}px`}
        style:height={`${square ? WIDTH : WIDTH * 1.5}px`}></span>
    </div>
  {/if}
</div>

<style>
  .reel {
    mask-image: linear-gradient(
      to right,
      transparent,
      #000 18%,
      #000 82%,
      transparent
    );
  }
</style>

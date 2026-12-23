<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { ratingWord } from "#lib/reviews/rating-words.js";
  import { formatRating } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import {
    RATING_MAX,
    RATING_MIN,
    RATING_STEP,
  } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";
  import { fly } from "svelte/transition";
  import { barHeight, barHeat, ratingAt } from "./rating-wave";

  // The V2's rating control: one bar per half point, rising under the pointer
  // like a wave. What the pointer is over shows without being saved; letting
  // go, or a key, commits it.
  let {
    value = null,
    onChange,
    compact = false,
    aside,
  }: {
    value?: number | null;
    onChange: (value: number | null) => void;
    /** Narrow column: a smaller figure and shorter bars. */
    compact?: boolean;
    /** At the end of the first line, after "Clear". */
    aside?: Snippet;
  } = $props();

  const BARS = (RATING_MAX - RATING_MIN) / RATING_STEP;
  const UNSET_POSITION = 5;
  const RIPPLE_MS = 700;
  const reduced = prefersReducedMotion();

  const height = $derived(compact ? 52 : 64);

  let hovered = $state<number | null>(null);
  const shown = $derived(hovered ?? value);
  const word = $derived(shown === null ? null : ratingWord(shown));

  let track = $state<HTMLElement>();
  let bars = $state<HTMLElement[]>([]);
  let figure = $state<HTMLElement>();
  let dragging = false;

  // The wave's crest follows the rating on a spring, outside Svelte's state:
  // twenty bars redrawn every frame of a movement.
  let crest = 0;
  let speed = 0;
  let rippleAt = -Infinity;
  let frame = 0;

  function draw(now: number) {
    const ripple = reduced ? Infinity : (now - rippleAt) / RIPPLE_MS;
    const unset = shown === null;
    bars.forEach((bar, i) => {
      if (!bar) return;
      const part = barHeight(i, BARS, {
        crest: crest / RATING_STEP,
        unset,
        hovered: hovered !== null,
        ripple,
      });
      bar.style.height = `${part * height}px`;
      const lit = unset ? 0 : Math.min(1, Math.max(0, crest / RATING_STEP - i));
      bar.style.setProperty("--lit", `${lit * 100}%`);
    });
    return ripple;
  }

  function step(now: number) {
    const goal = shown ?? 0;
    if (reduced) {
      crest = goal;
      speed = 0;
    } else {
      speed = (speed + (goal - crest) * 0.16) * 0.72;
      crest += speed;
    }
    const ripple = draw(now);
    const moving = Math.abs(goal - crest) > 0.002 || Math.abs(speed) > 0.002;
    frame = moving || ripple < 1.3 ? requestAnimationFrame(step) : 0;
  }

  $effect(() => {
    void shown;
    void height;
    if (!frame) frame = requestAnimationFrame(step);
  });
  $effect(() => () => cancelAnimationFrame(frame));

  function commit(next: number) {
    rippleAt = performance.now();
    if (!frame) frame = requestAnimationFrame(step);
    if (!reduced) {
      figure?.animate?.(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.14)" },
          { transform: "scale(1)" },
        ],
        { duration: 320, easing: "cubic-bezier(.3,1.4,.5,1)" },
      );
      if (next === RATING_MAX) burst();
    }
    onChange(next);
  }

  /** A full mark throws sparks off the last bar. */
  function burst() {
    const box = track;
    if (!box?.animate) return;
    for (let i = 0; i < 18; i++) {
      const spark = document.createElement("span");
      spark.className = "rating-spark";
      box.append(spark);
      const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
      const reach = 36 + Math.random() * 52;
      spark.animate(
        [
          { transform: "scale(1)", opacity: 1 },
          {
            transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach - 14}px) scale(0.2)`,
            opacity: 0,
          },
        ],
        {
          duration: 650 + Math.random() * 300,
          easing: "cubic-bezier(.15,.7,.3,1)",
        },
      ).onfinish = () => spark.remove();
    }
  }

  function under(e: PointerEvent): number {
    const box = track!.getBoundingClientRect();
    return ratingAt(e.clientX - box.left, box.width);
  }

  function onpointerdown(e: PointerEvent) {
    dragging = true;
    track?.setPointerCapture?.(e.pointerId);
    hovered = under(e);
  }

  function onpointermove(e: PointerEvent) {
    if (e.pointerType === "mouse" || dragging) hovered = under(e);
  }

  function onpointerup(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    const picked = under(e);
    hovered = e.pointerType === "mouse" ? picked : null;
    commit(picked);
  }

  function release() {
    dragging = false;
    hovered = null;
  }

  function onkeydown(e: KeyboardEvent) {
    const from = value ?? UNSET_POSITION;
    // The first arrow on an unrated work lands on the middle.
    const by = value === null ? 0 : RATING_STEP;
    const next = {
      ArrowRight: from + by,
      ArrowUp: from + by,
      ArrowLeft: from - by,
      ArrowDown: from - by,
      PageUp: from + by * 2,
      PageDown: from - by * 2,
      Home: RATING_MIN,
      End: RATING_MAX,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    commit(Math.min(RATING_MAX, Math.max(RATING_MIN, next)));
  }
</script>

<div>
  <div class="flex items-center gap-2.5 {compact ? 'min-h-9' : 'min-h-11'}">
    <span class="flex min-w-0 flex-1 items-baseline gap-2.5" aria-hidden="true">
      {#if shown === null}
        <span class={compact ? "text-dim" : "font-semibold"}>
          {compact ? m.reviews_unrated_yet() : m.reviews_your_rating()}
        </span>
      {:else}
        <span
          bind:this={figure}
          class="font-display inline-block leading-none font-extrabold tracking-tight {compact
            ? 'text-3xl'
            : 'text-5xl'}">
          {formatRating(shown)}
        </span>
        {#key word}
          <span
            class="text-soft inline-block truncate font-semibold"
            in:fly={{ y: reduced ? 0 : 9, duration: reduced ? 0 : 180 }}>
            {word}
          </span>
        {/key}
      {/if}
    </span>
    {#if value !== null}
      <button
        type="button"
        class="btn-text text-dim"
        aria-label={m.reviews_rating_clear()}
        onclick={() => onChange(null)}>
        {m.reviews_rating_clear_short()}
      </button>
    {/if}
    {@render aside?.()}
  </div>

  <div
    bind:this={track}
    role="slider"
    tabindex="0"
    aria-label={m.reviews_rating_out_of_ten()}
    aria-valuemin={RATING_MIN}
    aria-valuemax={RATING_MAX}
    aria-valuenow={value ?? RATING_MIN}
    aria-valuetext={value === null
      ? m.reviews_rating_unrated()
      : m.reviews_rating_value_word({
          rating: formatRating(value),
          word: ratingWord(value),
        })}
    class="relative flex cursor-pointer touch-pan-y items-end rounded-xl select-none"
    style:height="{height + 6}px"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointerleave={() => !dragging && release()}
    onpointercancel={release}
    {onkeydown}>
    {#each { length: BARS } as _, i (i)}
      <span class="flex h-full flex-1 items-end justify-center">
        <span
          bind:this={bars[i]}
          class="rating-bar"
          style:--heat={barHeat((i + 1) / BARS)}></span>
      </span>
    {/each}
  </div>
</div>

<style>
  .rating-bar {
    display: block;
    width: 56%;
    max-width: 12px;
    height: 20%;
    border-radius: 8px;
    background: color-mix(in srgb, var(--heat) var(--lit, 0%), var(--rail));
  }

  :global(.rating-spark) {
    position: absolute;
    right: 8px;
    bottom: 50%;
    z-index: 3;
    width: 7px;
    height: 7px;
    border-radius: 4px;
    background: var(--btn);
    pointer-events: none;
  }
</style>

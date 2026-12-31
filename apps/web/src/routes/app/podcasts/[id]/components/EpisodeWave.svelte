<script lang="ts">
  import type { PodcastProgressDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRuntime,
    joinMeta,
  } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { barHeights } from "./podcast-progress";

  // A show's latest episodes as a sound wave, one bar each: a show has no end,
  // so no share of it to fill. Pointing at a bar, or the arrows, names it.
  let {
    wave,
    hasEarlier,
    tracked,
    done,
    isHeard,
    justHeard,
    onOpen,
  }: {
    wave: PodcastProgressDto["wave"];
    /** Episodes came out before these: the wave fades in from the left. */
    hasEarlier: boolean;
    tracked: boolean;
    done: boolean;
    isHeard: (episodeId: string, heard: boolean) => boolean;
    justHeard: string | null;
    onOpen: (episodeId: string) => void;
  } = $props();

  /** More would be too thin to touch on a phone. */
  const BARS_ON_PHONE = 50;
  const BAR_ROOM_PX = 14;

  const episodes = $derived(layout.compact ? wave.slice(-BARS_ON_PHONE) : wave);
  const fades = $derived(hasEarlier || episodes.length < wave.length);
  const timed = $derived(episodes.some((episode) => episode.durationSec));
  const heights = $derived(barHeights(episodes));
  const heard = $derived(
    episodes.map((episode) => isHeard(episode.id, episode.heard)),
  );

  const animated = !prefersReducedMotion();

  let pointed = $state<string | null>(null);
  const at = $derived(episodes.findIndex((episode) => episode.id === pointed));
  const caption = $derived(at < 0 ? null : captionOf(at));

  function captionOf(index: number): string {
    const { title, publishedAt, durationSec, waiting } = episodes[index];
    return joinMeta(
      title,
      formatDate(publishedAt, DATE_MEDIUM_OPTIONS),
      durationSec && durationSec >= 60 ? formatRuntime(durationSec / 60) : null,
      heard[index]
        ? m.podcast_wave_heard()
        : waiting
          ? m.podcast_wave_waiting()
          : null,
    );
  }

  function pointAt(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const index = Math.floor(share * episodes.length);
    pointed =
      episodes[Math.min(episodes.length - 1, Math.max(0, index))]?.id ?? null;
  }

  // Many bars change at once: the light runs along them.
  let sweeping = $state(false);
  let litBefore: number | null = null;
  $effect.pre(() => {
    const lit = heard.filter(Boolean).length;
    if (litBefore !== null && Math.abs(lit - litBefore) > 1) {
      sweeping = true;
      setTimeout(() => (sweeping = false), 700);
    }
    litBefore = lit;
  });
</script>

<div>
  <!-- The slider inside is the keyboard's way in. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="wave relative flex h-23 touch-pan-y items-center rounded-lg md:h-31"
    class:fades
    class:done
    class:sweeping
    class:animated
    style:max-width="{episodes.length * BAR_ROOM_PX}px"
    onpointerdown={pointAt}
    onpointermove={pointAt}>
    <input
      type="range"
      class="absolute inset-0 h-full w-full opacity-0"
      min="0"
      max={episodes.length - 1}
      step="1"
      value={at < 0 ? episodes.length - 1 : at}
      aria-label={m.podcast_wave_label()}
      aria-valuetext={captionOf(at < 0 ? episodes.length - 1 : at)}
      oninput={(e) => (pointed = episodes[+e.currentTarget.value].id)} />
    {#each episodes as episode, i (episode.id)}
      <span
        class="slot"
        class:at={i === at}
        style:--i={i / episodes.length}
        aria-hidden="true">
        <span
          class="bar"
          class:heard={heard[i]}
          class:waiting={!heard[i] && episode.waiting}
          class:hit={justHeard === episode.id}
          style:height="{heights[i] * 88}%"></span>
      </span>
    {/each}
  </div>
  <div class="mt-1 flex min-h-11 items-center gap-3 text-sm">
    <p class="text-dim line-clamp-2 min-w-0" aria-hidden={!!caption}>
      {caption ??
        (timed ? m.podcast_wave_hint() : m.podcast_wave_hint_untimed())}
    </p>
    {#if tracked && pointed && at >= 0}
      <button
        type="button"
        class="link-accent min-h-11 shrink-0 max-md:ml-auto"
        onclick={() => onOpen(episodes[at].id)}>
        {m.podcast_wave_open()}
      </button>
    {/if}
  </div>
</div>

<style>
  .wave {
    cursor: pointer;
  }

  .wave input {
    pointer-events: none;
  }

  .wave:has(:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }

  .fades {
    mask-image: linear-gradient(to right, transparent, #000 16%);
  }

  .slot {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    height: 100%;
    padding-inline: 1px;
  }

  .animated .slot {
    transition: transform 150ms ease-out;
    animation: rise 300ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
    animation-delay: calc(var(--i) * 180ms);
  }

  .slot.at {
    transform: scaleY(1.12);
  }

  .bar {
    width: 100%;
    min-width: 2px;
    border-radius: 999px;

    /* Out before the viewer followed the show, or not theirs to hear. */
    background: color-mix(in srgb, var(--field) 50%, var(--bg));
    transition: background-color 250ms ease-out;
  }

  .bar.waiting {
    background: var(--soft);
  }

  .bar.heard {
    background: var(--btn);
  }

  .done .bar.heard {
    background: var(--success);
  }

  .slot.at .bar {
    filter: brightness(1.2);
  }

  .animated.sweeping .bar {
    transition-delay: calc(var(--i) * 400ms);
  }

  .animated .bar.hit {
    animation: hit 420ms cubic-bezier(0.2, 0.9, 0.3, 1);
  }

  @keyframes rise {
    from {
      transform: scaleY(0.08);
    }
  }

  @keyframes hit {
    0% {
      transform: scaleY(0.5);
    }

    50% {
      transform: scaleY(1.3);
    }
  }
</style>

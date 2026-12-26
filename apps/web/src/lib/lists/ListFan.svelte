<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";

  // A list as a hand of covers, its first work in front. Goes inside a
  // `group`: the hand opens a little under the pointer.
  let {
    covers,
    large = false,
    card,
  }: {
    covers: (string | null)[];
    /** At the top of the list's own page. */
    large?: boolean;
    /** The width of a cover, where the usual one doesn't fit. */
    card?: string;
  } = $props();

  const SHOWN = 4;
  const shown = $derived(covers.filter((url) => url !== null).slice(0, SHOWN));
</script>

<span
  class="fan relative isolate block"
  class:large
  style:--count={Math.max(1, shown.length)}
  style:--card={card}
  aria-hidden="true">
  {#each shown as url, i (`${i}:${url}`)}
    <span
      class="card absolute bottom-0 left-0"
      style:--i={i}
      style:z-index={SHOWN - i}
      style:filter={`brightness(${1 - i * 0.17})`}>
      <!-- Its own shape: a list mixes posters and square album covers. -->
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        draggable="false"
        class="bg-surface-2 block max-h-[calc(var(--card)*1.5)] w-full rounded-[10px] object-cover shadow-lg shadow-black/40" />
    </span>
  {:else}
    <span
      class="card bg-surface text-dim absolute bottom-0 left-0 grid aspect-2/3 place-items-center rounded-[10px]"
      style:--i={0}>
      <Icon name="list" class="h-8 w-8" />
    </span>
  {/each}
</span>

<style>
  .fan {
    --card: 6.25rem;
    --step: 0.5;
    --turn: 3deg;

    height: calc(var(--card) * 1.5 + 0.625rem);
    width: calc(var(--card) * (1 + var(--step) * (var(--count) - 1)));
  }

  @media (width >= 48rem) {
    .fan {
      --card: 7.25rem;
    }

    .large {
      --card: 9.5rem;
    }
  }

  .card {
    width: var(--card);
    transform: translateX(calc(var(--card) * var(--step) * var(--i)))
      rotate(calc((var(--i) - (var(--count) - 1) / 2) * var(--turn)))
      scale(calc(1 - var(--i) * 0.07));
    transform-origin: 50% 100%;
    transition: transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @media (hover: hover) {
    :global(.group:hover) .fan:not(.large) .card {
      --turn: 4.5deg;
      --step: 0.54;
    }
  }

  :global(.group:focus-visible) .fan:not(.large) .card {
    --turn: 4.5deg;
    --step: 0.54;
  }

  @media (prefers-reduced-motion: reduce) {
    .card {
      transition: none;
    }
  }

  :global(.a11y-reduce-motion) .card {
    transition: none;
  }
</style>

<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { barHeat } from "#lib/reviews/rating-wave.js";
  import { formatRating } from "#lib/ui/format.js";
  import { RATING_MAX } from "@loomkeep/shared/contracts";
  import { ratingSpread } from "../rating-spread";

  // How often each rating was given. A bar keeps the reviews that have it.
  let {
    ratings,
    picked,
    onPick,
  }: {
    ratings: number[];
    picked: number | null;
    onPick: (rating: number | null) => void;
  } = $props();

  const bars = $derived(ratingSpread(ratings));
  const most = $derived(Math.max(1, ...bars.map((bar) => bar.count)));
</script>

<div role="group" aria-label={m.reviews_distribution_label()}>
  <div class="flex h-21">
    {#each bars as { rating, count } (rating)}
      {@const label = m.reviews_distribution_bar({
        count,
        rating: formatRating(rating),
      })}
      <button
        type="button"
        class="bar flex flex-1 items-end px-0.5 outline-offset-2 disabled:cursor-default"
        class:faded={picked !== null && picked !== rating}
        aria-pressed={picked === rating}
        aria-label={label}
        title={label}
        disabled={count === 0}
        onclick={() => onPick(picked === rating ? null : rating)}>
        <span
          class="block w-full rounded-[5px]"
          style:--heat={barHeat(rating / RATING_MAX)}
          style:height={count === 0
            ? "4px"
            : `${Math.max(7, (count / most) * 100)}%`}
          class:empty={count === 0}></span>
      </button>
    {/each}
  </div>
  <div
    class="text-dim mt-1.5 flex justify-between px-0.5 text-xs"
    aria-hidden="true">
    <span>{formatRating(0)}</span>
    <span>{formatRating(RATING_MAX / 2)}</span>
    <span>{formatRating(RATING_MAX)}</span>
  </div>
</div>

<style>
  .bar > span {
    background: var(--heat);
    transition:
      height 350ms cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 150ms ease-out,
      filter 150ms ease-out;
  }

  .bar > .empty {
    background: var(--surface-2);
  }

  .faded > span {
    opacity: 0.35;
  }

  @media (hover: hover) {
    .bar:enabled:hover > span {
      opacity: 1;
      filter: brightness(1.2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar > span {
      transition: none;
    }
  }
</style>

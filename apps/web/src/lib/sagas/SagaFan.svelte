<script lang="ts">
  // A saga as a hand of posters: spread a little more while its row is hovered,
  // with the work being pointed at pulled out in front of the others.
  import { SAGA_FAN_SIZE, fanWindow, type SagaMemberView } from "./saga.js";
  import Poster from "#lib/work/Poster.svelte";
  import PosterGlow from "#lib/work/PosterGlow.svelte";

  let {
    members,
    focusId,
    pointedId = null,
  }: {
    members: SagaMemberView[];
    /** The work the row leads to: in front until another one is pointed at. */
    focusId: string;
    pointedId?: string | null;
  } = $props();

  const front = $derived(pointedId ?? focusId);
  const cards = $derived(fanWindow(members, focusId, pointedId));
  const frontIndex = $derived(cards.findIndex((x) => x.id === front));
</script>

<div
  class="saga-fan relative isolate"
  style:--cards={SAGA_FAN_SIZE}
  aria-hidden="true">
  {#each cards as member, i (member.id)}
    {@const inFront = i === frontIndex}
    <div
      class="saga-card absolute bottom-0 left-1/2"
      class:in-front={inFront}
      style:z-index={20 - Math.abs(i - frontIndex)}
      style:--offset={i - (cards.length - 1) / 2}>
      {#if inFront}<PosterGlow src={member.coverUrl} />{/if}
      <div
        class="overflow-hidden rounded-[10px] shadow-lg shadow-black/40 transition-[filter] duration-200 {inFront
          ? ''
          : member.seen
            ? 'brightness-50 saturate-50'
            : 'brightness-75'}">
        <Poster
          src={member.coverUrl}
          title={member.title}
          alt=""
          caption={false} />
      </div>
    </div>
  {/each}
</div>

<style>
  .saga-fan {
    --card: 3.5rem;
    --step: 0.6rem;
    --turn: 3deg;

    height: calc(var(--card) * 1.5 + 0.75rem);
    width: calc(var(--card) + (var(--cards) - 1) * 0.85rem);
  }

  @media (width >= 48rem) {
    .saga-fan {
      --card: 6rem;
      --step: 1.5rem;
      --turn: 3.5deg;

      width: calc(var(--card) + (var(--cards) - 1) * 2rem);
    }
  }

  .saga-card {
    width: var(--card);
    transform: translateX(calc(-50% + var(--offset) * var(--step)))
      rotate(calc(var(--offset) * var(--turn)));
    transform-origin: 50% 110%;
    transition: transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  :global(.group:focus-within) .saga-card {
    --step: 0.8rem;
    --turn: 5deg;
  }

  @media (hover: hover) {
    :global(.group:hover) .saga-card {
      --step: 0.8rem;
      --turn: 5deg;
    }
  }

  @media (width >= 48rem) {
    :global(.group:focus-within) .saga-card,
    :global(.group:hover) .saga-card {
      --step: 2rem;
      --turn: 5.5deg;
    }
  }

  .saga-card.in-front {
    transform: translateX(calc(-50% + var(--offset) * var(--step)))
      translateY(-0.4rem) rotate(calc(var(--offset) * var(--turn) * 0.4));
  }

  @media (prefers-reduced-motion: reduce) {
    .saga-card {
      transition: none;
    }
  }

  :global(.a11y-reduce-motion) .saga-card {
    transition: none;
  }
</style>

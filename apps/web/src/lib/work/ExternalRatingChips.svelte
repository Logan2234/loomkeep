<script lang="ts">
  import type { RatingDto } from "#lib/api/generated/contracts.js";
  import {
    RATING_SOURCE_BRANDS,
    RATING_SOURCE_STYLES,
  } from "#lib/work/provider-brands.js";
  import { chipScore } from "#lib/work/chip-score.js";
  import { joinMeta } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import ProviderMark from "./ProviderMark.svelte";
  let {
    ratings,
  }: {
    ratings: RatingDto[];
  } = $props();
</script>

{#each ratings as rating (rating.source)}
  {@const score = chipScore(rating.score)}
  {@const brand = RATING_SOURCE_BRANDS[rating.source]}
  <svelte:element
    this={rating.url ? "a" : "span"}
    href={rating.url}
    target={rating.url ? "_blank" : undefined}
    rel={rating.url ? "noopener noreferrer" : undefined}
    class="stage-chip"
    title={joinMeta(
      rating.source,
      score.votes && m.media_episode_votes({ count: score.votes }),
    )}>
    {#if brand === "tmdb"}
      <ProviderMark {brand} class="h-4 w-auto" />
    {:else}
      <span
        class="rounded-[4px] px-1.5 text-xs leading-5 font-extrabold {RATING_SOURCE_STYLES[
          rating.source
        ] ?? 'bg-white/20 text-white'}">
        {rating.source}
      </span>
    {/if}
    <span>
      {score.value}
      {#if score.outOf}
        <span class="font-normal opacity-75">
          {m.work_score_out_of({ max: score.outOf })}
        </span>
      {/if}
    </span>
  </svelte:element>
{/each}

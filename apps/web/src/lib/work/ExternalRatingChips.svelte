<script lang="ts">
  import type { RatingDto } from "#lib/api/generated/contracts.js";
  import {
    RATING_SOURCE_BRANDS,
    RATING_SOURCE_STYLES,
  } from "#lib/work/provider-brands.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { chipScore } from "#lib/work/chip-score.js";
  import { joinMeta } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import ProviderMark from "./ProviderMark.svelte";
  let {
    ratings,
    overlay = false,
  }: {
    ratings: RatingDto[];
    overlay?: boolean;
  } = $props();

  const v2 = isUiV2();
</script>

{#each ratings as rating (rating.source)}
  {#if v2}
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
  {:else}
    <svelte:element
      this={rating.url ? "a" : "span"}
      href={rating.url}
      target={rating.url ? "_blank" : undefined}
      rel={rating.url ? "noopener noreferrer" : undefined}
      class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold {RATING_SOURCE_STYLES[
        rating.source
      ] ??
        (overlay
          ? 'bg-white/15 text-white'
          : 'bg-surface-2 text-fg')} {rating.url
        ? 'transition-opacity hover:opacity-80'
        : ''}">
      {#if RATING_SOURCE_BRANDS[rating.source]}<ProviderMark
          brand={RATING_SOURCE_BRANDS[rating.source]}
          mono={rating.source !== "Open Library"}
          decorative
          class="h-3.5 w-3.5 shrink-0" />{/if}
      <span>{rating.source}</span><span class="tabular-nums opacity-90">
        {rating.score}
      </span>
    </svelte:element>
  {/if}
{/each}

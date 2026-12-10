<script lang="ts">
  import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
  import { creatorPeek } from "#lib/creators/peek/peek.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade, slide } from "svelte/transition";
  import CreatorAvatar from "./CreatorAvatar.svelte";
  import {
    creatorDomain,
    creatorHitHref,
    creatorHitLine,
  } from "./creator-search";

  // The search's people, studios and franchises: a row above the works,
  // scrolling sideways on a phone.
  let {
    hits,
    title,
    onopen,
  }: {
    hits: CreatorSearchHitDto[];
    title: string;
    onopen?: (hit: CreatorSearchHitDto) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const domains = $derived([...new Set(hits.map(creatorDomain))]);
</script>

<section
  aria-labelledby="creator-row-title"
  class="mb-7"
  transition:slide={{ duration: reduced ? 0 : 220 }}>
  <header class="flex items-center gap-2 px-2 pb-2">
    <h2 id="creator-row-title" class="font-display font-bold">{title}</h2>
    <span class="flex gap-1" aria-hidden="true">
      {#each domains as domain (domain)}
        <span
          class="h-2 w-2 rounded-full"
          style:background={DOMAINS[domain].accent}></span>
      {/each}
    </span>
    {#if isFeatureNew("creator-search")}<NewBadge />{/if}
  </header>

  <ul
    class="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] md:gap-1.5 md:overflow-visible md:px-0">
    {#each hits as hit (`${hit.source}:${hit.kind}:${hit.id}`)}
      {@const href = creatorHitHref(hit)}
      <li
        class="w-[78%] shrink-0 snap-start md:w-auto"
        in:fade={{ duration: reduced ? 0 : 180 }}>
        {#if hit.kind === "FRANCHISE"}
          <a {href} class="creator-card" onclick={() => onopen?.(hit)}>
            {@render content(hit)}
          </a>
        {:else}
          <a
            {href}
            class="creator-card"
            use:creatorPeek={{
              ref: hit,
              studio: hit.kind === "STUDIO" ? "COMPANY" : undefined,
              photoUrl: hit.kind === "PERSON" ? hit.imageUrl : null,
            }}
            onclick={() => onopen?.(hit)}>
            {@render content(hit)}
          </a>
        {/if}
      </li>
    {/each}
  </ul>
</section>

{#snippet content(hit: CreatorSearchHitDto)}
  <CreatorAvatar {hit} />
  <span class="min-w-0">
    <span class="block truncate font-semibold">{hit.name}</span>
    <span class="text-dim flex items-center gap-1.5 text-xs">
      <span
        class="h-1.5 w-1.5 shrink-0 rounded-full"
        aria-hidden="true"
        style:background={DOMAINS[creatorDomain(hit)].accent}></span>
      <span class="truncate">{creatorHitLine(hit)}</span>
    </span>
  </span>
{/snippet}

<style>
  .creator-card {
    display: grid;
    grid-template-columns: 3rem minmax(0, 1fr);
    align-items: center;
    gap: 0.75rem;
    border: 1px solid transparent;
    border-radius: 0.75rem;
    padding: 0.5rem;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease;
  }

  .creator-card:hover {
    background: var(--surface-2);
  }

  .creator-card:focus-visible {
    outline-offset: -2px;
  }

  /* On a phone the cards are a sideways strip, each a tile of its own. */
  @media (max-width: 767px) {
    .creator-card {
      border-color: var(--border);
      background: var(--surface);
    }
  }
</style>

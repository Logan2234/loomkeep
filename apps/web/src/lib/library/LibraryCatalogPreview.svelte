<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import type { SavedViewDomain } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";

  // No local match: a live catalogue preview instead of only a link out to
  // /search. `count`, reported by the panel, decides whether we're still
  // waiting, have suggestions, or truly found nothing.
  let {
    domain,
    noun,
    query,
    preview,
    count = $bindable(),
  }: {
    domain: SavedViewDomain;
    noun: string;
    query: string;
    preview?: Snippet<[string, (count: number) => void]>;
    count: number | null;
  } = $props();

  const catalog = $derived(
    `/app/search?query=${encodeURIComponent(query)}&type=${domain}`,
  );
</script>

{#if preview}
  {#if count === 0}
    <EmptyState art="search" title={m.library_nowhere_title({ query })}>
      <p class="max-w-[44ch] leading-relaxed text-balance">
        {m.library_nowhere_body()}
      </p>
      <a
        href={`/app/search?query=${encodeURIComponent(query)}`}
        class="btn btn-primary mt-5">
        {m.library_nowhere_search()}
      </a>
    </EmptyState>
  {:else if count !== null}
    <div class="mb-4.5 flex items-end gap-5 max-md:pt-2">
      <div class="min-w-0 flex-1">
        <h2 class="font-display text-xl font-bold">
          {m.library_catalog_title()}
        </h2>
        <p class="text-soft mt-1">{m.library_catalog_lead()}</p>
      </div>
      <a href={catalog} class="link-accent shrink-0 max-md:hidden">
        {m.library_catalog_all()}
      </a>
    </div>
  {/if}
  <div style="--tile-min: 9rem">
    {@render preview(query, (n) => (count = n))}
  </div>
  {#if count !== null && count > 0}
    <div class="mt-6 text-center md:hidden">
      <a href={catalog} class="btn btn-ghost">{m.library_catalog_all()}</a>
    </div>
  {/if}
{:else}
  <p class="text-dim py-10 text-center text-sm">
    {m.library_empty_search({ noun, query })}
  </p>
{/if}

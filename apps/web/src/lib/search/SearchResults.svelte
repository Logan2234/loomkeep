<script lang="ts">
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import type { Snippet } from "svelte";
  import ResultTiles, { type ResultTile } from "./ResultTiles.svelte";

  // What a domain's search panel shows, from the first letter to the last
  // page.
  let {
    filter,
    query,
    found,
    works,
    onadd,
    square = false,
    loadingMore = false,
    empty,
    hint,
    after,
  }: {
    /** What's searched for, once debounced. */
    filter: string;
    query: { loading: boolean; error: string | null };
    /** The catalogue answered with something, whether or not it's listed. */
    found: boolean;
    works: ResultTile[];
    onadd: (index: number) => void;
    square?: boolean;
    loadingMore?: boolean;
    /** Said when nothing matches; left out where the host says it. */
    empty?: string;
    /** Said before anything is typed. */
    hint?: string;
    /** Below the results: the next page, a source's credit… */
    after?: Snippet;
  } = $props();
</script>

{#if query.error}
  <Banner variant="error" class="mb-4">{query.error}</Banner>
{/if}

{#if filter && query.loading}
  <ResultTiles works={[]} onadd={() => {}} loading={14} {square} />
{:else if found}
  <ResultTiles {works} {onadd} loading={loadingMore ? 7 : 0} {square} />
  {@render after?.()}
{:else if filter && empty}
  <EmptyState art="search" title={empty} />
{:else if !filter && hint}
  <EmptyState art="search">{hint}</EmptyState>
{/if}

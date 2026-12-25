<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import type { ComponentProps, Snippet } from "svelte";
  import ResultTiles from "./ResultTiles.svelte";
  import SearchCards from "./SearchCards.svelte";
  import SearchCardSkeleton from "./SearchCardSkeleton.svelte";

  // What a domain's search panel shows, from the first letter to the last
  // page: tiles on the V2, cards on the V1.
  let {
    filter,
    query,
    found,
    works,
    square = false,
    loadingMore = false,
    empty,
    hint,
    after,
    ...cards
  }: Omit<ComponentProps<typeof SearchCards>, "square"> & {
    /** What's searched for, once debounced. */
    filter: string;
    query: { loading: boolean; error: string | null };
    /** The catalogue answered with something, whether or not it's listed. */
    found: boolean;
    square?: boolean;
    loadingMore?: boolean;
    /** Said when nothing matches; left out where the host says it. */
    empty?: string;
    /** Said before anything is typed. */
    hint?: string;
    /** Below the results: the next page, a source's credit… */
    after?: Snippet;
  } = $props();

  const v2 = isUiV2();
</script>

{#if query.error}
  <Banner variant="error" class="mb-4">{query.error}</Banner>
{/if}

{#if filter && query.loading}
  {#if v2}
    <ResultTiles works={[]} onadd={() => {}} loading={14} {square} />
  {:else}
    <SearchCardSkeleton count={10} {square} />
  {/if}
{:else if found}
  {#if v2}
    <ResultTiles
      {works}
      onadd={cards.onadd}
      loading={loadingMore ? 7 : 0}
      {square} />
    {@render after?.()}
  {:else}
    <SearchCards {works} {square} {...cards} />
    {@render after?.()}
    {#if loadingMore}
      <SearchCardSkeleton count={5} />
    {/if}
  {/if}
{:else if filter && empty}
  <EmptyState art="search" title={empty} />
{:else if !filter && hint}
  <EmptyState art="search">{hint}</EmptyState>
{/if}

<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { PodcastSummaryDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "#lib/search/search-selection.svelte.js";
  import SearchSelectMark from "./SearchSelectMark.svelte";
  import ResultTiles, { type ResultTile } from "./ResultTiles.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    fetchAllPages,
    listPodcasts,
    searchPodcasts,
    upsertPodcastEntry,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { m } from "#lib/paraglide/messages.js";
  import { SvelteMap } from "svelte/reactivity";

  // The search query is owned by the page and shared across domain panels.
  // `limit` caps the rendered results and switches to compact embedded mode
  // (no own empty-state copy — the host renders it) for the library-page
  // preview use; `onResults` reports the raw result count to that host.
  let {
    query,
    limit,
    onResults,
    onSettled,
  }: {
    query: string;
    limit?: number;
    onResults?: (count: number) => void;
    /** Once the search answered: how many results it found. */
    onSettled?: (count: number) => void;
  } = $props();

  // `query` (raw) drives the input; `queryFilter` (debounced) drives the
  // fetch — same split as LibraryBrowser/MediaSearchPanel. A key-based query
  // already discards a stale in-flight response on its own once the key
  // moves on, so there's no manual staleness guard to maintain here.
  let queryFilter = $state("");
  const debouncedQueryFilter = debounce(() => {
    queryFilter = query.trim();
  }, SEARCH_DEBOUNCE_MS);

  $effect(() => {
    if (!query.trim()) {
      debouncedQueryFilter.cancel();
      queryFilter = "";
      return;
    }
    debouncedQueryFilter.call();
    return () => debouncedQueryFilter.cancel();
  });

  const searchQuery = createApiQuery(() => ({
    key: keys.podcasts.search(queryFilter),
    fetch: () => searchPodcasts(queryFilter).then((r) => r.results),
    enabled: !!queryFilter,
  }));
  const results = $derived(searchQuery.data ?? []);
  const shown = $derived(limit ? results.slice(0, limit) : results);
  const searched = $derived(!!queryFilter);

  $effect(() => {
    onResults?.(results.length);
  });

  $effect(() => {
    if (queryFilter && !searchQuery.loading) onSettled?.(results.length);
  });

  // Podcasts already in the library, keyed by source id → their entry, so a
  // search result can be flagged (and jumped to) instead of re-added.
  const trackedQuery = createApiQuery(() => ({
    key: keys.podcasts.tracked(),
    fetch: () => fetchAllPages((page) => listPodcasts({ page })),
  }));
  // A failed library load only costs the "already added" flag; ignore it
  // rather than surfacing an error for a secondary, non-essential lookup.
  const tracked = $derived(
    new SvelteMap(
      (trackedQuery.data ?? []).map((e) => [e.podcast.sourceId, e]),
    ),
  );

  const addMut = createApiMutation(() => ({
    mutate: (podcast: PodcastSummaryDto) =>
      upsertPodcastEntry({
        source: podcast.source,
        sourceId: podcast.sourceId,
        status: "TO_LISTEN",
      }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  function addPodcast(podcast: PodcastSummaryDto) {
    addMut.mutate(podcast);
  }

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();

  const v2 = isUiV2();
  const tiles = $derived(
    shown.map((podcast): ResultTile => {
      const status = tracked.get(podcast.sourceId)?.status;
      return {
        href: workPath({ domain: "PODCASTS", sourceId: podcast.sourceId }),
        title: podcast.title,
        coverUrl: podcast.coverUrl,
        status: status ? { domain: "PODCASTS", status } : null,
        meta: "",
        note: podcast.author ?? undefined,
      };
    }),
  );
</script>

{#if searchQuery.error}
  <Banner variant="error" class="mb-4">{searchQuery.error}</Banner>
{/if}

{#if v2 && queryFilter && searchQuery.loading}
  <ResultTiles works={[]} onadd={() => {}} loading={14} square />
{:else if v2 && results.length > 0}
  <ResultTiles works={tiles} onadd={(i) => addPodcast(shown[i])} square />
{:else if queryFilter && searchQuery.loading}
  <PosterGrid>
    {#each { length: 10 } as _, i (i)}
      <div class="card flex flex-col">
        <div class="skeleton aspect-square w-full"></div>
        <div class="flex flex-col gap-2 p-3">
          <div class="skeleton h-3.5 w-4/5 rounded"></div>
          <div class="skeleton h-3 w-1/2 rounded"></div>
        </div>
      </div>
    {/each}
  </PosterGrid>
{:else if results.length > 0}
  <div use:longpress={pressToSelect(selection)}>
    <PosterGrid>
      {#each shown as podcast (podcast.sourceId)}
        {@const entry = tracked.get(podcast.sourceId)}
        {@const href = workPath({
          domain: "PODCASTS",
          sourceId: podcast.sourceId,
        })}
        <div
          data-search-work={href}
          data-tracked={entry ? "" : undefined}
          class="card group hover:border-accent relative flex flex-col transition-[transform,border-color,opacity] duration-150 hover:-translate-y-0.5 {selection?.has(
            href,
          )
            ? 'ring-accent ring-3'
            : ''} {selection?.active && entry ? 'opacity-40' : ''}">
          <a
            {href}
            use:selectableWork={{ selection, href, tracked: !!entry }}
            class="absolute inset-0 z-1"
            aria-label={podcast.title}></a>
          <Poster src={podcast.coverUrl} title={podcast.title} alt="" square />
          <div class="flex flex-1 flex-col gap-2 p-3">
            <span class="font-display text-sm leading-tight font-semibold">
              {podcast.title}
            </span>
            <span class="timecode text-xs">
              {podcast.author ?? m.podcast_kind()}
            </span>
          </div>
          {#if entry}
            <span
              role="img"
              title={m.search_result_already_added()}
              aria-label={m.search_result_already_added()}
              class="bg-accent text-accent-fg absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full shadow">
              <Icon name="check" class="h-4 w-4" />
            </span>
          {:else if selection?.active}
            <SearchSelectMark on={selection.has(href)} />
          {:else}
            <button
              type="button"
              onclick={() => addPodcast(podcast)}
              title={m.search_result_add()}
              aria-label={m.search_result_add()}
              class="bg-surface/80 absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full opacity-100 backdrop-blur-sm transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
              <Icon name="plus" class="h-4 w-4" />
            </button>
          {/if}
        </div>
      {/each}
    </PosterGrid>
  </div>
{:else if !limit && !searchQuery.error}
  {#if searched}
    <EmptyState art="search" title={m.search_podcast_empty()} />
  {:else}
    <EmptyState art="search">{m.search_podcast_hint()}</EmptyState>
  {/if}
{/if}

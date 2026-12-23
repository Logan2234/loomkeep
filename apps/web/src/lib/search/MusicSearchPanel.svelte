<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { MusicSummaryDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "#lib/search/search-selection.svelte.js";
  import SearchSelectMark from "./SearchSelectMark.svelte";
  import { joinMeta } from "#lib/ui/format.js";
  import ResultTiles, { type ResultTile } from "./ResultTiles.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    fetchAllPages,
    listMusic,
    searchMusic,
    upsertMusicEntry,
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
  import { albumTypeLabel } from "#lib/constants/album-types.js";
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
    key: keys.music.search(queryFilter),
    fetch: () => searchMusic(queryFilter).then((r) => r.results),
    enabled: !!queryFilter,
  }));
  const results = $derived(searchQuery.data ?? []);
  // A listening journal logs records: singles only on request.
  let showSingles = $state(false);
  const singleCount = $derived(
    results.filter((album) => album.albumType === "Single").length,
  );
  const listed = $derived(
    showSingles
      ? results
      : results.filter((album) => album.albumType !== "Single"),
  );
  const shown = $derived(limit ? listed.slice(0, limit) : listed);
  const searched = $derived(!!queryFilter);

  $effect(() => {
    onResults?.(listed.length);
  });

  $effect(() => {
    if (queryFilter && !searchQuery.loading) onSettled?.(listed.length);
  });

  // Albums already in the library, keyed by source id → their entry, so a
  // search result can be flagged (and jumped to) instead of re-added.
  const trackedQuery = createApiQuery(() => ({
    key: keys.music.tracked(),
    fetch: () => fetchAllPages((page) => listMusic({ page })),
  }));
  // A failed library load only costs the "already added" flag; ignore it
  // rather than surfacing an error for a secondary, non-essential lookup.
  const tracked = $derived(
    new SvelteMap((trackedQuery.data ?? []).map((e) => [e.album.sourceId, e])),
  );

  const addMut = createApiMutation(() => ({
    mutate: (album: MusicSummaryDto) =>
      upsertMusicEntry({
        source: album.source,
        sourceId: album.sourceId,
        status: "TO_LISTEN",
      }),
    invalidates: invalidate.tracked("music"),
    errorToast: true,
  }));

  function addAlbum(album: MusicSummaryDto) {
    addMut.mutate(album);
  }

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();

  const v2 = isUiV2();
  const tiles = $derived(
    shown.map((album): ResultTile => {
      const status = tracked.get(album.sourceId)?.status;
      return {
        href: workPath({ domain: "MUSIC", sourceId: album.sourceId }),
        title: album.title,
        coverUrl: album.coverUrl,
        status: status ? { domain: "MUSIC", status } : null,
        meta: joinMeta(
          album.albumType && album.albumType !== "Album"
            ? albumTypeLabel(album.albumType)
            : null,
          album.year,
        ),
        note: album.artists.join(", "),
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
  <ResultTiles works={tiles} onadd={(i) => addAlbum(shown[i])} square />
  {@render singles()}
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
      {#each shown as album (album.sourceId)}
        {@const entry = tracked.get(album.sourceId)}
        {@const href = workPath({ domain: "MUSIC", sourceId: album.sourceId })}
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
            aria-label={album.title}></a>
          <Poster src={album.coverUrl} title={album.title} alt="" square />
          {#if album.albumType && album.albumType !== "Album"}
            <span
              class="absolute top-2 left-2 rounded-full bg-black/60 px-1.5 py-0.5 text-[0.6rem] font-bold text-white">
              {albumTypeLabel(album.albumType)}
            </span>
          {/if}
          <div class="flex flex-1 flex-col gap-2 p-3">
            <span class="font-display text-sm leading-tight font-semibold">
              {album.title}
            </span>
            <span class="timecode text-xs">
              {#if album.artists.length > 0}
                {album.artists[0]}{#if album.year}
                  &nbsp;· {album.year}{/if}
              {:else if album.year}
                {album.year}
              {:else}
                {m.music_album()}
              {/if}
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
              onclick={() => addAlbum(album)}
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
  {@render singles()}
{:else if !limit}
  {#if searched}
    <EmptyState art="search" title={m.search_music_empty()} />
  {:else}
    <EmptyState art="search">{m.search_music_hint()}</EmptyState>
  {/if}
{/if}

{#snippet singles()}
  {#if !limit && !showSingles && singleCount > 0}
    <button
      type="button"
      class="btn btn-ghost border-border mt-4 border"
      onclick={() => (showSingles = true)}>
      {m.search_music_show_singles({ count: singleCount })}
    </button>
  {/if}
{/snippet}

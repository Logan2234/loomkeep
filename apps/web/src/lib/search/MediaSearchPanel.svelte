<script lang="ts">
  import LoadMoreSentinel from "#lib/ui/LoadMoreSentinel.svelte";
  import { workPath } from "@loomkeep/shared/rules";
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

  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";

  import { searchCatalog, upsertLibraryEntry } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fetchTrackedMedia, trackKey } from "#lib/work/tracked-media.js";
  import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";
  import type { PagedResult } from "@loomkeep/shared/contracts";
  import type { MediaSummaryDto } from "#lib/api/generated/contracts.js";
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";

  // The search query is owned by the page and shared across domain panels.
  // `limit` caps the rendered results, disables infinite scroll, and switches
  // to compact embedded mode (no own empty-state copy — the host renders it)
  // for the library-page preview use; `onResults` reports the raw result
  // count to that host.
  // `type` is owned by the search page (the Guichet's in-bar filter menu),
  // not this panel — see BookSearchPanel's `byAuthor` for the same split.
  let {
    query,
    limit,
    onResults,
    onSettled,
    type,
  }: {
    query: string;
    limit?: number;
    onResults?: (count: number) => void;
    /** Once the search answered: how many results it found. */
    onSettled?: (count: number) => void;
    type?: MediaType;
  } = $props();

  // `query` (prop) is the raw input; `queryFilter` is the debounced value
  // that actually drives the fetch — type changes bypass the debounce.
  let queryFilter = $state("");

  const keyOf = (m: MediaSummaryDto) => `${m.source}:${m.sourceId}`;

  let reduced = $state(false); // prefers-reduced-motion: skip enter animation

  const debouncedQueryFilter = debounce(() => {
    queryFilter = query.trim();
  }, SEARCH_DEBOUNCE_MS);

  $effect(() => {
    const q = query; // track
    if (!q.trim()) {
      debouncedQueryFilter.cancel();
      queryFilter = "";
      return;
    }
    debouncedQueryFilter.call();
  });

  const searchQuery = createApiInfiniteQuery<
    PagedResult<MediaSummaryDto>,
    number,
    MediaSummaryDto
  >(() => ({
    key: keys.catalog.search({ query: queryFilter, type }),
    fetch: (pageNum) => searchCatalog(queryFilter, type, pageNum),
    getPageItems: (p) => p.items,
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.items.length > 0 ? allPages.length + 1 : undefined,
    enabled: !!queryFilter,
    keepPreviousData: true,
  }));

  // The external catalog can return the same item across consecutive pages
  // if the underlying dataset shifts between requests — de-dupe locally,
  // keeping the first occurrence.
  const results = $derived.by(() => {
    const seen = new Set<string>();
    return searchQuery.data.filter((m) => {
      const key = keyOf(m);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  const shown = $derived(limit ? results.slice(0, limit) : results);
  const searched = $derived(!!queryFilter);

  $effect(() => {
    onResults?.(results.length);
  });

  $effect(() => {
    if (queryFilter && !searchQuery.loading) onSettled?.(results.length);
  });

  // Titles already in the library, keyed by catalogue identity, so results can
  // be flagged (and their current status shown) instead of looking already-new.
  const trackedQuery = createApiQuery(() => ({
    key: keys.library.tracked(),
    fetch: fetchTrackedMedia,
  }));
  // A failed library load only costs the "already added" flag; ignore it
  // rather than surfacing an error for a secondary, non-essential lookup.
  const tracked = $derived(trackedQuery.data ?? new Map<string, EntryStatus>());
  const trackedStatus = (m: MediaSummaryDto) =>
    tracked.get(trackKey(m.type, m.sourceId));

  const addMut = createApiMutation(() => ({
    mutate: (media: MediaSummaryDto) =>
      upsertLibraryEntry({
        source: media.source,
        sourceId: media.sourceId,
        type: media.type,
        status: "PLANNED",
      }),
    invalidates: invalidate.tracked("media"),
    errorToast: true,
  }));

  onMount(() => {
    reduced = prefersReducedMotion();
  });

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();

  const v2 = isUiV2();
  const tiles = $derived(
    shown.map((media): ResultTile => {
      const status = trackedStatus(media);
      return {
        href: workPath({
          domain: "MEDIA",
          type: media.type,
          sourceId: media.sourceId,
        }),
        title: media.title,
        coverUrl: media.coverUrl,
        adult: media.isAdult,
        status: status
          ? { domain: "MEDIA", status, movie: media.type === "MOVIE" }
          : null,
        meta: joinMeta(
          status ? null : MEDIA_TYPE_LABEL[media.type],
          media.year,
        ),
      };
    }),
  );
</script>

{#if searchQuery.error}
  <Banner variant="error" class="mb-4">{searchQuery.error}</Banner>
{/if}

{#if v2 && queryFilter && searchQuery.loading}
  <ResultTiles works={[]} onadd={() => {}} loading={14} />
{:else if v2 && results.length > 0}
  <ResultTiles
    works={tiles}
    onadd={(i) => addMut.mutate(shown[i])}
    loading={searchQuery.isFetchingNextPage && !limit ? 7 : 0} />
  {#if !limit}<LoadMoreSentinel query={searchQuery} />{/if}
{:else if queryFilter && searchQuery.loading}
  <PosterGrid>
    {#each { length: 10 } as _, i (i)}
      <div class="card flex flex-col">
        <div class="skeleton aspect-2/3 w-full"></div>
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
      {#each shown as media (keyOf(media))}
        {@const status = trackedStatus(media)}
        {@const href = workPath({
          domain: "MEDIA",
          type: media.type,
          sourceId: media.sourceId,
        })}
        <div
          in:fly|global={{ y: 8, duration: reduced ? 0 : 220 }}
          data-search-work={href}
          data-tracked={status ? "" : undefined}
          class="card group hover:border-accent relative flex flex-col transition-[transform,border-color,opacity] duration-150 hover:-translate-y-0.5 {selection?.has(
            href,
          )
            ? 'ring-accent ring-3'
            : ''} {selection?.active && status ? 'opacity-40' : ''}">
          <a
            {href}
            use:selectableWork={{ selection, href, tracked: !!status }}
            class="absolute inset-0 z-1"
            aria-label={media.title}></a>
          <Poster
            src={media.coverUrl}
            title={media.title}
            alt=""
            adult={media.isAdult} />
          <div class="flex flex-1 flex-col gap-1.5 p-3">
            <span class="font-display text-sm leading-tight font-semibold">
              {media.title}
            </span>
            <span class="timecode text-xs">
              {MEDIA_TYPE_LABEL[media.type]}{#if media.year}
                &nbsp;· {media.year}{/if}
            </span>
          </div>
          {#if status}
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
              onclick={() => addMut.mutate(media)}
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

  {#if !limit}
    <LoadMoreSentinel query={searchQuery} />
  {/if}
  {#if searchQuery.isFetchingNextPage && !limit}
    <PosterGrid>
      {#each { length: 5 } as _, i (i)}
        <div class="card flex flex-col">
          <div class="skeleton aspect-2/3 w-full"></div>
          <div class="flex flex-col gap-2 p-3">
            <div class="skeleton h-3.5 w-4/5 rounded"></div>
            <div class="skeleton h-3 w-1/2 rounded"></div>
          </div>
        </div>
      {/each}
    </PosterGrid>
  {/if}
{:else if !limit}
  {#if searched}
    <EmptyState art="search" title={m.common_no_results()} />
  {:else}
    <EmptyState art="search">
      {m.search_media_hint()}
    </EmptyState>
  {/if}
{/if}

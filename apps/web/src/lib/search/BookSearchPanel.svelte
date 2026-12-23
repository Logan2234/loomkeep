<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { BookSummaryDto } from "#lib/api/generated/contracts.js";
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
    listBooks,
    searchBooks,
    upsertBookEntry,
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
  // `mode` is owned by the search page (the Guichet's in-bar filter menu),
  // not this panel — see MediaSearchPanel's `type` for the same split.
  let {
    query,
    limit,
    onResults,
    onSettled,
    mode = "title",
  }: {
    query: string;
    limit?: number;
    onResults?: (count: number) => void;
    /** Once the search answered: how many results it found. */
    onSettled?: (count: number) => void;
    mode?: "title" | "isbn";
  } = $props();

  // `query`/`mode` (raw) drive the input; `queryFilter` (debounced) is the
  // formatted string that actually drives the fetch — same split as
  // LibraryBrowser/MediaSearchPanel. Open Library's Solr parses `isbn:…` as a
  // field-scoped query: real upstream syntax, not something this app invents.
  // A key-based query already discards a stale in-flight response on its own
  // once the key moves on, so there's no manual staleness guard to maintain.
  let queryFilter = $state("");
  const debouncedQueryFilter = debounce((q: string) => {
    queryFilter = q;
  }, SEARCH_DEBOUNCE_MS);

  $effect(() => {
    const q = query.trim();
    if (!q) {
      debouncedQueryFilter.cancel();
      queryFilter = "";
      return;
    }
    if (mode === "isbn") {
      // ISBNs are typed/scanned with dashes or spaces ("978-2-07-036822-8");
      // Solr's isbn field is indexed as the bare digit string.
      const digits = q.replace(/[^0-9Xx]/g, "");
      if (!digits) {
        debouncedQueryFilter.cancel();
        queryFilter = "";
        return;
      }
      debouncedQueryFilter.call(`isbn:${digits}`);
    } else {
      debouncedQueryFilter.call(q);
    }
    return () => debouncedQueryFilter.cancel();
  });

  const searchQuery = createApiQuery(() => ({
    key: keys.books.search(queryFilter),
    fetch: () => searchBooks(queryFilter).then((r) => r.results),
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

  // Books already in the library, keyed by source id → their entry, so a search
  // result can be flagged (and jumped to) instead of re-added.
  const trackedQuery = createApiQuery(() => ({
    key: keys.books.tracked(),
    fetch: () => fetchAllPages((page) => listBooks({ page })),
  }));
  // A failed library load only costs the "already added" flag; ignore it
  // rather than surfacing an error for a secondary, non-essential lookup.
  const tracked = $derived(
    new SvelteMap((trackedQuery.data ?? []).map((e) => [e.book.sourceId, e])),
  );

  const addMut = createApiMutation(() => ({
    mutate: (book: BookSummaryDto) =>
      upsertBookEntry({
        source: book.source,
        sourceId: book.sourceId,
        status: "TO_READ",
      }),
    invalidates: invalidate.tracked("books"),
    errorToast: true,
  }));

  function addBook(book: BookSummaryDto) {
    addMut.mutate(book);
  }

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();

  const v2 = isUiV2();
  const tiles = $derived(
    shown.map((book): ResultTile => {
      const status = tracked.get(book.sourceId)?.status;
      return {
        href: workPath({ domain: "BOOKS", sourceId: book.sourceId }),
        title: book.title,
        coverUrl: book.coverUrl,
        adult: book.isAdult,
        status: status ? { domain: "BOOKS", status } : null,
        meta: String(book.year ?? ""),
        note: book.authors[0],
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
  <ResultTiles works={tiles} onadd={(i) => addBook(shown[i])} />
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
      {#each shown as book (book.sourceId)}
        {@const entry = tracked.get(book.sourceId)}
        {@const href = workPath({ domain: "BOOKS", sourceId: book.sourceId })}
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
            aria-label={book.title}></a>
          <Poster
            src={book.coverUrl}
            title={book.title}
            alt=""
            adult={book.isAdult} />
          <div class="flex flex-1 flex-col gap-2 p-3">
            <span class="font-display text-sm leading-tight font-semibold">
              {book.title}
            </span>
            <span class="timecode text-xs">
              {#if book.authors.length > 0}
                {book.authors[0]}{#if book.year}
                  &nbsp;· {book.year}{/if}
              {:else if book.year}
                {book.year}
              {:else}
                {m.common_Book()}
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
              onclick={() => addBook(book)}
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
{:else if !limit}
  {#if searched}
    <EmptyState art="search" title={m.search_books_empty()} />
  {:else}
    <EmptyState art="search">{m.search_books_hint()}</EmptyState>
  {/if}
{/if}

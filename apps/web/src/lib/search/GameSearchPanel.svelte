<script lang="ts">
  import type { GameSummaryDto } from "#lib/api/generated/contracts.js";
  import { longpress } from "#lib/actions/longpress.js";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "#lib/search/search-selection.svelte.js";
  import SearchSelectMark from "./SearchSelectMark.svelte";
  import {
    fetchAllPages,
    listGames,
    searchGames,
    upsertGameEntry,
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
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import { IGDB_API } from "#lib/constants/external-links.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { searchViaLabel, versionKindLabel } from "#lib/games/game-kinds.js";
  import { m } from "#lib/paraglide/messages.js";
  import { SvelteMap } from "svelte/reactivity";

  // The search query is owned by the page and shared across domain panels.
  // `limit` caps the rendered results and switches to compact embedded mode
  // (no own empty-state copy — the host renders it) for the library-page
  // preview use; `onResults` reports the raw result count to that host.
  // `mode` is owned by the search page (the Guichet's in-bar filter menu),
  // not this panel — see BookSearchPanel's `mode` for the same split.
  let {
    query,
    limit,
    onResults,
    mode = "title",
  }: {
    query: string;
    limit?: number;
    onResults?: (count: number) => void;
    mode?: "title" | "studio" | "franchise";
  } = $props();

  // `query`/`mode` (raw) drive the input; `queryFilter` (debounced) is the
  // formatted string that actually drives the fetch — same split as
  // LibraryBrowser/MediaSearchPanel. `studio:"…"`/`franchise:"…"` are parsed
  // by IgdbProvider, not real IGDB syntax — see its `search()` for why. A
  // key-based query already discards a stale in-flight response on its own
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
    const safeQ = q.replace(/"/g, "");
    debouncedQueryFilter.call(
      mode === "studio"
        ? `studio:"${safeQ}"`
        : mode === "franchise"
          ? `franchise:"${safeQ}"`
          : q,
    );
    return () => debouncedQueryFilter.cancel();
  });

  const searchQuery = createApiQuery(() => ({
    key: keys.games.search(queryFilter),
    fetch: () => searchGames(queryFilter).then((r) => r.results),
    enabled: !!queryFilter,
  }));
  const results = $derived(searchQuery.data ?? []);
  const shown = $derived(limit ? results.slice(0, limit) : results);
  const searched = $derived(!!queryFilter);

  $effect(() => {
    onResults?.(results.length);
  });

  // Games already in the library, keyed by source id → their entry, so a search
  // result can be flagged (and jumped to) instead of re-added.
  const trackedQuery = createApiQuery(() => ({
    key: keys.games.tracked(),
    fetch: () => fetchAllPages((page) => listGames({ page })),
  }));
  // A failed library load only costs the "already added" flag; ignore it
  // rather than surfacing an error for a secondary, non-essential lookup.
  const tracked = $derived(
    new SvelteMap((trackedQuery.data ?? []).map((e) => [e.game.sourceId, e])),
  );

  const addMut = createApiMutation(() => ({
    mutate: (game: GameSummaryDto) =>
      upsertGameEntry({
        source: game.source,
        sourceId: game.sourceId,
        status: "BACKLOG",
      }),
    invalidates: invalidate.tracked("games"),
    errorToast: true,
  }));

  function addGame(game: GameSummaryDto) {
    addMut.mutate(game);
  }

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();
</script>

{#if searchQuery.error}
  <Banner variant="error" class="mb-4">{searchQuery.error}</Banner>
{/if}

{#if queryFilter && searchQuery.loading}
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
      {#each shown as game (game.sourceId)}
        {@const entry = tracked.get(game.sourceId)}
        {@const href = `/app/games/${game.sourceId}`}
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
            aria-label={game.title}></a>
          <Poster
            src={game.coverUrl}
            title={game.title}
            alt=""
            adult={game.isAdult} />
          <div class="flex flex-1 flex-col gap-2 p-3">
            <span class="font-display text-sm leading-tight font-semibold">
              {game.title}
            </span>
            <span class="timecode text-xs">
              {m.game_type()}{#if game.year}
                &nbsp;· {game.year}{/if}{#if game.kind}
                &nbsp;· {versionKindLabel(game.kind)}{/if}
            </span>
            {#each game.via as via (via.kind + via.title)}
              <span class="text-accent text-xs leading-snug font-semibold">
                {searchViaLabel(via)}
              </span>
            {/each}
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
              onclick={() => addGame(game)}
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
    <!-- Attribution required by the IGDB API/Data Commercial Usage
         Addendum: linked mention after IGDB results on the search page. -->
    <a
      href={IGDB_API}
      target="_blank"
      rel="noopener noreferrer"
      class="text-dim hover:text-accent text-micro mt-4 flex w-fit items-center gap-1.5 transition-colors">
      <ProviderMark
        brand="igdb"
        decorative
        class="h-3 w-3 shrink-0 opacity-70" />
      {m.datasource_igdb_notice()}
    </a>
  {/if}
{:else if !limit}
  {#if searched}
    <EmptyState art="search" title={m.search_games_empty()} />
  {:else}
    <EmptyState art="search">{m.search_games_hint()}</EmptyState>
  {/if}
{/if}

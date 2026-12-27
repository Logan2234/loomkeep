<script
  lang="ts"
  generics="
    T extends { favorite: boolean },
    D extends SavedViewDomain,
    Status extends string,
    Sort extends string
  ">
  // Generic library browser shared by the domains' list pages:
  // server-paginated infinite scroll, text filter, status pills on a sticky
  // toolbar, everything else (favorites, sort, saved views, display mode) in
  // the "Filtres et affichage" panel, loading states, the three empty states
  // and the results in the mode picked there (cards, table, wall, compact).
  // Filtering/sorting itself happens server-side (see each domain's
  // `listEntries`); everything domain-specific (labels, card markup, the
  // table's columns, the actual `load` call, and media's extra "type"
  // filter) is injected via props/snippets.
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { longpress } from "#lib/actions/longpress.js";
  import { getSavedViews } from "#lib/api/client.js";
  import type {
    EntryStatusCountDto,
    PileSummaryDto,
    SavedViewFiltersDto,
  } from "#lib/api/generated/contracts.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { getLibraryDomainCounts } from "#lib/api/library.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DESKTOP_QUERY, TABLET_QUERY } from "#lib/constants/media-queries.js";
  import {
    glideBeside,
    panelIn,
    panelOut,
  } from "#lib/library/filters-beside.js";
  import { createLibraryBulk } from "#lib/library/library-bulk.svelte.js";
  import { LibraryColumns } from "#lib/library/library-columns.svelte.js";
  import {
    createEntryEdit,
    createFavoriteToggle,
  } from "#lib/library/library-entry-edits.svelte.js";
  import {
    extraFilter,
    filterSwitches,
    filterTokens,
  } from "#lib/library/library-filter-controls.js";
  import {
    LibraryFilters,
    type LibraryLoadParams,
    type PileLoadParams,
  } from "#lib/library/library-filters.svelte.js";
  import { onLibraryKeydown } from "#lib/library/library-keyboard.js";
  import { LibrarySelectionState } from "#lib/library/library-selection.svelte.js";
  import {
    readLibraryPosterSize,
    readLibraryViewMode,
    writeLibraryPosterSize,
    writeLibraryViewMode,
    type LibraryBulkActions,
    type LibraryColumn,
    type LibraryInlineEdit,
    type LibraryItemView,
    type LibraryPosterSize,
    type LibraryViewMode,
  } from "#lib/library/library-view.js";
  import LibraryBrowserBar from "#lib/library/LibraryBrowserBar.svelte";
  import LibraryBulkBar from "#lib/library/LibraryBulkBar.svelte";
  import LibraryBulkProgress from "#lib/library/LibraryBulkProgress.svelte";
  import LibraryCards from "#lib/library/LibraryCards.svelte";
  import LibraryCatalogPreview from "#lib/library/LibraryCatalogPreview.svelte";
  import LibraryCompactList from "#lib/library/LibraryCompactList.svelte";
  import LibraryEntrySheet from "#lib/library/LibraryEntrySheet.svelte";
  import LibraryFiltersButton from "#lib/library/LibraryFiltersButton.svelte";
  import LibraryFiltersPanel from "#lib/library/LibraryFiltersPanel.svelte";
  import LibraryNoEntries from "#lib/library/LibraryNoEntries.svelte";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import LibrarySelectionHint from "#lib/library/LibrarySelectionHint.svelte";
  import LibrarySkeleton from "#lib/library/LibrarySkeleton.svelte";
  import LibraryTable from "#lib/library/LibraryTable.svelte";
  import LibraryTokens from "#lib/library/LibraryTokens.svelte";
  import LibraryToolbar from "#lib/library/LibraryToolbar.svelte";
  import LibraryWall from "#lib/library/LibraryWall.svelte";
  import { pileHeaderLabel } from "#lib/library/pile.js";
  import SavedViewBar from "#lib/library/SavedViewBar.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import LibraryReviewEditor from "#lib/reviews/LibraryReviewEditor.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { type IconName } from "#lib/types/icon-name.js";
  import { type SelectOption } from "#lib/types/select-option.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import LoadMoreSentinel from "#lib/ui/LoadMoreSentinel.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import type {
    PagedResult,
    SavedViewDomain,
  } from "@loomkeep/shared/contracts";
  import { OwnershipStatus } from "@loomkeep/shared/enums";
  import { untrack, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { fly, slide } from "svelte/transition";

  let {
    icon,
    title,
    subtitle,
    noun,
    domain,
    load,
    loadPile,
    loadStatusCounts,
    keyOf,
    statusOptions,
    unpickedStatuses = [],
    sorts: domainSorts,
    defaultSort,
    card,
    itemView,
    columns: domainColumns,
    catalogPreview,
    headerActions,
    notice,
    bulk,
    setFavorite,
    platformOptions = [],
  }: {
    icon: IconName;
    title: string;
    /** Header subtitle, e.g. `(n) => "3 livres"`. */
    subtitle: (count: number) => string;
    /** Masculine noun for the empty-state copy, from the catalogs: `m.common_book()`, never a literal. */
    noun: string;
    /** This library's domain: its saved views, and the tab to preselect on /search. */
    domain: D;
    load: (
      params: LibraryLoadParams<D, Status, Sort>,
    ) => Promise<PagedResult<T>>;
    /** What's left in the pile under the same filters, for the header. */
    loadPile?: (params: PileLoadParams<D, Status>) => Promise<PileSummaryDto>;
    /** How many entries each status pill holds, whatever pills are picked (V2). */
    loadStatusCounts?: (
      params: PileLoadParams<D, Status>,
    ) => Promise<EntryStatusCountDto[]>;
    /** Stable key for the poster grid's keyed each. */
    keyOf: (entry: T) => string;
    statusOptions: SelectOption<Status>[];
    /**
     * What the list shows while no status pill is picked, e.g. what's still
     * ahead, leaving the finished and dropped to their own pills. None means
     * every status.
     */
    unpickedStatuses?: Status[];
    sorts: SelectOption<Sort>[];
    defaultSort: Sort;
    /** Gets the toggle the card's favorite star should call. */
    card: Snippet<[T, (next: boolean) => void]>;
    /** An entry as the table, compact and wall modes show it. */
    itemView: (entry: T) => LibraryItemView;
    /** The table and compact modes' columns. */
    columns: LibraryColumn<T>[];
    /** Renders a capped catalogue-search preview for the current query, when a
     * library search comes up empty (no filters). Receives the trimmed query
     * and a callback to report back how many catalogue results it found. */
    catalogPreview?: Snippet<[string, (count: number) => void]>;
    /** Rendered beside the title, e.g. books' reading-goal chip. */
    headerActions?: Snippet;
    /** A notice between the header and the filters (a domain in early access). */
    notice?: Snippet;
    /** The selection mode's actions (UX-04); without them there's no selection mode. */
    bulk?: LibraryBulkActions;
    /** Saves an entry's favorite flag; the list shows it at once. */
    setFavorite: (entry: T, next: boolean) => Promise<unknown>;
    /** GAMES only: the platforms played on, for the platform filter. */
    platformOptions?: SelectOption[];
  } = $props();

  const v2 = isUiV2();

  // The release year sorts and shows in every library of the V2 whose works
  // have one: a podcast runs over years.
  const showsYear = $derived(v2 && domain !== "PODCASTS");
  const sorts = $derived(
    !showsYear || domainSorts.some((option) => option.value === "released")
      ? domainSorts
      : [...domainSorts, { value: "released", label: m.common_year() }],
  );
  const columns = $derived<LibraryColumn<T>[]>(
    showsYear
      ? [
          ...domainColumns,
          {
            key: "year",
            kind: "text",
            label: m.common_year(),
            sort: "released",
            defaultHidden: true,
            value: (entry) => itemView(entry).releaseYear?.toString() ?? null,
          },
        ]
      : domainColumns,
  );

  const reduced = prefersReducedMotion();

  const filters = new LibraryFilters(page.url.searchParams, {
    domain,
    defaultSort,
    sorts: () => sorts,
    unpickedStatuses: () => unpickedStatuses,
  });

  // Result count reported by `catalogPreview`, reset whenever the query
  // changes so a stale count never lingers across searches.
  let previewCount = $state<number | null>(null);
  // V2: the suggestions stay until the search changes, so adding one of them,
  // which then matches in the library, doesn't take the others away.
  let suggesting = $state(false);

  function search(text: string) {
    filters.search(text);
    previewCount = null;
    suggesting = false;
  }

  function applyFilters(next: SavedViewFiltersDto) {
    filters.apply(next);
    previewCount = null;
    suggesting = false;
  }

  let mode = $state<LibraryViewMode>(readLibraryViewMode(domain));

  function setMode(next: LibraryViewMode) {
    mode = next;
    writeLibraryViewMode(domain, next);
  }

  let posterSize = $state<LibraryPosterSize>(
    readLibraryPosterSize(domain, layout.compact),
  );

  function setPosterSize(next: LibraryPosterSize) {
    posterSize = next;
    writeLibraryPosterSize(domain, next);
  }

  let filtersOpen = $state(false);
  // The V2's panel sits beside the works on a wide screen.
  const roomy = new MediaQuery(DESKTOP_QUERY);
  const filtersBeside = $derived(v2 && !layout.compact && roomy.current);
  let list = $state<HTMLElement>();

  function setFilters(open: boolean) {
    const toggle = () => (filtersOpen = open);
    if (filtersBeside) void glideBeside(list, mode !== "table", toggle);
    else toggle();
  }

  // On a phone the search hides behind a magnifier, unless a query is set.
  let searchOpen = $state(filters.query !== "");
  let searchInput = $state<HTMLInputElement | null>(null);

  function toggleSearch() {
    searchOpen = !searchOpen;
    if (searchOpen) requestAnimationFrame(() => searchInput?.focus());
    // Hiding the field also drops its query: no filter left out of sight.
    else search("");
  }

  // Mirrors the current filters/sort/query into the URL so navigating back
  // here — either the browser's back button or a page's "← retour" link —
  // restores this view instead of resetting to defaults. Uses `goto` rather
  // than the shallow-routing `replaceState` from $app/navigation: the latter
  // only patches the raw history entry without updating SvelteKit's own
  // router state, so `page.url` (and therefore the filters read back from it)
  // stays stale when the browser later navigates back to that entry.
  //
  // `page.url.pathname` is read via `untrack` deliberately: this function
  // runs inside the `$effect` below, and Svelte tracks every reactive read
  // that happens during an effect's synchronous execution — including ones
  // buried in a called function, not just ones written directly in the
  // effect body. Reading it untracked keeps the effect's dependencies to
  // exactly the filters and the view in use; without this,
  // `goto()` (which updates `page.url`) makes the effect see its own output
  // as a fresh dependency change and re-fire itself, forever.
  function syncUrl() {
    const qs = filters.searchParams.toString();
    void goto(qs ? `?${qs}` : untrack(() => page.url.pathname), {
      replace: true,
      reset: false,
    });
  }

  $effect(() => {
    // Tracked: the filters in `current`, and the view in use.
    syncUrl();
  });

  // The address and the saved views hold plain strings: the API is what
  // refuses a status or a sort it doesn't know.
  const listParams = $derived(
    filters.listParams as Omit<LibraryLoadParams<D, Status, Sort>, "page">,
  );
  const pileParams = $derived(filters.pileParams as PileLoadParams<D, Status>);

  const browseKey = $derived(keys.library.browse(domain, listParams));
  const browseQuery = createPagedQuery(() => ({
    key: browseKey,
    fetch: (pageNum) => load({ ...listParams, page: pageNum }),
    keepPreviousData: true,
  }));

  const pileQuery = createApiQuery(() => ({
    key: keys.library.pile(domain, pileParams),
    fetch: () => loadPile!(pileParams),
    enabled: !!loadPile,
    keepPreviousData: true,
  }));

  const statusCountsQuery = createApiQuery(() => {
    const { statuses: _picked, ...others } = pileParams;
    return {
      key: keys.library.statusCounts(domain, others),
      fetch: () => loadStatusCounts!(pileParams),
      enabled: v2 && !!loadStatusCounts,
      keepPreviousData: true,
    };
  });
  // The API leaves out the statuses nothing is in.
  const statusCounts = $derived(
    statusCountsQuery.data &&
      new Map(
        statusOptions.map(({ value }) => [
          value,
          statusCountsQuery.data!.find((row) => row.status === value)?.count ??
            0,
        ]),
      ),
  );

  const items = $derived(browseQuery.data);
  const error = $derived(browseQuery.error);
  const total = $derived(browseQuery.pages.at(-1)?.total ?? 0);
  const loading = $derived(browseQuery.loading);
  const loadingMore = $derived(browseQuery.isFetchingNextPage);
  const headerSubtitle = $derived(
    [
      subtitle(total),
      domain !== "PODCASTS" &&
        pileQuery.data &&
        pileHeaderLabel(domain, pileQuery.data),
    ]
      .filter(Boolean)
      .join(" · "),
  );

  const unmatched = $derived(
    items.length === 0 &&
      filters.hasQuery &&
      filters.statuses.length === 0 &&
      filters.panelCount === 0 &&
      !loading &&
      !error,
  );
  $effect.pre(() => {
    if (v2 && unmatched) suggesting = true;
  });

  let showSkeleton = $state(false);
  $effect(() => {
    if (!loading || items.length > 0) {
      showSkeleton = false;
      return;
    }
    const timer = setTimeout(() => (showSkeleton = true), 200);
    return () => clearTimeout(timer);
  });

  const selection = new LibrarySelectionState<T>({
    keyOf: (entry) => keyOf(entry),
    loaded: () => items,
    total: () => total,
  });

  // Other filters show other entries: a selection made under the previous
  // ones would act on rows no longer in sight.
  $effect(() => {
    void browseKey;
    untrack(() => selection.clear());
  });

  const bulkRunner = createLibraryBulk({
    actions: () => bulk,
    selection,
    filters: () => ({ ...filters.current, statuses: filters.shownStatuses }),
  });

  const toggleFavorite = createFavoriteToggle<T>({
    domain: () => domain,
    keyOf: (entry) => keyOf(entry),
    setFavorite: (entry, next) => setFavorite(entry, next),
  });

  let reviewing = $state<T | null>(null);
  const entryEdit = createEntryEdit<T>({
    bulk: () => bulk,
    keyOf: (entry) => keyOf(entry),
  });
  const inlineEdit: LibraryInlineEdit<T> | undefined = bulk && {
    statusOptions: bulk.statusOptions,
    ownershipOptions: bulk.ownershipOptions,
    ownershipSources: bulk.ownershipSources,
    save: entryEdit.save,
    get saved() {
      return entryEdit.saved;
    },
    review: (entry) => (reviewing = entry),
  };

  const tableColumns = new LibraryColumns<T>(domain, () => columns);
  // Only where the table is a table: phones get rows with no columns.
  const wide = new MediaQuery(TABLET_QUERY);
  const columnMenu = $derived(
    wide.current && (mode === "table" || mode === "compact")
      ? tableColumns.menu
      : undefined,
  );

  let container = $state<HTMLElement | null>(null);

  function entryOf(element: Element | null): T | undefined {
    const key = element?.closest<HTMLElement>("[data-library-item]")?.dataset
      .libraryItem;
    return key === undefined
      ? undefined
      : selection.shown.find((e) => keyOf(e) === key);
  }

  function onKeydown(e: KeyboardEvent) {
    onLibraryKeydown(e, {
      container,
      grid: mode === "cards" || mode === "wall" || (v2 && mode === "compact"),
      selecting: selection.active,
      searchInput: layout.compact ? null : searchInput,
      onExit: () => selection.exit(),
      onPick: (element, range) => {
        const entry = bulk && entryOf(element);
        if (!entry) return false;
        selection.active = true;
        selection.toggle(entry, range);
        return true;
      },
      onSelectLoaded: () => selection.selectLoaded(),
    });
  }

  // The pills of what the list shows unpicked first, then, past a divider,
  // the ones only shown once picked.
  const alwaysShownOptions = $derived(
    unpickedStatuses.length > 0
      ? statusOptions.filter((o) => unpickedStatuses.includes(o.value))
      : statusOptions,
  );
  const pickToShowOptions = $derived(
    unpickedStatuses.length > 0
      ? statusOptions.filter((o) => !unpickedStatuses.includes(o.value))
      : [],
  );

  // Nothing ahead on a page that opens on what's ahead: an empty library, or
  // one where everything is done? Only the whole library's count tells.
  const needsCounts = $derived(
    filters.narrowedUnpicked &&
      filters.panelCount === 0 &&
      !filters.hasQuery &&
      !loading &&
      items.length === 0,
  );
  const countsQuery = createApiQuery(() => ({
    key: keys.library.domainCounts(),
    fetch: getLibraryDomainCounts,
    enabled: needsCounts,
  }));
  const awaitingCounts = $derived(
    needsCounts && !countsQuery.data && !countsQuery.error,
  );
  const noEntriesReason = $derived.by(() => {
    if (
      filters.hasQuery ||
      filters.panelCount > 0 ||
      filters.statuses.length > 0
    )
      return "filtered";
    // Nothing tracked at all: the invitation to search or import.
    return !filters.narrowedUnpicked || countsQuery.data?.[domain] === 0
      ? "empty"
      : "done";
  });

  const savedViewsQuery = createApiQuery(() => ({
    key: keys.savedViews.all(),
    fetch: getSavedViews,
  }));
  const activeView = $derived(
    savedViewsQuery.data?.find((view) => view.id === filters.viewId),
  );

  const ownershipFilterOptions = $derived(
    v2 && bulk
      ? bulk.ownershipOptions.map((option) =>
          option.value === OwnershipStatus.NONE
            ? { value: option.value, label: m.library_ownership_unset() }
            : option,
        )
      : [],
  );

  // What the panel filters on, kept in sight on the toolbar and removable
  // without opening it.
  const tokens = $derived([
    // The V2 marks it on the page itself, among the saved views.
    ...(activeView && !v2
      ? [
          {
            key: `view-${activeView.id}`,
            label: activeView.name,
            remove: () => {
              filters.viewId = null;
              applyFilters({});
            },
          },
        ]
      : []),
    ...filterTokens(filters, platformOptions, ownershipFilterOptions),
  ]);

  // What a saved view would keep, in the page's own words.
  const kept = $derived([
    ...statusOptions
      .filter((o) => filters.statuses.includes(o.value))
      .map((o) => o.label),
    ...filterTokens(filters, platformOptions, ownershipFilterOptions).map(
      (token) => token.label,
    ),
  ]);
  const keptSort = $derived(
    filters.sort === defaultSort
      ? null
      : (sorts.find((o) => o.value === filters.sort)?.label ?? null),
  );

  // A long press on a phone opens the entry's shortcuts; in selection mode
  // it adds the entry instead.
  let pressed = $state<T | null>(null);

  function onLongPress(element: HTMLElement) {
    const entry = entryOf(element);
    if (!selection.active) pressed = entry ?? null;
    else if (entry) selection.start(entry);
  }
</script>

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    {icon}
    {title}
    subtitle={suggesting ? undefined : headerSubtitle}
    beside={v2 ? headerActions : undefined}
    actions={v2 ? pageActionsV2 : pageActions}
    class="mb-4 md:mb-6" />

  {@render notice?.()}

  {#if layout.compact && searchOpen}
    <div class="mb-3 flex" transition:slide={{ duration: reduced ? 0 : 180 }}>
      {@render searchField()}
    </div>
  {/if}

  {#if v2 && suggesting}
    <!-- Nothing here to sort, count or narrow: the search field is the way on. -->
  {:else if v2}
    {@render savedViews()}
    <LibraryToolbar
      alwaysShown={alwaysShownOptions}
      pickToShow={pickToShowOptions}
      statuses={filters.statuses}
      counts={statusCounts ?? undefined}
      onStatus={(value) => filters.toggleStatus(value)}
      tokens={tokens.length > 0 ? tokenList : undefined}
      {mode}
      onMode={setMode}
      selecting={selection.active}
      onSelecting={bulk
        ? () =>
            selection.active ? selection.exit() : (selection.active = true)
        : undefined}
      filterCount={filters.panelCount}
      {filtersOpen}
      onFilters={() => setFilters(!filtersOpen)}
      {sorts}
      bind:sort={filters.sort}
      bind:reversed={filters.reversed} />
  {:else}
    <LibraryBrowserBar
      {filters}
      alwaysShown={alwaysShownOptions}
      pickToShow={pickToShowOptions}
      {tokens}
      {sorts}
      {searchOpen}
      onSearch={toggleSearch}
      {filtersOpen}
      onFilters={() => (filtersOpen = true)} />
  {/if}

  {#if selection.active && !v2}
    <LibrarySelectionHint {selection} {total} />
  {/if}

  <div class="relative flex items-start gap-6">
    <div bind:this={list} class="min-w-0 flex-1">
      {#if error}
        <Banner variant="error">{error}</Banner>
      {:else if showSkeleton}
        <LibrarySkeleton {mode} count={10} {posterSize} />
      {:else if unmatched || suggesting}
        <LibraryCatalogPreview
          {domain}
          {noun}
          query={filters.query.trim()}
          preview={catalogPreview}
          bind:count={previewCount} />
      {:else if items.length === 0 && !loading && !awaitingCounts}
        <LibraryNoEntries
          {domain}
          {noun}
          query={filters.query.trim()}
          reason={noEntriesReason}
          onClearFilters={() => filters.clear()} />
      {:else if items.length > 0}
        {#key mode}
          <!-- Long press opens an entry's shortcuts on touch, selection mode
           among them; the keyboard has X and the panel. -->
          <div
            bind:this={container}
            in:fly={{ y: 8, duration: reduced ? 0 : 220 }}
            use:longpress={{
              onLongPress,
              enabled: !!bulk,
              pick: (target) =>
                target.closest<HTMLElement>("[data-library-item]"),
            }}>
            {#if mode === "cards"}
              <LibraryCards
                items={selection.shown}
                {keyOf}
                {itemView}
                {selection}
                size={posterSize}
                narrow={filtersOpen && filtersBeside}
                {card}
                onToggleFavorite={toggleFavorite} />
            {:else if mode === "wall"}
              <LibraryWall
                items={selection.shown}
                {keyOf}
                {itemView}
                {selection}
                size={v2 ? posterSize : undefined}
                narrow={filtersOpen && filtersBeside} />
            {:else if v2 && mode === "compact"}
              <LibraryCompactList
                items={selection.shown}
                {keyOf}
                {itemView}
                {selection} />
            {:else}
              <LibraryTable
                items={selection.shown}
                {keyOf}
                {itemView}
                columns={tableColumns.shown}
                sort={filters.sort}
                reversed={filters.reversed}
                onSort={(value) => filters.sortBy(value)}
                {selection}
                edit={inlineEdit}
                onToggleFavorite={toggleFavorite}
                compact={mode === "compact"} />
            {/if}
          </div>
        {/key}
        <LoadMoreSentinel query={browseQuery} class="absolute h-10" />
        {#if loadingMore}
          <div class="mt-4">
            <LibrarySkeleton {mode} count={5} {posterSize} />
          </div>
        {/if}
      {/if}
    </div>
    {#if filtersOpen && filtersBeside && !suggesting}
      <div
        class="inset-y-0 right-0 w-72 shrink-0 self-stretch"
        in:panelIn
        out:panelOut>
        {@render filtersPanel()}
      </div>
    {/if}
  </div>
</div>

<svelte:window onkeydown={onKeydown} />

{#if bulkRunner.run}
  <LibraryBulkProgress
    done={bulkRunner.run.done}
    total={bulkRunner.run.total}
    stopping={bulkRunner.stopping}
    onStop={bulkRunner.stop} />
{/if}

{#if bulk && selection.active && !suggesting && (v2 || selection.count > 0)}
  <!-- A fixed child of a flex row keeps its place in it: centred on the page,
       not on the window. -->
  <div class="flex justify-center">
    <LibraryBulkBar
      count={selection.count}
      {bulk}
      busy={bulkRunner.busy}
      onUpdate={bulkRunner.update}
      onRemove={bulkRunner.remove}
      onExit={() => selection.exit()}
      selectAll={v2 ? selection.selectAll : undefined} />
  </div>
{/if}

{#if reviewing}
  <LibraryReviewEditor
    item={itemView(reviewing)}
    onClose={() => (reviewing = null)} />
{/if}

{#if filtersOpen && !filtersBeside}
  {@render filtersPanel()}
{/if}

{#snippet filtersPanel()}
  <LibraryFiltersPanel
    beside={filtersBeside}
    onclose={() => setFilters(false)}
    {total}
    savedViews={v2 ? undefined : savedViews}
    {...extraFilter(filters, domain, platformOptions) ?? {}}
    ownershipOptions={ownershipFilterOptions}
    ownership={filters.ownership}
    onOwnership={(values) => (filters.ownership = values as OwnershipStatus[])}
    bind:favoritesOnly={filters.favoritesOnly}
    switches={filterSwitches(
      filters,
      domain,
      (auth.user?.watchProviderIds.length ?? 0) > 0,
    )}
    {sorts}
    bind:sort={filters.sort}
    bind:reversed={filters.reversed}
    display={{
      mode,
      onMode: setMode,
      posterSize,
      onPosterSize: setPosterSize,
    }}
    onSelect={bulk ? () => (selection.active = true) : undefined}
    columns={columnMenu}
    onToggleColumn={(key) => tableColumns.toggle(key)}
    onResetColumns={() => tableColumns.reset()}
    onReset={() => filters.reset()} />
{/snippet}

{#if pressed}
  {@const entry = pressed}
  {@const item = itemView(entry)}
  <LibraryEntrySheet
    {item}
    statusOptions={bulk && !item.trackingLocked ? bulk.statusOptions : []}
    onFavorite={(next) => toggleFavorite(entry, next)}
    onStatus={(status) => entryEdit.save(entry, { status })}
    onReview={() => (reviewing = entry)}
    onSelect={bulk ? () => selection.start(entry) : undefined}
    onclose={() => (pressed = null)} />
{/if}

{#snippet pageActions()}
  <div class="flex items-center gap-3">
    {@render headerActions?.()}
    {#if !layout.compact}
      {@render searchField()}
    {/if}
  </div>
{/snippet}

{#snippet pageActionsV2()}
  {#if layout.compact}
    <button
      type="button"
      class="btn-icon h-11 w-11 {searchOpen ? 'text-accent' : ''}"
      aria-label={m.library_filter_placeholder()}
      aria-pressed={searchOpen}
      onclick={toggleSearch}>
      <Icon name="search" class="h-5.5 w-5.5" />
    </button>
    {#if !suggesting}
      <LibraryFiltersButton
        iconOnly
        count={filters.panelCount}
        expanded={filtersOpen}
        onclick={() => (filtersOpen = true)} />
    {/if}
  {:else}
    <!-- Clear of the floating bell until the margins are wide enough. -->
    <div class="-mt-1.5 flex min-w-44 flex-1 justify-end max-2xl:mr-10">
      {@render searchField()}
    </div>
  {/if}
{/snippet}

{#snippet searchField()}
  <LibrarySearchField
    bind:input={searchInput}
    value={filters.query}
    oninput={search} />
{/snippet}

{#snippet tokenList()}
  <LibraryTokens {tokens} />
{/snippet}

{#snippet savedViews()}
  <SavedViewBar
    {domain}
    current={filters.current}
    {kept}
    {keptSort}
    {defaultSort}
    heading={v2 ? undefined : m.saved_views_label()}
    bind:activeId={filters.viewId}
    onApply={applyFilters} />
{/snippet}

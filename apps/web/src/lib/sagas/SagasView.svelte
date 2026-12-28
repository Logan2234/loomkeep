<script lang="ts" module>
  import { type SelectOption } from "#lib/types/select-option.js";

  import { type SortOrder } from "@loomkeep/shared/contracts";

  import type { LibrarySagaSort } from "@loomkeep/shared/contracts";

  export interface SagaListFilters {
    query: string;
    types: string[];
    sort: LibrarySagaSort;
    order: SortOrder;
  }
</script>

<script lang="ts">
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import LibraryFiltersButton from "#lib/library/LibraryFiltersButton.svelte";
  import LibraryFiltersPanel from "#lib/library/LibraryFiltersPanel.svelte";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { longpress } from "#lib/actions/longpress.js";
  import LibraryToolbar from "#lib/library/LibraryToolbar.svelte";
  import SagaFinishModal from "#lib/sagas/SagaFinishModal.svelte";
  import SagaRow from "#lib/sagas/SagaRow.svelte";
  import SagaSheet from "#lib/sagas/SagaSheet.svelte";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { DESKTOP_QUERY } from "#lib/constants/media-queries.js";
  import {
    glideBeside,
    panelIn,
    panelOut,
  } from "#lib/library/filters-beside.js";
  import { MediaQuery } from "svelte/reactivity";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    sagaUnfinished,
    type LibrarySagasView,
    type LibrarySagaView,
    type SagaFinishing,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Snippet } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fly, scale, slide } from "svelte/transition";

  type Kind = "inProgress" | "waiting" | "finished";

  // A library's sagas, whatever its domain: in progress, waiting on an
  // announced sequel, then finished. Each domain wraps it with its own
  // request, type filter and "add" action.
  let {
    modeSwitch,
    icon,
    title,
    typeOptions = [],
    queryKey,
    load,
    addKey,
    onAdd,
    addButton,
    addLabel,
    finishing,
    finishedHint,
    empty,
  }: {
    modeSwitch: Snippet;
    icon: IconName;
    title: string;
    /** A type filter, for a domain whose sagas come in several kinds. */
    typeOptions?: SelectOption[];
    queryKey: (filters: SagaListFilters) => readonly unknown[];
    load: (filters: SagaListFilters) => Promise<LibrarySagasView>;
    /** What to refetch once a work is added. */
    addKey: readonly unknown[];
    onAdd: (member: SagaMemberView) => Promise<unknown>;
    /** The add button's text: the domain's to-do status. */
    addButton: string;
    addLabel: (title: string) => string;
    /** "Mark all as watched", and the words around it. */
    finishing: SagaFinishing;
    finishedHint: string;
    empty: string;
  } = $props();

  const reduced = prefersReducedMotion();
  const ms = (duration: number) => (reduced ? 0 : duration);

  // Only the filters a saga can answer: a saga has no status or favourite of
  // its own, so those stay with the works view.
  const SORTS: SelectOption<LibrarySagaSort>[] = [
    { label: m.media_sagas_sort_recent(), value: "recent" },
    { label: m.common_title(), value: "title" },
    { label: m.common_progress(), value: "progress" },
  ];

  const DEFAULT_SORT: LibrarySagaSort = "recent";

  let query = $state("");
  let appliedQuery = $state("");
  let types = $state<string[]>([]);
  let sort = $state<string>(DEFAULT_SORT);
  let reversed = $state(false);
  const applyQuery = debounce(() => (appliedQuery = query), SEARCH_DEBOUNCE_MS);

  let filtersOpen = $state(false);
  const roomy = new MediaQuery(DESKTOP_QUERY);
  const filtersBeside = $derived(!layout.compact && roomy.current);
  let list = $state<HTMLElement>();

  function setFilters(open: boolean) {
    const toggle = () => (filtersOpen = open);
    if (filtersBeside) void glideBeside(list, false, toggle);
    else toggle();
  }
  // The states picked on the toolbar; none shows them all, the finished
  // ones folded.
  let states = $state<string[]>([]);
  const shows = (kind: Kind) => states.length === 0 || states.includes(kind);

  function toggleState(value: string) {
    states = states.includes(value)
      ? states.filter((x) => x !== value)
      : [...states, value];
  }

  let finishingSaga = $state<LibrarySagaView | null>(null);
  let pressed = $state<LibrarySagaView | null>(null);
  // On a phone the search hides behind a magnifier, as in the works view.
  let searchOpen = $state(false);
  let searchInput = $state<HTMLInputElement | null>(null);

  function setQuery(value: string) {
    query = value;
    applyQuery.call();
  }

  function openSearch() {
    searchOpen = true;
    requestAnimationFrame(() => searchInput?.focus());
  }

  // Hiding the field also drops its query: no filter left out of sight.
  function closeSearch() {
    searchOpen = false;
    setQuery("");
  }

  function resetFilters() {
    types = [];
    sort = DEFAULT_SORT;
    reversed = false;
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [role=dialog]")) return;
    if (e.key === "/" && !layout.compact && searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  }

  // The panel's type filter, kept in sight on the toolbar and removable
  // without opening it.
  const tokens = $derived(
    types.map((type) => ({
      key: type,
      label: typeOptions.find((o) => o.value === type)?.label ?? type,
      remove: () => (types = types.filter((t) => t !== type)),
    })),
  );

  const filters = $derived<SagaListFilters>({
    query: appliedQuery.trim(),
    types,
    sort: sort as LibrarySagaSort,
    // Titles read A to Z by default, the rest most-first.
    order: (sort === "title") !== reversed ? "asc" : "desc",
  });
  const filtered = $derived(filters.query !== "" || types.length > 0);

  const sagasQuery = createApiQuery(() => ({
    key: queryKey(filters),
    fetch: () => load(filters),
  }));
  const inProgress = $derived(sagasQuery.data?.inProgress ?? []);
  const waiting = $derived(sagasQuery.data?.waiting ?? []);
  const finished = $derived(sagasQuery.data?.finished ?? []);
  const ongoing = $derived(inProgress.length + waiting.length);
  const total = $derived(ongoing + finished.length);
  const STATES: SelectOption<Kind>[] = [
    { value: "inProgress", label: m.media_sagas_in_progress() },
    { value: "waiting", label: m.library_saga_state_waiting() },
    { value: "finished", label: m.media_sagas_finished() },
  ];
  const stateCounts = $derived(
    sagasQuery.data &&
      new Map(
        STATES.map(({ value }) => [value, sagasQuery.data![value].length]),
      ),
  );
  const sagaByKey = (key: string | undefined) =>
    [...inProgress, ...waiting, ...finished].find((x) => x.key === key) ?? null;
  // Folded by default: what's done shouldn't push aside what's left to see.
  let showFinished = $state(false);

  const addMut = createApiMutation(() => ({
    mutate: onAdd,
    invalidates: invalidate.libraryEntry(addKey),
    errorToast: true,
  }));
</script>

{#snippet section(
  heading: string,
  hint: string,
  sagas: LibrarySagaView[],
  kind: Kind,
)}
  {#if sagas.length > 0}
    <section
      class="flex flex-col gap-3 md:gap-5"
      in:fly={{ y: 10, duration: ms(260), easing: cubicOut }}>
      <div class="flex items-baseline gap-3">
        <h2 class="font-display text-xl font-bold whitespace-nowrap">
          {heading}
        </h2>
        <span class="timecode hidden text-xs sm:inline">{hint}</span>
      </div>

      <div
        role="list"
        aria-label={heading}
        class="@container flex flex-col gap-7 md:gap-9"
        use:longpress={{
          onLongPress: (row) => (pressed = sagaByKey(row.dataset.saga)),
          enabled: layout.compact,
          pick: (target) => {
            const row = target.closest<HTMLElement>("[data-saga]");
            const saga = sagaByKey(row?.dataset.saga);
            return saga && sagaUnfinished(saga.members).length > 0 ? row : null;
          },
        }}>
        {#each sagas as saga (saga.key)}
          <SagaRow
            {saga}
            waiting={kind === "waiting"}
            {finishing}
            adding={addMut.loading}
            {addButton}
            {addLabel}
            onAdd={(member) => addMut.mutate(member)}
            onFinish={() => (finishingSaga = saga)}
            onMore={() => (pressed = saga)} />
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    {icon}
    {title}
    subtitle={sagasQuery.data
      ? total === 1
        ? m.media_sagas_count_one({ count: total })
        : m.media_sagas_count_many({ count: total })
      : undefined}
    beside={modeSwitch}
    actions={pageActions}
    class="mb-4 md:mb-6" />

  {#if layout.compact && searchOpen}
    <div class="mb-3 flex" transition:slide={{ duration: ms(180) }}>
      {@render searchField()}
    </div>
  {/if}

  <LibraryToolbar
    alwaysShown={STATES}
    statuses={states}
    counts={stateCounts ?? undefined}
    onStatus={toggleState}
    tokens={tokens.length > 0 ? tokenList : undefined}
    filterCount={types.length}
    {filtersOpen}
    onFilters={() => setFilters(!filtersOpen)}
    sorts={SORTS}
    bind:sort
    bind:reversed />

  <div class="relative flex items-start gap-6">
    <div bind:this={list} class="min-w-0 flex-1">
      {#if sagasQuery.error}
        <Banner variant="error">{sagasQuery.error}</Banner>
      {:else if sagasQuery.loading && !sagasQuery.data}
        <div class="card divide-border divide-y" aria-hidden="true">
          {#each [0, 1, 2] as i (i)}
            <div class="flex items-center gap-5 px-5 py-4">
              <div class="bg-surface-2 h-16 w-24 animate-pulse rounded-md">
              </div>
              <div class="flex flex-1 flex-col gap-2">
                <div class="bg-surface-2 h-4 w-1/3 animate-pulse rounded"></div>
                <div class="bg-surface-2 h-2 w-full animate-pulse rounded">
                </div>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="flex flex-col gap-9">
          {#if states.length > 0 ? STATES.every(({ value }) => !shows(value) || stateCounts?.get(value) === 0) : ongoing === 0}
            <EmptyState art={filtered ? undefined : "list"}>
              {filtered ? m.media_sagas_empty_filtered() : empty}
            </EmptyState>
          {/if}
          {@render section(
            m.media_sagas_in_progress(),
            m.media_sagas_in_progress_hint(),
            shows("inProgress") ? inProgress : [],
            "inProgress",
          )}
          {@render section(
            m.media_sagas_waiting(),
            m.media_sagas_waiting_hint(),
            shows("waiting") ? waiting : [],
            "waiting",
          )}
          {#if states.includes("finished")}
            {@render section(
              m.media_sagas_finished(),
              finishedHint,
              finished,
              "finished",
            )}
          {:else if finished.length > 0 && states.length === 0}
            <div class="flex flex-col gap-9">
              <!-- Centred so it reads as something to unfold, kept quiet so it
               doesn't compete with what's left to see. -->
              <div class="flex items-center gap-3">
                <span class="bg-border h-px flex-1" aria-hidden="true"></span>
                <button
                  type="button"
                  class="text-dim hover:text-fg inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors"
                  aria-expanded={showFinished}
                  onclick={() => (showFinished = !showFinished)}>
                  {showFinished
                    ? m.media_sagas_hide_finished()
                    : m.media_sagas_show_finished({ count: finished.length })}
                  <Icon
                    name="chevron-down"
                    class="h-3.5 w-3.5 transition-transform duration-200 {showFinished
                      ? 'rotate-180'
                      : ''}" />
                </button>
                <span class="bg-border h-px flex-1" aria-hidden="true"></span>
              </div>
              {#if showFinished}
                <div transition:slide={{ duration: ms(260), easing: cubicOut }}>
                  {@render section(
                    m.media_sagas_finished(),
                    finishedHint,
                    finished,
                    "finished",
                  )}
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </div>
    {#if filtersOpen && filtersBeside}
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

{#if filtersOpen && !filtersBeside}
  {@render filtersPanel()}
{/if}

{#if pressed}
  {@const saga = pressed}
  {@const next = saga.next}
  <SagaSheet
    {saga}
    {finishing}
    onAdd={next && !next.badge && !next.upcoming
      ? () => addMut.mutate(next)
      : undefined}
    onFinish={() => (finishingSaga = saga)}
    onclose={() => (pressed = null)} />
{/if}

{#if finishingSaga}
  <SagaFinishModal
    title={finishingSaga.title}
    members={finishingSaga.members}
    {finishing}
    invalidates={invalidate.libraryEntry(addKey)}
    onclose={() => (finishingSaga = null)} />
{/if}

{#snippet filtersPanel()}
  <LibraryFiltersPanel
    beside={filtersBeside}
    onclose={() => setFilters(false)}
    {total}
    extraLabel={typeOptions.length > 0 ? m.common_type() : undefined}
    extraOptions={typeOptions}
    extra={types}
    onExtra={(values) => (types = values)}
    favorites={false}
    sorts={SORTS}
    bind:sort
    bind:reversed
    onReset={resetFilters} />
{/snippet}

{#snippet tokenList()}
  {#each tokens as token (token.key)}
    <button
      type="button"
      class="bg-accent/14 text-accent hover:bg-accent/22 inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full pr-1 pl-3 text-[0.8rem] font-semibold transition-colors"
      aria-label={m.library_remove_filter({ label: token.label })}
      in:scale={{ duration: ms(160), start: 0.9 }}
      onclick={token.remove}>
      {token.label}
      <span class="grid h-6 w-6 place-items-center">
        <Icon name="x" class="h-3.5 w-3.5" />
      </span>
    </button>
  {/each}
{/snippet}

{#snippet pageActions()}
  {#if layout.compact}
    <button
      type="button"
      class="btn-icon h-11 w-11 {searchOpen ? 'text-accent' : ''}"
      aria-label={m.library_filter_placeholder()}
      aria-pressed={searchOpen}
      onclick={() => (searchOpen ? closeSearch() : openSearch())}>
      <Icon name="search" class="h-5.5 w-5.5" />
    </button>
    <LibraryFiltersButton
      iconOnly
      count={types.length}
      expanded={filtersOpen}
      onclick={() => (filtersOpen = true)} />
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
    value={query}
    oninput={setQuery} />
{/snippet}

<script lang="ts">
  import type { WorkSearchHitDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { addWorkToList } from "#lib/api/lists.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getRecentWorks } from "#lib/api/search.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { workKindLabel } from "#lib/chat/conversation-presentation.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { workDomain } from "#lib/chat/work-library.js";
  import { DOMAINS, hasSquareCovers } from "#lib/constants/domains.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import { shelves } from "#lib/search/unified-search.js";
  import { createWorkSearch } from "#lib/search/work-search.svelte.js";
  import type { Domain } from "@loomkeep/shared/enums";
  import { onMount } from "svelte";

  // "Ajouter" on a list: the unified search, compact, by domain. A pick joins
  // the list without going into the viewer's library; the field stays open
  // for the next one.
  let {
    listId,
    inList,
  }: {
    listId: string;
    /** The pages of the works already on the list. */
    inList: Set<string>;
  } = $props();

  let query = $state("");
  let highlighted = $state(0);
  let added = $state<string[]>([]);
  let results = $state<HTMLElement | null>(null);
  let field = $state<HTMLInputElement | null>(null);

  onMount(() => field?.focus());

  const v2 = isUiV2();
  const RECENT_SHOWN = 6;
  /** The one domain searched, V2 only. */
  let only = $state<Domain | null>(null);

  const search = createWorkSearch(() => query);
  const order = $derived(
    orderedDomains(auth.user?.domainOrder).filter(isDomainEnabled),
  );
  const list = $derived.by(() => {
    if (!search.enabled) return [];
    return only
      ? shelves([only], search.answer, search.settled, Infinity)
      : shelves(order, search.answer, search.settled);
  });

  // Before anything is typed: what the viewer last added to their library.
  const recentQuery = createApiQuery(() => ({
    key: keys.search.recentWorks(),
    fetch: getRecentWorks,
    enabled: v2,
    staleTime: 0,
  }));
  const recent = $derived(
    search.enabled
      ? []
      : (recentQuery.data ?? [])
          .filter((hit) => !only || workDomain(hit.kind) === only)
          .slice(0, RECENT_SHOWN),
  );
  const hits = $derived([
    ...recent,
    ...list.flatMap((shelf) => (shelf.state === "results" ? shelf.hits : [])),
  ]);
  const silent = $derived(
    list
      .filter((shelf) => shelf.state === "unavailable")
      .map((shelf) => DOMAINS[shelf.domain].label),
  );

  $effect(() => {
    void hits;
    highlighted = 0;
  });

  // The list scrolls: keep the highlighted work in view.
  $effect(() => {
    void highlighted;
    results
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  });

  const isIn = (hit: WorkSearchHitDto) =>
    inList.has(hit.href) || added.includes(hit.href);

  const addMut = createApiMutation(() => ({
    mutate: (hit: WorkSearchHitDto) => addWorkToList(listId, hit.href),
    onSuccess: (_item, hit) => (added = [...added, hit.href]),
    invalidates: invalidate.list(listId),
    errorToast: true,
  }));

  function pick(hit: WorkSearchHitDto) {
    if (!isIn(hit)) addMut.mutate(hit);
  }

  function onkeydown(event: KeyboardEvent) {
    if (hits.length === 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : hits.length - 1;
      highlighted = (highlighted + step) % hits.length;
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(hits[highlighted]);
    }
  }
</script>

{#snippet option(hit: WorkSearchHitDto)}
  {@const index = hits.indexOf(hit)}
  {@const already = isIn(hit)}
  <button
    type="button"
    role="option"
    aria-selected={highlighted === index}
    aria-disabled={already}
    class="v2:gap-3.5 v2:rounded-xl v2:px-2.5 flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-150
              {highlighted === index ? 'bg-surface-2' : ''}"
    onmousedown={(e) => e.preventDefault()}
    onmouseenter={() => (highlighted = index)}
    onclick={() => pick(hit)}>
    <span
      class="v2:w-9.5 v2:rounded-[7px] w-[26px] shrink-0 overflow-hidden rounded">
      <Poster
        src={hit.imageUrl}
        title={hit.title}
        alt=""
        square={v2 && hasSquareCovers(workDomain(hit.kind))}
        caption={false} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="v2:text-base block truncate text-sm font-semibold">
        {hit.title}
      </span>
      <span class="timecode text-micro v2:text-soft v2:text-sm block">
        {workKindLabel(hit.kind)}{hit.year
          ? `${v2 ? ", " : " · "}${hit.year}`
          : ""}
      </span>
    </span>
    {#if already}
      <span
        class="text-accent v2:gap-1.5 v2:text-sm flex shrink-0 items-center gap-1 text-xs font-semibold">
        <Icon name="check" class="h-3.5 w-3.5" />
        {m.list_add_work_in_list()}
      </span>
    {:else if v2}
      <span
        class="grid h-8.5 w-8.5 shrink-0 place-items-center rounded-[10px] transition-colors duration-150 {highlighted ===
        index
          ? 'bg-btn text-btn-fg'
          : 'bg-surface-2 text-soft'}">
        <Icon name="plus" class="h-4.5 w-4.5" />
      </span>
    {:else}
      <Icon name="plus" class="text-dim h-4 w-4 shrink-0" />
    {/if}
  </button>
{/snippet}

{#snippet filter(domain: Domain | null, label: string)}
  <button
    type="button"
    aria-pressed={only === domain}
    class="shrink-0 rounded-[9px] px-3 py-1.5 text-sm font-semibold transition-colors duration-150 {only ===
    domain
      ? 'bg-surface-2 text-fg'
      : 'text-soft hover:bg-hover'}"
    onmousedown={(e) => e.preventDefault()}
    onclick={() => (only = domain)}>
    {label}
  </button>
{/snippet}

<div class="flex min-h-0 flex-1 flex-col">
  <label
    class="border-border focus-within:border-accent v2:mx-0 v2:mt-0 v2:h-11.5 v2:gap-3 v2:border-transparent v2:bg-bg v2:px-3.5 mx-1 mt-1 mb-2 flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors">
    <Icon name="search" class="text-dim h-4 w-4 shrink-0" />
    <input
      bind:this={field}
      type="search"
      class="field v2:text-base v2:[&::-webkit-search-cancel-button]:hidden min-w-0 flex-1 bg-transparent text-sm"
      enterkeyhint="search"
      placeholder={m.search_placeholder_all()}
      aria-label={m.search_placeholder_all()}
      aria-controls="list-add-results"
      autocomplete="off"
      bind:value={query}
      {onkeydown} />
    {#if v2 && query}
      <button
        type="button"
        class="btn-icon text-dim -mr-2"
        aria-label={m.common_clear()}
        onclick={() => {
          query = "";
          field?.focus();
        }}>
        <Icon name="x" class="h-4.5 w-4.5" />
      </button>
    {/if}
  </label>

  {#if v2 && order.length > 1}
    <div
      role="group"
      aria-label={m.common_domains()}
      class="no-scrollbar mb-1 flex gap-1 overflow-x-auto">
      {@render filter(null, m.search_tab_all())}
      {#each order as domain (domain)}
        {@render filter(domain, DOMAINS[domain].label)}
      {/each}
    </div>
  {/if}

  <div
    id="list-add-results"
    bind:this={results}
    role="listbox"
    aria-label={m.common_works()}
    data-drawer-scroll
    class="min-h-0 flex-1 touch-pan-y overflow-y-auto px-1 pb-1">
    {#if recent.length > 0}
      <p class="text-soft px-2.5 pt-2.5 pb-1.5 text-sm">
        {m.list_add_work_recent()}
      </p>
      {#each recent as hit (hit.href)}
        {@render option(hit)}
      {/each}
    {:else if !search.enabled}
      <p class="text-dim px-2 py-2 text-sm">{m.list_add_work_hint()}</p>
    {:else if search.error}
      <p class="text-danger px-2 py-2 text-sm">{search.error}</p>
    {:else if hits.length === 0 && silent.length === 0 && search.settled}
      <p class="text-dim px-2 py-2 text-sm">{m.common_no_results()}</p>
    {/if}

    {#each list as shelf (shelf.domain)}
      {#if v2}
        {#if shelf.state !== "unavailable"}
          <p class="flex items-center gap-2 px-2.5 pt-3 pb-1.5 font-semibold">
            <span class="flex" style:color={DOMAINS[shelf.domain].accent}>
              <Icon name={DOMAINS[shelf.domain].icon} class="h-4.5 w-4.5" />
            </span>
            {DOMAINS[shelf.domain].label}
          </p>
        {/if}
      {:else}
        <p class="timecode text-micro px-2 pt-2 pb-1 tracking-widest uppercase">
          {DOMAINS[shelf.domain].label}
        </p>
      {/if}
      {#if shelf.state === "results"}
        {#each shelf.hits as hit (hit.href)}
          {@render option(hit)}
        {/each}
      {:else if shelf.state === "loading"}
        <div class="skeleton mx-2 my-1 h-9 rounded-lg" aria-busy="true"></div>
      {:else if !v2}
        <p class="text-dim px-2 py-1 text-xs">
          {m.search_catalog_unavailable()}
        </p>
      {/if}
    {/each}
  </div>

  {#if v2 && silent.length > 0}
    <div
      class="text-soft border-border mt-1 flex items-center gap-2.5 border-t px-2.5 pt-3 pb-1 text-sm">
      <Icon name="info" class="h-4 w-4 shrink-0" />
      <p class="min-w-0 flex-1">
        {(silent.length === 1
          ? m.list_add_work_silent_one
          : m.list_add_work_silent_many)({
          domains: new Intl.ListFormat(getLocale()).format(silent),
        })}
      </p>
      <button type="button" class="link-accent shrink-0" onclick={search.retry}>
        {m.common_retry()}
      </button>
    </div>
  {/if}
</div>

<style>
  /* The frame around it shows the focus, as the search page's bar does —
     a Tailwind outline utility can't beat the global :focus-visible rule. */
  .field {
    outline: none;
  }
</style>

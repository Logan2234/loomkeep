<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import CacheItemPanel from "./CacheItemPanel.svelte";
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { AdminCacheItemDto } from "#lib/api/generated/contracts.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { typedEntries } from "#lib/ui/object.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import AdminFilterBar from "../AdminFilterBar.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import {
    deleteAdminCacheItem,
    deleteAdminCacheOrphans,
    getAdminCache,
    resyncAdminCacheItem,
    resyncAdminCacheStale,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import {
    formatDateTime,
    formatNumber,
    formatRelative,
  } from "#lib/ui/format.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Domain } from "@loomkeep/shared/enums";
  import type { AdminCacheSort } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import { onDestroy } from "svelte";
  import { parseCacheFilters } from "./cache-filters";

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
  const SORT_OPTIONS: SelectOption<AdminCacheSort>[] = [
    { label: m.admin_cache_sort_stale(), value: "stale" },
    { label: m.admin_cache_sort_recent(), value: "recent" },
    { label: m.common_title(), value: "title" },
  ];

  const domainIcon = (d: Domain): IconName => DOMAINS[d]?.icon ?? "tv";
  const domainTabs = typedEntries(DOMAINS).map(([value, domain]) => ({
    value: value,
    label: domain.comingSoon
      ? `${domain.label} · ${m.common_coming_soon()}`
      : domain.label,
    disabled: domain.comingSoon,
  }));

  const filters = $derived(parseCacheFilters(page.url.searchParams));
  const activeDomain = $derived(filters.domain);
  const sort = $derived(filters.sort);
  const orphansOnly = $derived(filters.orphansOnly);
  const search = $derived(filters.search);
  let searchInput = $state(page.url.searchParams.get("q") ?? "");

  let showDeleteOrphansConfirm = $state(false);

  let selected = $state<AdminCacheItemDto | null>(null);
  let deleting = $state<AdminCacheItemDto | null>(null);

  const cacheKey = $derived(
    keys.admin.cacheItems({
      domain: activeDomain,
      search,
      sort,
      orphansOnly,
    }),
  );

  const cacheQuery = createPagedQuery(() => ({
    key: cacheKey,
    fetch: (page) =>
      getAdminCache({
        domain: activeDomain,
        search: search || undefined,
        sort,
        orphans: orphansOnly || undefined,
        page,
      }),
  }));

  const items = $derived(cacheQuery.data);
  const error = $derived(cacheQuery.error);
  const latestPage = $derived(cacheQuery.pages.at(-1));
  const total = $derived(latestPage?.total ?? 0);
  const staleTotal = $derived(latestPage?.staleTotal ?? 0);
  const orphanTotal = $derived(latestPage?.orphanTotal ?? 0);

  function resetFilters() {
    changeFilters({ q: null, sort: null, orphans: null });
  }
  const activeFilters = $derived([
    ...(sort !== "stale"
      ? [
          {
            label:
              SORT_OPTIONS.find((item) => item.value === sort)?.label ?? sort,
            remove: () => selectSort("stale"),
          },
        ]
      : []),
    ...(search
      ? [{ label: search, remove: () => changeFilters({ q: null }) }]
      : []),
    ...(orphansOnly
      ? [{ label: m.admin_cache_orphans_only(), remove: toggleOrphans }]
      : []),
  ]);
  function selectDomain(domain: Domain) {
    changeFilters({ domain: domain === "MEDIA" ? null : domain });
  }

  function selectSort(next: AdminCacheSort) {
    changeFilters({ sort: next === "stale" ? null : next });
  }

  function toggleOrphans() {
    changeFilters({ orphans: orphansOnly ? null : "1" });
  }

  function changeFilters(updates: Record<string, string | null>) {
    searchDebounce.cancel();
    void goto(
      withSearchParams(page.url, { q: searchInput.trim() || null, ...updates }),
      { reset: false },
    );
  }

  const searchDebounce = debounce(() => {
    void goto(withSearchParams(page.url, { q: searchInput.trim() || null }), {
      replace: true,
      reset: false,
    });
  }, SEARCH_DEBOUNCE_MS);
  $effect(() => {
    searchDebounce.cancel();
    searchInput = page.url.searchParams.get("q") ?? "";
  });
  onDestroy(() => searchDebounce.cancel());
  function onSearchInput() {
    searchDebounce.call();
  }

  function closeDrawer() {
    selected = null;
    deleting = null;
  }

  // Shared by the list and drawer; invalidate both query views together.
  const resyncMut = createApiMutation(() => ({
    mutate: (item: AdminCacheItemDto) =>
      resyncAdminCacheItem(item.domain, item.id),
    successToast: (_data, item) =>
      m.admin_cache_resynced_item({ title: item.title }),
    invalidates: invalidate.shown(
      cacheKey,
      ...(selected ? [keys.admin.cacheItem(selected.domain, selected.id)] : []),
    ),
    errorToast: true,
  }));

  const bulkResyncMut = createApiMutation(() => ({
    mutate: () => resyncAdminCacheStale(activeDomain),
    successToast: (res) =>
      res.failed > 0
        ? m.admin_cache_resynced_partial({
            count: res.resynced,
            failed: res.failed,
          })
        : m.admin_cache_resynced_count({ count: res.resynced }),
    invalidates: invalidate.shown(cacheKey),
    errorToast: true,
  }));

  const deleteOrphansMut = createApiMutation(() => ({
    mutate: () => deleteAdminCacheOrphans(activeDomain),
    onSuccess: () => {
      showDeleteOrphansConfirm = false;
    },
    successToast: (res) =>
      res.skipped > 0
        ? m.admin_cache_purged_partial({
            count: res.deleted,
            skipped: res.skipped,
          })
        : m.admin_cache_purged_count({ count: res.deleted }),
    onError: () => {
      showDeleteOrphansConfirm = false;
    },
    invalidates: invalidate.shown(cacheKey),
    errorToast: true,
  }));

  const deleteItemMut = createApiMutation(() => ({
    mutate: (detail: AdminCacheItemDto) =>
      deleteAdminCacheItem(detail.domain, detail.id),
    onSuccess: () => {
      deleting = null;
      closeDrawer();
    },
    successToast: (_data, { title }) => m.admin_cache_deleted_item({ title }),
    onError: () => {
      deleting = null;
    },
    invalidates: invalidate.shown(cacheKey),
    errorToast: true,
  }));
</script>

<div>
  <PageHeader
    icon="database"
    title={m.admin_cache_title()}
    subtitle={m.admin_cache_subtitle()}
    back="/app/admin">
    {#snippet actions()}
      {#if v2}
        <div class="flex flex-wrap items-center gap-2.5 max-md:hidden">
          {@render bulkActions()}
        </div>
      {/if}
    {/snippet}
  </PageHeader>

  <Tabs
    swipe={false}
    class="mb-5"
    label={m.admin_cache_title()}
    tabs={domainTabs}
    current={activeDomain}
    onSelect={selectDomain} />

  <AdminFilterBar
    count={items.length}
    loading={cacheQuery.loading}
    error={!!error}
    active={activeFilters}
    onReset={resetFilters}>
    <div class="flex w-full flex-col gap-3 sm:flex-row sm:items-center">
      <input
        type="text"
        name="query"
        aria-label={m.admin_cache_search()}
        enterkeyhint="search"
        bind:value={searchInput}
        oninput={onSearchInput}
        placeholder={m.admin_cache_search()}
        class="input v2:bg-surface v2:border-transparent sm:flex-1" />
      <div class="flex items-center gap-2">
        <span
          class="text-dim v2:sm:hidden hidden text-xs font-bold tracking-wider uppercase sm:inline">
          {m.admin_cache_sort()}
        </span>
        <Combobox
          label={m.admin_cache_sort()}
          options={SORT_OPTIONS}
          values={[sort]}
          onChange={(v) => selectSort((v[0] as AdminCacheSort) ?? "stale")} />
      </div>
    </div>

    <button
      class="chip {orphansOnly ? 'chip-on' : 'v2:bg-hover'}"
      onclick={toggleOrphans}>
      {m.admin_cache_orphans_only()}
      {#if v2}<span class="text-dim font-normal">{orphanTotal}</span>{/if}
    </button>
  </AdminFilterBar>
  <!-- Bulk actions, scoped to the active domain. -->
  {#if v2}
    <div class="mb-5 flex flex-wrap gap-2.5 md:hidden">
      {@render bulkActions()}
    </div>
  {:else}
    <div class="mb-5 flex flex-wrap items-center gap-2">
      <div class="ml-auto flex flex-wrap gap-2">
        <button
          onclick={() => bulkResyncMut.mutate()}
          disabled={bulkResyncMut.loading || staleTotal === 0}
          class="btn btn-ghost btn-sm">
          <Icon
            name="refresh"
            class="h-3.5 w-3.5 {bulkResyncMut.loading ? 'animate-spin' : ''}" />
          {m.admin_cache_resync_stale()}{staleTotal})
        </button>
        <button
          onclick={() => (showDeleteOrphansConfirm = true)}
          disabled={deleteOrphansMut.loading || orphanTotal === 0}
          class="btn btn-danger btn-sm">
          <Icon name="trash" class="h-3.5 w-3.5" />
          {m.admin_cache_delete_orphans()}{orphanTotal})
        </button>
      </div>
    </div>
  {/if}

  {#if error}
    <QueryErrorBanner message={error} queryKey={cacheKey} />
  {:else if cacheQuery.loading}
    <div class="space-y-2">
      {#each { length: 6 } as _, i (i)}
        <div class="card h-16 animate-pulse"></div>
      {/each}
    </div>
  {:else if items.length === 0}
    <EmptyState>
      <p>
        {search || orphansOnly ? m.admin_no_matches() : m.admin_cache_empty()}
      </p>
      {#if activeFilters.length}<button
          class="btn btn-ghost mt-3"
          onclick={resetFilters}>
          {m.admin_filters_reset()}
        </button>{/if}
    </EmptyState>
  {:else if v2}
    <ul class="data-list">
      {#each items as item (item.id)}
        <li
          class="border-border flex min-h-17 items-center gap-4 border-b py-2 last:border-b-0">
          <a
            href={item.detailPath}
            class="group flex min-w-0 flex-1 items-center gap-4">
            {#if item.coverUrl}
              <img
                src={item.coverUrl}
                alt=""
                class="h-13 w-9 shrink-0 rounded-md object-cover"
                loading="lazy"
                decoding="async" />
            {:else}
              <span
                class="bg-surface-2 text-dim grid h-13 w-9 shrink-0 place-items-center rounded-md">
                <Icon name={domainIcon(item.domain)} class="h-4 w-4" />
              </span>
            {/if}
            <span
              class="grid min-w-0 flex-1 items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_11rem_9rem]">
              <span
                class="group-hover:text-accent truncate font-semibold transition-colors">
                {item.title}
              </span>
              <span class="text-soft text-[0.9375rem]">
                {item.referenceCount === 0
                  ? m.admin_cache_not_followed()
                  : item.referenceCount === 1
                    ? m.admin_cache_followed_one()
                    : m.admin_cache_followed_many({
                        count: formatNumber(item.referenceCount),
                      })}
              </span>
              <span
                title={formatDateTime(item.lastSyncedAt)}
                class="flex items-center gap-2 text-[0.9375rem] {item.stale
                  ? 'text-accent'
                  : 'text-soft'}">
                <span
                  class="h-2 w-2 shrink-0 rounded-full {item.stale
                    ? 'bg-btn'
                    : 'bg-success'}"></span>
                {formatRelative(item.lastSyncedAt)}
              </span>
            </span>
          </a>
          {#if item.referenceCount === 0}
            <button
              type="button"
              class="btn-icon hover:text-danger shrink-0"
              aria-label={m.admin_cache_delete_item({ title: item.title })}
              onclick={() => (deleting = item)}>
              <Icon name="trash" class="h-4.5 w-4.5" />
            </button>
          {/if}
          <button
            type="button"
            onclick={() => resyncMut.mutate(item)}
            disabled={resyncMut.loading}
            aria-label={m.admin_cache_resync_item({ title: item.title })}
            class="btn btn-ghost btn-sm shrink-0">
            <Icon
              name="refresh"
              class="h-3.5 w-3.5 {resyncMut.loading &&
              resyncMut.variables?.id === item.id
                ? 'animate-spin'
                : ''}" />
            <span class="max-sm:hidden">{m.admin_cache_resync_short()}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if cacheQuery.hasNextPage}
      <LoadMoreButton query={cacheQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {:else}
    <p class="text-dim mb-2 text-xs">
      {total}
      {m.admin_cache_titles_suffix()}
      {orphansOnly ? m.admin_cache_orphans_suffix() : ""} · {staleTotal}
      {m.admin_cache_stale_suffix()}
      {orphanTotal}
      {m.admin_cache_orphans_end()}
    </p>
    <ul class="space-y-2">
      {#each items as item (item.id)}
        <li
          animate:flip={{ duration: reduced ? 0 : 160 }}
          in:fade|global={{ duration: reduced ? 0 : 140 }}
          out:fade={{ duration: reduced ? 0 : 100 }}
          class="card hover:bg-surface-2 flex items-center gap-3 p-3 transition-colors {selected?.id ===
          item.id
            ? 'ring-accent ring-1'
            : ''}">
          <button
            type="button"
            onclick={() => (selected = item)}
            class="flex min-w-0 flex-1 items-center gap-3 text-left">
            {#if item.coverUrl}
              <img
                src={item.coverUrl}
                alt=""
                class="h-14 w-10 shrink-0 rounded object-cover"
                loading="lazy"
                decoding="async" />
            {:else}
              <div
                class="bg-surface-2 text-dim flex h-14 w-10 shrink-0 items-center justify-center rounded">
                <Icon name={domainIcon(item.domain)} class="h-4 w-4" />
              </div>
            {/if}
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-fg truncate font-semibold">{item.title}</span>
                <Pill tone="neutral" outline>
                  {item.canonicalSource}
                </Pill>
                {#if item.stale}
                  <Pill tone="accent" class="flex items-center gap-1">
                    <span class="bg-accent h-1.5 w-1.5 rounded-full"></span>
                    {m.admin_cache_stale()}
                  </Pill>
                {/if}
                {#if item.referenceCount === 0}
                  <Pill tone="neutral" outline>
                    {m.admin_cache_orphan()}
                  </Pill>
                {/if}
                {#if item.cachedLocales.length > 1}
                  <Pill
                    title={item.cachedLocales.join(", ")}
                    tone="neutral"
                    outline>
                    {item.cachedLocales.length}
                    {m.admin_cache_languages_suffix()}
                  </Pill>
                {/if}
              </div>
              <p class="timecode mt-0.5 text-xs">
                {m.admin_cache_sync()}
                {formatDateTime(item.lastSyncedAt)}
                · {item.referenceCount}
                {m.admin_accounts_suffix()}
              </p>
            </div>
          </button>
          <button
            type="button"
            onclick={(e) => {
              e.stopPropagation();
              resyncMut.mutate(item);
            }}
            disabled={resyncMut.loading}
            aria-label={m.admin_cache_resync_item({ title: item.title })}
            class="btn btn-ghost btn-sm shrink-0">
            <Icon
              name="refresh"
              class="h-3.5 w-3.5 {resyncMut.loading &&
              resyncMut.variables?.id === item.id
                ? 'animate-spin'
                : ''}" />
            <span class="hidden sm:inline">{m.admin_cache_resync_short()}</span>
          </button>
        </li>
      {/each}
    </ul>

    {#if cacheQuery.hasNextPage}
      <LoadMoreButton query={cacheQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}
</div>

{#if selected}
  <CacheItemPanel
    item={selected}
    resyncing={resyncMut.loading}
    onresync={(detail) => resyncMut.mutate(detail)}
    ondelete={(detail) => (deleting = detail)}
    onclose={closeDrawer} />
{/if}

{#if deleting}
  {@const detail = deleting}
  <ConfirmationModal
    title={m.admin_cache_delete_title()}
    work={{
      title: detail.title,
      imageUrl: detail.coverUrl,
      square: detail.domain === "MUSIC",
    }}
    message={m.admin_cache_delete_message({ title: detail.title })}
    confirmLabel={m.common_delete()}
    danger
    busy={deleteItemMut.loading}
    onConfirm={() => deleteItemMut.mutate(detail)}
    onCancel={() => (deleting = null)} />
{/if}

{#if showDeleteOrphansConfirm}
  <ConfirmationModal
    title={m.admin_cache_purge_title()}
    icon="trash"
    message={m.admin_cache_purge_message({ count: orphanTotal })}
    confirmLabel={m.common_delete()}
    danger
    busy={deleteOrphansMut.loading}
    onConfirm={() => deleteOrphansMut.mutate()}
    onCancel={() => (showDeleteOrphansConfirm = false)} />
{/if}

{#snippet bulkActions()}
  {#if orphanTotal > 0}
    <button
      type="button"
      onclick={() => (showDeleteOrphansConfirm = true)}
      disabled={deleteOrphansMut.loading}
      class="btn btn-danger">
      {m.admin_cache_delete_unused({ count: orphanTotal })}
    </button>
  {/if}
  {#if staleTotal > 0}
    <button
      type="button"
      onclick={() => bulkResyncMut.mutate()}
      disabled={bulkResyncMut.loading}
      class="btn btn-primary">
      <BusyLabel
        busy={bulkResyncMut.loading}
        done={!bulkResyncMut.error}
        busyLabel={m.admin_cache_resync_loading()}>
        {m.admin_cache_update_old({ count: staleTotal })}
      </BusyLabel>
    </button>
  {/if}
{/snippet}

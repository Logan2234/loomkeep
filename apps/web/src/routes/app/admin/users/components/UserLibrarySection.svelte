<script lang="ts">
  import { isDomainOffered } from "#lib/work/domain-availability.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import { getAdminUserLibraryStats } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain } from "@loomkeep/shared/enums";
  import {
    IMPORT_SOURCE_NAMES,
    type AdminUserLibraryKind,
    type ImportSource,
  } from "@loomkeep/shared/contracts";
  import UserLibraryModal from "./UserLibraryModal.svelte";
  import { PANEL, PANELS, panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);

  let libraryModal = $state<{
    kind: AdminUserLibraryKind;
    label: string;
    value: number;
  } | null>(null);

  const libraryStatsQuery = createApiQuery(() => ({
    key: keys.admin.userLibraryStats(user.id),
    fetch: () => getAdminUserLibraryStats(user.id),
  }));

  const libraryStats = $derived(libraryStatsQuery.data);

  const libraryTiles = $derived(
    libraryStats
      ? (
          [
            {
              kind: "movies",
              domain: Domain.MEDIA,
              label: m.media_movies(),
              value: libraryStats.movies,
            },
            {
              kind: "series",
              domain: Domain.MEDIA,
              label: m.media_series_plural(),
              value: libraryStats.series,
            },
            {
              kind: "anime",
              domain: Domain.MEDIA,
              label: m.media_anime(),
              value: libraryStats.anime,
            },
            {
              kind: "games",
              domain: Domain.GAMES,
              label: m.common_Games(),
              value: libraryStats.games,
            },
            {
              kind: "books",
              domain: Domain.BOOKS,
              label: m.common_Books(),
              value: libraryStats.books,
            },
            {
              kind: "music",
              domain: Domain.MUSIC,
              label: m.common_albums(),
              value: libraryStats.music,
            },
            {
              kind: "podcasts",
              domain: Domain.PODCASTS,
              label: m.common_Podcasts(),
              value: libraryStats.podcasts,
            },
          ] satisfies {
            kind: AdminUserLibraryKind;
            domain: Domain;
            label: string;
            value: number;
          }[]
        ).filter(({ domain }) => isDomainOffered(domain))
      : [],
  );
</script>

{#snippet allImports()}
  <a href="/app/admin/imports?account={user.id}" class="link-accent">
    {m.common_view_all()}
  </a>
{/snippet}

{#if libraryStatsQuery.error}
  <QueryErrorBanner
    class="mb-2"
    message={libraryStatsQuery.error}
    queryKey={keys.admin.userLibraryStats(user.id)} />
{/if}
{#if libraryStatsQuery.loading}
  <div class="skeleton h-24 rounded-xl"></div>
{:else if libraryStats}
  <div
    class="grid grid-cols-3 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]">
    {#each libraryTiles as stat (stat.kind)}
      <button
        type="button"
        disabled={stat.value === 0}
        onclick={() => (libraryModal = stat)}
        class="card figure-tile hover:bg-surface-2 disabled:hover:bg-surface relative border-0 px-3 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-50">
        <p
          class="font-display text-xl text-[1.375rem] leading-tight font-extrabold">
          {formatNumber(stat.value)}
        </p>
        <p class="text-soft mt-1 text-xs text-[0.95rem]">
          {stat.label}
        </p>
        {#if stat.value > 0}
          <Icon
            name="chevron-right"
            class="text-dim absolute top-4 right-3 h-4 w-4" />
        {/if}
      </button>
    {/each}
  </div>
{:else if !libraryStatsQuery.error}
  <p class="text-dim text-sm">{m.admin_users_stats_unavailable()}</p>
{/if}

<div class="mt-9 {PANELS}">
  <div class={PANEL}>
    {@render panelTitle(m.admin_user_recent())}
    {#if detail.recentAdditions.length}
      <ul class="divide-border divide-y">
        {#each detail.recentAdditions as work (work.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span class="shrink-0" style:color={DOMAINS[work.domain].accent}>
              <Icon name={DOMAINS[work.domain].icon} class="h-4.5 w-4.5" />
            </span>
            <span class="min-w-0 flex-1 truncate font-semibold">
              {#if work.href}
                <a href={work.href} class="hover:text-accent transition-colors">
                  {work.title}
                </a>
              {:else}
                {work.title}
              {/if}
            </span>
            <span class="text-soft text-sm whitespace-nowrap">
              {formatDate(work.addedAt, DATE_MEDIUM_OPTIONS)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_recent_empty()}
      </p>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(
      m.admin_user_imports(),
      detail.imports.length,
      detail.imports.length ? allImports : undefined,
    )}
    {#if detail.imports.length}
      <ul class="divide-border divide-y">
        {#each detail.imports as run (run.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full {run.status === 'FAILURE'
                ? 'bg-danger'
                : run.status === 'RUNNING'
                  ? 'bg-btn animate-pulse motion-reduce:animate-none'
                  : 'bg-success'}">
            </span>

            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {IMPORT_SOURCE_NAMES[run.sourceId as ImportSource] ??
                  run.sourceId}
              </span>
              <span class="text-soft text-sm">
                {run.status === "RUNNING"
                  ? m.admin_jobs_running()
                  : run.status === "FAILURE"
                    ? m.admin_user_import_failed({
                        count: formatNumber(run.itemCount),
                      })
                    : m.admin_user_import_done({
                        count: formatNumber(run.itemCount),
                      })}
              </span>
            </span>

            {#if run.finishedAt}
              <span class="text-soft text-sm whitespace-nowrap">
                {formatDate(run.finishedAt, DATE_MEDIUM_OPTIONS)}
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_imports_empty()}
      </p>
    {/if}
  </div>
</div>

{#if libraryModal}
  <UserLibraryModal
    userId={user.id}
    kind={libraryModal.kind}
    title={libraryModal.label}
    owner={user.displayName}
    count={libraryModal.value}
    onClose={() => (libraryModal = null)} />
{/if}

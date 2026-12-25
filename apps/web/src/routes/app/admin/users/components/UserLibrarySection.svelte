<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import { getAdminUserLibraryStats } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { formatDate, formatNumber, formatRelative } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    IMPORT_SOURCE_NAMES,
    type AdminUserLibraryKind,
    type ImportSource,
  } from "@loomkeep/shared/contracts";
  import UserLibraryModal from "./UserLibraryModal.svelte";
  import { panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);

  let libraryModal = $state<{
    kind: AdminUserLibraryKind;
    label: string;
  } | null>(null);

  const libraryStatsQuery = createApiQuery(() => ({
    key: keys.admin.userLibraryStats(user.id),
    fetch: () => getAdminUserLibraryStats(user.id),
  }));

  const libraryStats = $derived(libraryStatsQuery.data);

  const libraryTiles = $derived(
    libraryStats
      ? ([
          {
            kind: "movies",
            label: m.media_movies(),
            value: libraryStats.movies,
          },
          {
            kind: "series",
            label: m.media_series_plural(),
            value: libraryStats.series,
          },
          { kind: "anime", label: m.media_anime(), value: libraryStats.anime },
          { kind: "games", label: m.common_Games(), value: libraryStats.games },
          { kind: "books", label: m.common_Books(), value: libraryStats.books },
          {
            kind: "music",
            label: m.common_albums(),
            value: libraryStats.music,
          },
        ] satisfies {
          kind: AdminUserLibraryKind;
          label: string;
          value: number;
        }[])
      : [],
  );
</script>

{#if libraryStatsQuery.error}
  <QueryErrorBanner
    class="mb-2"
    message={libraryStatsQuery.error}
    queryKey={keys.admin.userLibraryStats(user.id)} />
{/if}
{#if libraryStatsQuery.loading}
  <div class="skeleton h-24 rounded-xl"></div>
{:else if libraryStats}
  <div class="grid grid-cols-3 gap-2 sm:grid-cols-6">
    {#each libraryTiles as stat (stat.kind)}
      <button
        type="button"
        disabled={stat.value === 0}
        onclick={() => (libraryModal = stat)}
        class="card hover:bg-surface-2 px-3 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent">
        <p class="font-display text-xl font-bold">
          {formatNumber(stat.value)}
        </p>
        <p class="text-dim text-xs">{stat.label}</p>
      </button>
    {/each}
  </div>
{:else if !libraryStatsQuery.error}
  <p class="text-dim text-sm">{m.admin_users_stats_unavailable()}</p>
{/if}

<div class="mt-3 grid gap-3 md:grid-cols-2">
  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_recent())}
    {#if detail.recentAdditions.length}
      <ul class="divide-border divide-y">
        {#each detail.recentAdditions as work (work.id)}
          <li class="flex items-center gap-3 px-4 py-2.5 text-sm">
            <Icon name={DOMAINS[work.domain].icon} class="h-4 w-4 shrink-0" />
            <span class="min-w-0 flex-1 truncate">
              {#if work.href}
                <a href={work.href} class="hover:text-accent">
                  {work.title}
                </a>
              {:else}
                {work.title}
              {/if}
            </span>
            <span class="text-dim text-xs whitespace-nowrap">
              {formatRelative(work.addedAt)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-dim px-4 py-3 text-sm">
        {m.admin_user_recent_empty()}
      </p>
    {/if}
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_imports())}
    {#if detail.imports.length}
      <ul class="divide-border divide-y">
        {#each detail.imports as run (run.id)}
          <li class="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {IMPORT_SOURCE_NAMES[run.sourceId as ImportSource] ??
                  run.sourceId}
              </span>
              <span class="text-dim text-xs">
                {m.admin_user_import_items({
                  count: formatNumber(run.itemCount),
                })} · {formatDate(run.finishedAt)}
              </span>
            </span>
            <Pill
              tone={run.status === "FAILURE" ? "danger" : "success"}
              outline
              small>
              {run.status === "FAILURE"
                ? m.common_failure()
                : m.admin_user_import_success()}
            </Pill>
          </li>
        {/each}
      </ul>
      <a
        href="/app/admin/imports?account={user.id}"
        class="link-accent border-border block border-t px-4 py-2.5 text-xs">
        {m.admin_user_imports_all()}
      </a>
    {:else}
      <p class="text-dim px-4 py-3 text-sm">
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
    onClose={() => (libraryModal = null)} />
{/if}

<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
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
    formatRelative,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    IMPORT_SOURCE_NAMES,
    type AdminUserLibraryKind,
    type ImportSource,
  } from "@loomkeep/shared/contracts";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import UserLibraryModal from "./UserLibraryModal.svelte";
  import { PANEL, PANELS, panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const v2 = isUiV2();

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
  <div class="v2:gap-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
    {#each libraryTiles as stat (stat.kind)}
      <button
        type="button"
        disabled={stat.value === 0}
        onclick={() => (libraryModal = stat)}
        class="card figure-tile hover:bg-surface-2 v2:border-0 v2:disabled:hover:bg-surface relative px-3 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent">
        <p
          class="font-display v2:text-[1.375rem] v2:leading-tight v2:font-extrabold text-xl font-bold">
          {formatNumber(stat.value)}
        </p>
        <p class="text-dim v2:text-soft v2:mt-1 v2:text-[0.95rem] text-xs">
          {stat.label}
        </p>
        {#if v2 && stat.value > 0}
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

<div class="v2:mt-9 mt-3 {PANELS}">
  <div class={PANEL}>
    {@render panelTitle(m.admin_user_recent())}
    {#if detail.recentAdditions.length}
      <ul class="divide-border divide-y">
        {#each detail.recentAdditions as work (work.id)}
          <li
            class="v2:min-h-12 v2:px-0 v2:text-[0.95rem] flex items-center gap-3 px-4 py-2.5 text-sm">
            <span
              class="shrink-0"
              style:color={v2 ? DOMAINS[work.domain].accent : undefined}>
              <Icon
                name={DOMAINS[work.domain].icon}
                class="v2:h-4.5 v2:w-4.5 h-4 w-4" />
            </span>
            <span class="v2:font-semibold min-w-0 flex-1 truncate">
              {#if work.href}
                <a href={work.href} class="hover:text-accent">
                  {work.title}
                </a>
              {:else}
                {work.title}
              {/if}
            </span>
            <span
              class="text-dim v2:text-soft v2:text-sm text-xs whitespace-nowrap">
              {v2
                ? formatDate(work.addedAt, DATE_MEDIUM_OPTIONS)
                : formatRelative(work.addedAt)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-dim v2:text-soft v2:px-0 v2:py-1.5 px-4 py-3 text-sm">
        {m.admin_user_recent_empty()}
      </p>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(
      m.admin_user_imports(),
      detail.imports.length,
      v2 && detail.imports.length ? allImports : undefined,
    )}
    {#if detail.imports.length}
      <ul class="divide-border divide-y">
        {#each detail.imports as run (run.id)}
          <li
            class="v2:min-h-12 v2:px-0 v2:text-[0.95rem] flex items-center gap-3 px-4 py-2.5 text-sm">
            {#if v2}
              <span
                class="h-2.5 w-2.5 shrink-0 rounded-full {run.status ===
                'FAILURE'
                  ? 'bg-danger'
                  : 'bg-success'}">
              </span>
            {/if}
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {IMPORT_SOURCE_NAMES[run.sourceId as ImportSource] ??
                  run.sourceId}
              </span>
              <span class="text-dim v2:text-soft v2:text-sm text-xs">
                {#if v2}
                  {run.status === "FAILURE"
                    ? m.admin_user_import_failed({
                        count: formatNumber(run.itemCount),
                      })
                    : m.admin_user_import_done({
                        count: formatNumber(run.itemCount),
                      })}
                {:else}
                  {m.admin_user_import_items({
                    count: formatNumber(run.itemCount),
                  })} · {formatDate(run.finishedAt)}
                {/if}
              </span>
            </span>
            {#if v2}
              <span class="text-soft text-sm whitespace-nowrap">
                {formatDate(run.finishedAt, DATE_MEDIUM_OPTIONS)}
              </span>
            {:else}
              <Pill
                tone={run.status === "FAILURE" ? "danger" : "success"}
                outline
                small>
                {run.status === "FAILURE"
                  ? m.common_failure()
                  : m.admin_user_import_success()}
              </Pill>
            {/if}
          </li>
        {/each}
      </ul>
      {#if !v2}
        <a
          href="/app/admin/imports?account={user.id}"
          class="link-accent border-border block border-t px-4 py-2.5 text-xs">
          {m.admin_user_imports_all()}
        </a>
      {/if}
    {:else}
      <p class="text-dim v2:text-soft v2:px-0 v2:py-1.5 px-4 py-3 text-sm">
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

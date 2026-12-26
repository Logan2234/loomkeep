<script lang="ts">
  import type { ImportHistoryRunDto } from "#lib/api/generated/contracts.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { getImportHistory } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { importRunFigures } from "#lib/import/import-presentation.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { Domain } from "@loomkeep/shared/enums";

  const historyQuery = createPagedQuery(() => ({
    key: keys.import.history(),
    fetch: getImportHistory,
  }));
  const runs = $derived(historyQuery.data);

  function sourceLabel(sourceId: ImportHistoryRunDto["sourceId"]): string {
    return IMPORTS_DEFINITION[sourceId]?.label ?? sourceId;
  }

  // Runs older than the figures only kept a sentence, which repeats the count.
  function figuresOf(run: ImportHistoryRunDto): string | null {
    return !run.tiles && run.summary?.startsWith(`${run.itemCount} `)
      ? null
      : importRunFigures(run);
  }

  function domainLabel(domain: Domain | null): string | null {
    return domain ? DOMAINS[domain].label : null;
  }
</script>

<div class="v2:max-w-none max-w-3xl">
  <PageHeader
    icon="download"
    title={m.settings_import_history_title()}
    back="/app/settings/import"
    class="mb-6" />

  {#if historyQuery.loading}
    <CardRowSkeleton count={4} />
  {:else if historyQuery.error}
    <Banner variant="error">{historyQuery.error}</Banner>
  {:else if runs.length === 0}
    <EmptyState art="import" title={m.settings_import_history_empty_title()}>
      <p class="text-sm">{m.settings_import_history_empty_body()}</p>
    </EmptyState>
  {:else}
    <ul class={isUiV2() ? "setting-list" : "flex flex-col gap-2.5"}>
      {#each runs as run (run.id)}
        {@const succeeded = run.status === "SUCCESS"}
        {@const domain = domainLabel(run.domain)}
        {@const figures = figuresOf(run)}
        <li class="inset-card v2:gap-4 flex items-start gap-3 p-4">
          <span class="setting-mark">
            <Icon
              name={run.domain ? DOMAINS[run.domain].icon : "download"}
              class="v2:mt-0 mt-0.5 h-5 w-5 shrink-0 {succeeded
                ? 'v2:text-soft text-accent'
                : 'text-danger'}" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="font-semibold">{sourceLabel(run.sourceId)}</span>
              {#if domain}
                <span class="text-dim text-sm">{domain}</span>
              {/if}
              {#if run.overwrite}
                <span class="text-warning text-xs font-semibold">
                  {m.settings_import_history_overwrite()}
                </span>
              {/if}
            </div>
            <p class="text-dim mt-0.5 text-sm">
              <RelativeTime iso={run.finishedAt} />
              {#if succeeded}
                <span aria-hidden="true"> · </span>
                {run.itemCount === 1
                  ? m.settings_import_history_items_one({
                      count: run.itemCount,
                    })
                  : m.settings_import_history_items_many({
                      count: run.itemCount,
                    })}
              {/if}
            </p>
            {#if figures}
              <p class="text-dim mt-1 text-sm">{figures}</p>
            {/if}
          </div>
          <span
            class:v2:hidden={succeeded}
            class="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold {succeeded
              ? 'bg-success/10 text-success'
              : 'bg-danger/10 text-danger'}">
            {succeeded
              ? m.settings_import_history_success()
              : m.common_failure()}
          </span>
        </li>
      {/each}
    </ul>

    {#if historyQuery.hasNextPage}
      <div class="mt-5 flex justify-center">
        <LoadMoreButton query={historyQuery} class="btn btn-ghost" />
      </div>
    {/if}
  {/if}
</div>

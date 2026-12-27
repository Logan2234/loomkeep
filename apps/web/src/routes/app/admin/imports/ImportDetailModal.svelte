<script lang="ts">
  import type { AdminImportDetailDto } from "#lib/api/generated/contracts.js";
  import { getAdminImportDetail } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import {
    importReportLabel,
    importRunFigures,
  } from "#lib/import/import-presentation.js";
  import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";
  import { formatDateTime, formatDurationMs } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { IMPORT_SOURCE_BRANDS } from "#lib/constants/import-sources.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import type { ImportSource } from "@loomkeep/shared/contracts";
  let { id, onclose }: { id: string; onclose: () => void } = $props();
  const query = createApiQuery<AdminImportDetailDto>(() => ({
    key: keys.admin.importDetail(id),
    fetch: () => getAdminImportDetail(id),
    refetchInterval: (data) => (data?.status === "RUNNING" ? 5000 : false),
  }));
  const run = $derived(query.data);

  const source = $derived(
    run
      ? (IMPORTS_DEFINITION[run.sourceId as ImportSource]?.label ??
          run.sourceId)
      : "",
  );
  const brand = $derived(
    run && IMPORT_SOURCE_BRANDS[run.sourceId as ImportSource],
  );
  const failed = $derived(run?.status === "FAILURE");

  // The outcome is the title, the rest of the run its line.
  const title = $derived.by(() => {
    if (!run) return m.admin_imports_details();
    if (run.phase === "analyze")
      return m.admin_imports_title_analyzing({ source });
    if (run.status === "RUNNING")
      return m.admin_imports_title_running({ source });
    return failed
      ? m.admin_imports_title_failed({ source })
      : m.admin_imports_title_done({ source });
  });
  const line = $derived.by(() => {
    if (!run) return undefined;
    const account = run.identifier ?? m.admin_deleted_account();
    const date = formatDateTime(run.startedAt);
    return run.finishedAt
      ? m.admin_imports_line({
          account,
          date,
          duration: formatDurationMs(
            new Date(run.finishedAt).getTime() -
              new Date(run.startedAt).getTime(),
          ),
        })
      : m.admin_imports_line_running({ account, date });
  });
  type ItemState = "selected" | "ignored" | "unresolved";
  let activeState = $state<ItemState>("selected");
  let visible = $state(100);
  const labels = {
    selected: m.admin_imports_selected,
    ignored: m.admin_imports_ignored,
    unresolved: m.admin_imports_unresolved,
  };
  const states: ItemState[] = ["selected", "ignored", "unresolved"];
  const tabs = $derived(
    states.map((value) => {
      const count =
        run?.details?.items.filter((item) => item.state === value).length ?? 0;
      return { value, label: labels[value](), count };
    }),
  );
  const STATE_MARK = {
    selected: { icon: "check", tone: "bg-success/15 text-success" },
    ignored: { icon: "minus", tone: "bg-surface-2 text-dim" },
    unresolved: { icon: "question", tone: "bg-accent/15 text-accent" },
  } as const;
  const items = $derived(
    run?.details?.items.filter((item) => item.state === activeState) ?? [],
  );
  function selectState(next: ItemState) {
    activeState = next;
    visible = 100;
  }
</script>

{#snippet mark()}
  {#if run}
    <span
      class="bg-surface-2 text-soft grid h-11 w-11 shrink-0 place-items-center rounded-xl">
      {#if brand}
        <ProviderMark {brand} decorative class="h-6 w-6" />
      {:else}
        <Icon name="download" class="h-5 w-5" />
      {/if}
    </span>
  {/if}
{/snippet}

<Modal
  {title}
  description={line}
  leading={run ? mark : undefined}
  actions={undefined}
  {onclose}
  wide>
  {#if query.error}<Banner variant="error">{query.error}</Banner>
  {:else if query.loading}<p role="status">{m.common_loading()}</p>
  {:else if run}
    {@render outcome(run)}
  {/if}
</Modal>

{#snippet outcome(run: AdminImportDetailDto)}
  {@const figures = importRunFigures(run)}
  <!-- An older failure keeps its reason in its figures. -->
  {@const reason = run.error ?? (failed ? figures : null)}
  {#if reason}
    <div class="bg-danger/12 flex items-start gap-3 rounded-[14px] px-4 py-3.5">
      <Icon name="warning" class="text-danger mt-0.5 h-5 w-5 shrink-0" />
      <p class="min-w-0 font-semibold break-words whitespace-pre-wrap">
        {reason}
      </p>
    </div>
  {/if}
  {#if run.details?.report}
    <ul
      class="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2.5 {reason
        ? 'mt-3'
        : ''}">
      {#each run.details.report.tiles as tile, i (i)}
        <li class="bg-bg rounded-[14px] px-4 py-3">
          <strong
            class="font-display block text-2xl leading-tight font-extrabold">
            {tile.value}
          </strong>
          <span class="text-dim text-sm">{importReportLabel(tile)}</span>
        </li>
      {/each}
    </ul>
  {:else if figures && figures !== reason}
    <p class="text-soft {reason ? 'mt-3' : ''}">{figures}</p>
  {/if}
  {#if run.overwrite}
    <p class="text-dim mt-3 text-sm">{m.admin_imports_overwrite_help()}</p>
  {/if}
  {#if run.details}
    <Tabs
      swipe={false}
      class="mt-5 mb-3"
      {tabs}
      current={activeState}
      onSelect={selectState}
      label={m.common_status()}
      idPrefix="admin-import-detail" />
    <TabPanels current={activeState} idPrefix="admin-import-detail">
      {#if items.length > 0}
        <ul class="bg-bg divide-border divide-y rounded-[14px] px-4">
          {#each items.slice(0, visible) as item, i (i)}
            {@const { icon, tone } = STATE_MARK[activeState]}
            <li class="flex items-center gap-3 py-2.5">
              <span
                class="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-lg {tone}">
                <Icon name={icon} class="h-4 w-4" />
              </span>
              <span class="min-w-0 break-words">{item.title}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-dim py-3">{m.admin_no_data()}</p>
      {/if}
      {#if items.length > visible}
        <button class="btn btn-ghost mt-3" onclick={() => (visible += 100)}>
          {m.common_load_more()}
        </button>
      {/if}
    </TabPanels>
    <p class="text-dim mt-4 text-sm">{m.admin_imports_selection_help()}</p>
  {:else}
    <p class="text-dim mt-4 text-sm">
      {run.phase === "analyze"
        ? m.import_analyzing()
        : m.admin_imports_legacy_details()}
    </p>
  {/if}
{/snippet}

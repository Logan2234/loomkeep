<script lang="ts">
  import DateRangeField from "#lib/ui/DateRangeField.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { AdminImportRunDto } from "#lib/api/generated/contracts.js";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import AdminFilterBar from "../AdminFilterBar.svelte";
  import ImportDetailModal from "./ImportDetailModal.svelte";
  import {
    importRunFigures,
    importSourceLabel,
  } from "#lib/import/import-presentation.js";
  import Banner from "#lib/ui/Banner.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import OverviewFigure from "../OverviewFigure.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import {
    getAdminImportRuns,
    getAdminImportSummary,
  } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import UserSelector from "#lib/social/UserSelector.svelte";
  import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatDateTime,
    formatDurationMs,
    formatNumber,
    formatPercent,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { AdminImportStatus } from "@loomkeep/shared/contracts";

  // Combobox options carry an empty-value "all" entry so a single-select clears
  // back to unfiltered.
  const SOURCE_OPTIONS = [
    { label: m.admin_imports_all_sources(), value: "" },
    ...Object.entries(IMPORTS_DEFINITION).map(([source, description]) => ({
      label: description.label,
      value: source,
    })),
  ];
  const STATUS_OPTIONS = [
    { label: m.admin_all_statuses(), value: "" },
    { label: m.admin_successful(), value: "SUCCESS" },
    { label: m.common_failure(), value: "FAILURE" },
    { label: m.admin_jobs_running(), value: "RUNNING" },
  ];
  const STATUS_LABELS: Record<AdminImportStatus, string> = {
    SUCCESS: m.admin_successful(),
    FAILURE: m.common_failure(),
    RUNNING: m.admin_jobs_running(),
  };

  const STATUS_DOTS: Record<AdminImportStatus, string> = {
    SUCCESS: "bg-success",
    FAILURE: "bg-danger",
    RUNNING: "bg-btn",
  };

  let datesOpen = $state(false);

  const activeSource = $derived(page.url.searchParams.get("source") ?? "");
  const activeStatus = $derived(page.url.searchParams.get("status") ?? "");
  let selectedRun = $state<string | null>(null);
  const from = $derived(page.url.searchParams.get("from") ?? "");
  const to = $derived(page.url.searchParams.get("to") ?? "");
  const datesShown = $derived(datesOpen || !!from || !!to);
  function dateBoundary(value: string, inclusiveEnd = false) {
    if (!value) return undefined;
    const date = new Date(value + "T00:00:00");
    if (Number.isNaN(date.getTime())) return undefined;
    if (inclusiveEnd) date.setDate(date.getDate() + 1);
    return date.toISOString();
  }
  const accountId = $derived(page.url.searchParams.get("account") || null);
  function changeFilters(updates: Record<string, string | null>) {
    void goto(withSearchParams(page.url, updates), {
      reset: false,
    });
  }
  function resetFilters() {
    changeFilters({
      source: null,
      status: null,
      account: null,
      from: null,
      to: null,
    });
  }
  const activeFilters = $derived([
    ...(from
      ? [
          {
            label:
              m.admin_date_from() + " " + formatDate(from, DATE_MEDIUM_OPTIONS),
            remove: () => changeFilters({ from: null }),
          },
        ]
      : []),
    ...(to
      ? [
          {
            label:
              m.admin_date_to() + " " + formatDate(to, DATE_MEDIUM_OPTIONS),
            remove: () => changeFilters({ to: null }),
          },
        ]
      : []),
    ...(activeSource
      ? [
          {
            label: importSourceLabel(activeSource),
            remove: () => changeFilters({ source: null }),
          },
        ]
      : []),
    ...(activeStatus
      ? [
          {
            label:
              STATUS_LABELS[activeStatus as AdminImportStatus] ?? activeStatus,
            remove: () => changeFilters({ status: null }),
          },
        ]
      : []),
    ...(accountId
      ? [
          {
            label: m.common_account(),
            remove: () => changeFilters({ account: null }),
          },
        ]
      : []),
  ]);

  const runsQuery = createPagedQuery(() => ({
    key: keys.admin.importRuns({
      source: activeSource,
      status: activeStatus,
      userId: accountId,
      from,
      to,
    }),
    fetch: (page) =>
      getAdminImportRuns({
        source: activeSource || undefined,
        status: (activeStatus || undefined) as AdminImportStatus | undefined,
        userId: accountId ?? undefined,
        from: dateBoundary(from),
        to: dateBoundary(to, true),
        page,
      }),
    refetchInterval: 5000,
  }));
  const runs = $derived(runsQuery.data);
  const error = $derived(runsQuery.error);

  // The summary covers the whole log, so it is loaded once and never re-queried
  // when a filter changes — it would otherwise contradict its own page header.
  const summaryQuery = createApiQuery(() => ({
    key: keys.admin.importSummary(),
    fetch: getAdminImportSummary,
  }));
  const summary = $derived(summaryQuery.data);

  function outcome(run: AdminImportRunDto): string {
    if (run.status === "FAILURE") return run.error ?? m.common_failure();
    if (run.status === "RUNNING") {
      if (run.phase === "analyze") return m.import_analyzing();
      return run.progress?.total
        ? m.admin_imports_progress({
            done: run.progress.done,
            total: run.progress.total,
          })
        : m.admin_jobs_running();
    }
    return (
      importRunFigures(run) ??
      m.admin_user_import_items({ count: formatNumber(run.itemCount) })
    );
  }

  function durationLabel(run: AdminImportRunDto): string {
    if (!run.finishedAt) return m.admin_jobs_running();
    const ms =
      new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime();
    return formatDurationMs(ms);
  }
</script>

<div>
  <PageHeader
    icon="download"
    title={m.admin_imports_title()}
    subtitle={m.admin_imports_subtitle()}
    back="/app/admin" />

  {#if summaryQuery.error}<Banner variant="error" class="mb-4">
      {summaryQuery.error}
    </Banner>{/if}
  {#if summary}
    {@const top = summary.bySource[0]}
    <div class="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <OverviewFigure
        value={formatNumber(summary.total)}
        label={m.admin_imports_title()}
        hint={m.admin_imports_succeeded({
          count: formatNumber(summary.success),
        })} />
      <OverviewFigure
        value={formatNumber(summary.failure)}
        label={m.admin_failures()}
        tone={summary.failure > 0 ? "danger" : undefined}
        hint={summary.successPercent === null
          ? undefined
          : formatPercent(100 - summary.successPercent)} />
      <OverviewFigure
        value={formatNumber(
          summary.bySource.reduce((sum, { items }) => sum + items, 0),
        )}
        label={m.admin_imports_works()} />
      {#if top}
        <OverviewFigure
          href="/app/admin/stats?tab=catalogue"
          value={importSourceLabel(top.sourceId)}
          label={m.admin_imports_top_source()}
          hint={m.admin_user_import_items({
            count: formatNumber(top.items),
          })} />
      {/if}
    </div>
  {:else if summaryQuery.loading}
    <div class="animate-pulse">
      <KpiStripSkeleton count={4} />
      <RankBarsSkeleton
        count={3}
        titleClass="skeleton h-3 w-2/5 rounded"
        labelClass="skeleton h-4 w-2/5 rounded"
        withValue={false} />
    </div>
  {/if}

  <AdminFilterBar
    count={runs.length}
    loading={runsQuery.loading}
    error={!!error}
    active={activeFilters}
    onReset={resetFilters}>
    <Combobox
      label={m.admin_imports_all_sources()}
      options={SOURCE_OPTIONS}
      values={activeSource ? [activeSource] : []}
      onChange={(v) => changeFilters({ source: v[0] || null })} />
    <Combobox
      label={m.admin_all_statuses()}
      options={STATUS_OPTIONS}
      values={activeStatus ? [activeStatus] : []}
      onChange={(v) => changeFilters({ status: v[0] || null })} />
    <UserSelector
      value={accountId}
      onChange={(id) => changeFilters({ account: id })} />
    {#if !layout.compact}
      <DateRangeField
        {from}
        {to}
        emptyLabel={m.admin_all_dates()}
        onchange={(first, last) =>
          changeFilters({ from: first || null, to: last || null })} />
    {:else}
      <button
        type="button"
        class="btn btn-ghost min-h-10.5 px-3.5 text-sm"
        aria-expanded={datesShown}
        onclick={() => (datesOpen = !datesShown)}>
        {m.admin_all_dates()}
      </button>
    {/if}
    {#if layout.compact && datesShown}
      <label class="text-dim flex items-center gap-2 text-sm">
        {m.admin_date_from()}<input
          class="input"
          type="date"
          value={from}
          max={to || undefined}
          onchange={(event) =>
            changeFilters({ from: event.currentTarget.value || null })} />
      </label>
      <label class="text-dim flex items-center gap-2 text-sm">
        {m.admin_date_to()}<input
          class="input"
          type="date"
          value={to}
          min={from || undefined}
          onchange={(event) =>
            changeFilters({ to: event.currentTarget.value || null })} />
      </label>
    {/if}
  </AdminFilterBar>

  {#if error}
    <Banner variant="error" class="mb-4">{error}</Banner>
  {:else if runsQuery.loading}
    <div class="space-y-2">
      {#each { length: 6 } as _, i (i)}
        <div class="card animate-pulse p-3.5">
          <div class="flex items-center gap-2">
            <div class="skeleton h-6 w-16 rounded-full"></div>
            <div class="skeleton h-4 w-20 rounded"></div>
            <div class="skeleton h-4 w-40 rounded"></div>
            <div class="skeleton ml-auto h-3 w-24 rounded"></div>
          </div>
          <div class="skeleton mt-3 h-3 w-3/5 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if runs.length === 0}
    <EmptyState>
      <p>{activeFilters.length ? m.admin_no_matches() : m.admin_no_data()}</p>
      {#if activeFilters.length}<button
          class="btn btn-ghost mt-3"
          onclick={resetFilters}>
          {m.admin_filters_reset()}
        </button>{/if}
    </EmptyState>
  {:else}
    <ul class="data-list">
      {#each runs as run (run.id)}
        <li
          class="border-border @container relative flex min-h-14 items-center gap-4 border-b py-2 last:border-b-0">
          <div
            class="grid min-w-0 flex-1 items-center gap-x-4 text-[0.9375rem] @min-[660px]:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1.3fr)_5rem_7rem]">
            <!-- The whole line opens the details; the account link sits above it. -->
            <button
              type="button"
              onclick={() => (selectedRun = run.id)}
              class="flex items-center gap-3 text-left text-base font-semibold after:absolute after:inset-0">
              <span
                class="h-2.5 w-2.5 shrink-0 rounded-full {STATUS_DOTS[
                  run.status
                ]}"></span>
              {importSourceLabel(run.sourceId)}
              <span class="sr-only">
                {STATUS_LABELS[run.status]}, {m.admin_imports_details()}
              </span>
            </button>
            <span class="text-soft truncate pl-5.5 @min-[660px]:pl-0">
              {#if run.userId && run.identifier}
                <a
                  href="/app/admin/users?q={encodeURIComponent(run.identifier)}"
                  class="hover:text-fg relative z-1 hover:underline"
                  title={m.admin_view_account()}>
                  {run.identifier}
                </a>
              {:else}
                {run.identifier ?? m.admin_deleted_account()}
              {/if}
            </span>
            <span
              class="pl-5.5 wrap-anywhere @min-[660px]:pl-0 {run.status ===
              'FAILURE'
                ? 'text-danger'
                : 'text-soft'}">
              {outcome(run)}{#if run.overwrite}<span class="text-accent">
                  , {m.admin_imports_overwrite().toLowerCase()}
                </span>{/if}
            </span>
            <span class="text-dim hidden @min-[660px]:block">
              {durationLabel(run)}
            </span>
            <span
              class="text-dim pl-5.5 @min-[660px]:pl-0 @min-[660px]:text-right">
              <time
                datetime={run.startedAt}
                title={formatDateTime(run.startedAt)}>
                {formatDate(run.startedAt, DATE_MEDIUM_OPTIONS)}
              </time>
            </span>
          </div>
          <Icon name="chevron-right" class="text-dim h-4 w-4 shrink-0" />
        </li>
      {/each}
    </ul>

    {#if runsQuery.hasNextPage}
      <LoadMoreButton query={runsQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}
</div>

{#if selectedRun}<ImportDetailModal
    id={selectedRun}
    onclose={() => (selectedRun = null)} />{/if}

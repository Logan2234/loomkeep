<script lang="ts">
  import ReportDecisionModal from "./ReportDecisionModal.svelte";
  import {
    type DecisionDraft,
    type DecisionMode,
    decisionFor,
    draftFor,
    suspensionEnd,
  } from "./report-decision";
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { ReportDto } from "#lib/api/generated/contracts.js";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { typedEntries } from "#lib/ui/object.js";
  import { reportTargetLabel } from "#lib/reports/report-target-label.js";

  import { labeledOptions } from "#lib/ui/options.js";

  import { type ReportResolution } from "@loomkeep/shared/contracts";

  import AdminFilterBar from "../AdminFilterBar.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ReportCard from "./ReportCard.svelte";
  import ReportHistory from "./ReportHistory.svelte";
  import { withSearchParams, enumParam } from "#lib/shell/url-params.js";
  import {
    getAdminReports,
    getAdminReportsSummary,
    resolveAdminReport,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import SectionLabel from "#lib/stats/SectionLabel.svelte";
  import UserSelector from "#lib/social/UserSelector.svelte";
  import {
    REPORT_CATEGORY_LABELS,
    REPORT_MOTIF_LABELS,
    REPORT_PROFILE_PART_LABELS,
    REPORT_STATUS_TONES,
    REPORT_STATUS_LABELS,
    REPORT_TARGET_LABELS,
  } from "#lib/constants/report-labels.js";
  import { formatDateTime, formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ReportStatus } from "@loomkeep/shared/enums";
  import { flip } from "svelte/animate";
  import { SvelteSet } from "svelte/reactivity";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { fade } from "svelte/transition";

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
  const STATUS_OPTIONS = [
    { label: m.common_pending(), value: "PENDING" },
    ...labeledOptions(
      REPORT_STATUS_LABELS,
      (Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).filter(
        (s) => s !== "PENDING",
      ),
    ),
  ];

  // The V2 keeps the queue in sight and lists what was decided below it, so its
  // `status` picks among those.
  const activeStatus = $derived(
    v2
      ? "PENDING"
      : enumParam(
          page.url.searchParams,
          "status",
          typedEntries(REPORT_STATUS_LABELS).map(([key]) => key),
          "PENDING",
        ),
  );
  const reporterId = $derived(page.url.searchParams.get("reporter") || null);

  function changeFilters(updates: Record<string, string | null>) {
    void goto(withSearchParams(page.url, updates), {
      reset: false,
    });
  }

  function resetFilters() {
    changeFilters({ status: null, reporter: null });
  }
  const activeFilters = $derived([
    ...(activeStatus !== "PENDING"
      ? [
          {
            label: REPORT_STATUS_LABELS[activeStatus],
            remove: () => changeFilters({ status: null }),
          },
        ]
      : []),
    ...(reporterId
      ? [
          {
            label: m.admin_reports_all_authors(),
            remove: () => changeFilters({ reporter: null }),
          },
        ]
      : []),
  ]);
  const reportsKey = $derived(
    keys.admin.reports({ status: activeStatus, reporterId }),
  );

  const reportsQuery = createPagedQuery(() => ({
    key: reportsKey,
    fetch: (page) =>
      getAdminReports({
        status: activeStatus,
        page,
        reporterId: reporterId ?? undefined,
      }),
    refetchInterval: 30_000,
  }));
  // A decision stays hidden, not applied, while its undo toast shows.
  const settledReportIds = new SvelteSet<string>();
  const reports = $derived(
    reportsQuery.data.filter((r) => !settledReportIds.has(r.id)),
  );
  const error = $derived(reportsQuery.error);

  const summaryQuery = createApiQuery(() => ({
    key: keys.admin.reportsSummary(),
    fetch: getAdminReportsSummary,
    refetchInterval: 30_000,
  }));
  const summary = $derived(summaryQuery.data);

  const resolveMut = createApiMutation(() => ({
    mutate: (args: { id: string; status: ReportResolution }) =>
      resolveAdminReport(args.id, args.status),
    onError: (_err: unknown, args: { id: string }) =>
      settledReportIds.delete(args.id),
    invalidates: invalidate.adminReports(),
    errorToast: true,
  }));

  function resolve(id: string, status: ReportResolution) {
    deferUndoable({
      message:
        status === "RESOLVED"
          ? m.admin_reports_resolved_toast()
          : m.admin_reports_dismissed_toast(),
      hide: () => settledReportIds.add(id),
      restore: () => settledReportIds.delete(id),
      commit: () => resolveMut.mutate({ id, status }),
    });
  }

  let takeDownTarget = $state<ReportDto | null>(null);
  let decisionMode = $state<DecisionMode>("take-down");
  let draft = $state<DecisionDraft | null>(null);
  const suspendUntil = $derived(draft && suspensionEnd(draft));

  type Decision = { report: ReportDto; apply: () => Promise<void> };
  const takeDownMut = createApiMutation(() => ({
    mutate: (decision: Decision) => decision.apply(),
    // Back in its modal, as filled in, with what the API refused.
    onError: (_err: unknown, { report }: Decision) => {
      settledReportIds.delete(report.id);
      takeDownTarget = report;
    },
    invalidates: invalidate.adminReports(),
    coveredFields: ["reasonText", "legalBasis", "tosClause"],
  }));

  // The confirmation is the modal itself; the undo is a second chance, as
  // the measure notifies the author the moment it applies.
  function decide(report: ReportDto, draft: DecisionDraft) {
    const apply = decisionFor(report, decisionMode, draft, suspendUntil);
    takeDownMut.reset();
    takeDownTarget = null;
    deferUndoable({
      message: m.admin_reports_decision_toast(),
      hide: () => settledReportIds.add(report.id),
      restore: () => settledReportIds.delete(report.id),
      commit: () => takeDownMut.mutate({ report, apply }),
    });
  }

  function openTakeDown(r: ReportDto, mode: DecisionMode = "take-down") {
    takeDownTarget = r;
    decisionMode = mode;
    draft = draftFor(r);
    takeDownMut.reset();
  }

  // A report row's action buttons disable while either mutation is in
  // flight *for that row* — the two share this rather than each carrying
  // its own row-keyed pending state.
  const rowBusy = (id: string): boolean =>
    (resolveMut.loading && resolveMut.variables?.id === id) ||
    (takeDownMut.loading && takeDownMut.variables?.report.id === id);

  const kpis = $derived(
    summary
      ? [
          {
            value: formatNumber(summary.pending),
            label: m.common_pending(),
            alert: summary.pending > 0,
          },
          {
            value: formatNumber(summary.resolved),
            label: m.admin_social_reports_resolved(),
          },
          {
            value: formatNumber(summary.dismissed),
            label: m.admin_reports_dismissed(),
          },
          {
            value:
              summary.medianResolutionHours === null
                ? m.admin_metric_no_sample()
                : String(summary.medianResolutionHours),
            unit: summary.medianResolutionHours === null ? undefined : "h",
            label: m.admin_social_reports_median_delay(),
          },
          {
            value:
              summary.foundedPercent === null
                ? m.admin_metric_no_sample()
                : String(summary.foundedPercent),
            unit: summary.foundedPercent === null ? undefined : "%",
            label: m.admin_reports_upheld(),
          },
        ]
      : [],
  );

  const reporterBars = $derived(
    (summary?.topReporters ?? []).map((r) => ({
      label: `@${r.username}`,
      value: r.reports,
    })),
  );
</script>

<div>
  <PageHeader
    icon="flag"
    title={m.admin_social_reports_title()}
    back="/app/admin" />

  {#if !appConfig.socialEnabled}<Banner variant="info" class="mb-4">
      {m.admin_social_disabled()}
    </Banner>{/if}
  {#if summaryQuery.error}<QueryErrorBanner
      message={summaryQuery.error}
      queryKey={keys.admin.reportsSummary()} />{/if}
  {#if summary}
    <KpiStrip tiles={kpis} />
    {#if reporterBars.length > 0 && !v2}
      <div class="card mb-5 p-4">
        <SectionLabel label={m.admin_reports_top_reporters()} class="mb-3" />
        <RankBars items={reporterBars} />
      </div>
    {/if}
  {:else if summaryQuery.loading}
    <div class="animate-pulse">
      <KpiStripSkeleton count={5} />
      <RankBarsSkeleton count={4} />
    </div>
  {/if}

  {#if v2}
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-xl font-semibold">
        {m.admin_attention()}
        {#if summary}
          <span class="text-soft ml-1 text-base font-normal">
            {summary.pending}
          </span>
        {/if}
      </h2>
      <UserSelector
        value={reporterId}
        label={m.admin_reports_all_authors()}
        searchPlaceholder={m.admin_reports_author_search()}
        onChange={(id) => changeFilters({ reporter: id })} />
    </div>
  {:else}
    <AdminFilterBar
      count={reports.length}
      loading={reportsQuery.loading}
      error={!!error}
      active={activeFilters}
      onReset={resetFilters}>
      <Combobox
        label={m.common_status()}
        options={STATUS_OPTIONS}
        values={[activeStatus]}
        onChange={(v) =>
          changeFilters({
            status: v[0] && v[0] !== "PENDING" ? v[0] : null,
          })} />
      <UserSelector
        value={reporterId}
        label={m.admin_reports_all_authors()}
        searchPlaceholder={m.admin_reports_author_search()}
        onChange={(id) => changeFilters({ reporter: id })} />
    </AdminFilterBar>
  {/if}

  {#if error}
    <QueryErrorBanner message={error} queryKey={reportsKey} />
  {:else if reportsQuery.loading}
    <div class="space-y-2">
      {#each { length: 4 } as _, i (i)}
        <div class="card animate-pulse p-3.5">
          <div class="flex items-center gap-2">
            <div class="skeleton h-6 w-20 rounded-full"></div>
            <div class="skeleton h-3 w-16 rounded"></div>
            <div class="skeleton h-6 w-52 rounded-full"></div>
            <div class="skeleton ml-auto h-3 w-28 rounded"></div>
          </div>
          <div class="skeleton mt-3 h-4 w-4/5 rounded"></div>
          <div class="skeleton mt-2 h-3 w-2/5 rounded"></div>
          <div class="mt-3 flex gap-2">
            <div class="skeleton h-8 w-32 rounded-lg"></div>
            <div class="skeleton h-8 w-28 rounded-lg"></div>
            <div class="skeleton h-8 w-20 rounded-lg"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if reports.length === 0 && v2}
    <p class="text-soft py-3">{m.admin_reports_queue_empty()}</p>
  {:else if reports.length === 0}
    <EmptyState>
      <p>
        {activeFilters.length
          ? m.admin_no_matches()
          : m.admin_no_matching_reports()}
      </p>
      {#if activeFilters.length}<button
          class="btn btn-ghost mt-3"
          onclick={resetFilters}>
          {m.admin_filters_reset()}
        </button>{/if}
    </EmptyState>
  {:else}
    <ul class="v2:space-y-4 space-y-2">
      {#each reports as r (r.id)}
        <li
          animate:flip={{ duration: reduced ? 0 : 160 }}
          in:fade|global={{ duration: reduced ? 0 : 140 }}
          out:fade={{ duration: reduced ? 0 : 100 }}
          class={v2 ? "" : "card p-3.5"}>
          {#if v2}
            <ReportCard
              report={r}
              busy={rowBusy(r.id)}
              onMeasure={(mode) => openTakeDown(r, mode)}
              onResolve={(status) => resolve(r.id, status)} />
          {:else}
            <div class="flex flex-wrap items-center gap-2">
              <Pill tone={REPORT_STATUS_TONES[r.status]}>
                {REPORT_STATUS_LABELS[r.status]}
              </Pill>
              <span class="text-dim text-xs">
                {REPORT_TARGET_LABELS[r.targetType]}
                {#if r.profilePart}
                  · {REPORT_PROFILE_PART_LABELS[r.profilePart]}
                {/if}
              </span>
              {#if r.category}
                <span class="chip text-xs">
                  {REPORT_CATEGORY_LABELS[r.category]}
                  {#if r.motif}· {REPORT_MOTIF_LABELS[r.motif]}{/if}
                </span>
              {/if}
              {#if r.target?.editedAfterReport}
                <Pill tone="warning">
                  {m.admin_reports_edited_after_report()}
                </Pill>
              {/if}
              {#if r.targetOwner && r.targetOwner.reportCount > 1}
                <a
                  href="/app/admin/users?q={r.targetOwner.username}"
                  class="chip text-xs transition-colors hover:underline">
                  {m.admin_reports_owner_report_count({
                    count: r.targetOwner.reportCount,
                  })}
                </a>
              {/if}
              <span class="text-dim ml-auto text-xs">
                {formatDateTime(r.createdAt)}
              </span>
            </div>

            {#if r.target}
              <p class="mt-1.5 text-sm">
                {#if r.target.targetOwnerUsername}
                  <a
                    href="/app/admin/users?q={r.target.targetOwnerUsername}"
                    class="font-semibold hover:underline">
                    @{r.target.targetOwnerUsername}
                  </a>
                  {#if reportTargetLabel(r.targetType, r.target)}·
                  {/if}
                {/if}
                {#if r.target.href}
                  <a href={r.target.href} class="hover:underline">
                    {reportTargetLabel(r.targetType, r.target)}
                  </a>
                {:else}
                  {reportTargetLabel(r.targetType, r.target)}
                {/if}
              </p>
              {#if r.target.context?.length}
                <ol
                  class="border-border bg-surface-2/50 mt-2 space-y-1 rounded-lg border p-2.5 text-xs"
                  aria-label={m.admin_reports_message_context()}>
                  {#each r.target.context as line, i (i)}
                    <li
                      class="flex gap-2 {line.reported
                        ? 'text-fg bg-danger/10 rounded px-1 font-semibold'
                        : 'text-dim'}">
                      <span class="shrink-0 font-mono">
                        {formatDateTime(line.createdAt)}
                      </span>
                      <span class="shrink-0">
                        @{line.authorUsername ?? m.admin_reports_deleted_user()}
                      </span>
                      <span class="min-w-0 break-words whitespace-pre-wrap">
                        {line.text ?? m.chat_message_deleted()}
                      </span>
                    </li>
                  {/each}
                </ol>
              {/if}
            {:else}
              <p class="text-dim mt-1.5 text-sm italic">
                {#if r.targetOwner}
                  <a
                    href="/app/admin/users?q={r.targetOwner.username}"
                    class="font-semibold not-italic hover:underline">
                    @{r.targetOwner.username}
                  </a> ·
                {/if}
                {m.admin_reports_target_missing()}
              </p>
            {/if}

            <p class="text-dim mt-1 text-xs">
              {m.admin_reports_reported_by()}
              {#if r.reporter}
                <a
                  href="/app/admin/users?q={r.reporter.username}"
                  class="hover:underline">
                  @{r.reporter.username}
                </a>
              {:else}
                <span class="italic">{m.admin_reports_deleted_user()}</span>
              {/if}
              {#if r.reason}· « {r.reason} »{/if}
            </p>

            {#if r.status === "PENDING"}
              <div class="mt-2 flex flex-wrap gap-2">
                {#if (r.targetType === "COMMENT" || r.targetType === "REVIEW" || r.targetType === "MESSAGE") && r.target}
                  <button
                    class="btn btn-danger btn-sm"
                    disabled={rowBusy(r.id)}
                    onclick={() => openTakeDown(r)}>
                    {m.admin_reports_remove_content()}
                  </button>
                {:else if r.targetType === "USER" && r.target}
                  <button
                    class="btn btn-danger btn-sm"
                    disabled={rowBusy(r.id)}
                    onclick={() => openTakeDown(r, "profile")}>
                    {m.admin_reports_take_measure()}
                  </button>
                {:else if r.targetType === "LIST" && r.target}
                  {#if r.target.href}
                    <a class="btn btn-ghost btn-sm" href={r.target.href}>
                      {m.admin_reports_list_open()}
                    </a>
                  {/if}
                  <button
                    class="btn btn-primary btn-sm"
                    disabled={rowBusy(r.id)}
                    onclick={() => openTakeDown(r, "list-edit")}>
                    {m.admin_reports_list_record_edit()}
                  </button>
                  <button
                    class="btn btn-danger btn-sm"
                    disabled={rowBusy(r.id)}
                    onclick={() => openTakeDown(r, "list-remove")}>
                    {m.admin_reports_list_remove()}
                  </button>
                {/if}
                <button
                  class="btn btn-primary btn-sm"
                  disabled={rowBusy(r.id)}
                  onclick={() => resolve(r.id, "RESOLVED")}>
                  {m.admin_reports_resolve()}
                </button>
                <button
                  class="btn btn-ghost btn-sm"
                  disabled={rowBusy(r.id)}
                  onclick={() => resolve(r.id, "DISMISSED")}>
                  {m.admin_reports_dismiss()}
                </button>
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>

    {#if reportsQuery.hasNextPage}
      <LoadMoreButton query={reportsQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}

  {#if v2}
    <ReportHistory {reporterId} counts={summary} />
    {#if reporterBars.length > 0}
      <section class="mt-12 max-w-xl">
        <h2 class="mb-4 text-xl font-semibold">
          {m.admin_reports_top_reporters()}
        </h2>
        <RankBars items={reporterBars} />
      </section>
    {/if}
  {/if}
</div>

{#if takeDownTarget && draft}
  {@const target = takeDownTarget}
  {@const filled = draft}
  <ReportDecisionModal
    report={target}
    mode={decisionMode}
    bind:draft
    {suspendUntil}
    busy={takeDownMut.loading}
    error={takeDownMut.error}
    fieldErrors={takeDownMut.fieldErrors}
    ondecide={() => decide(target, filled)}
    onclose={() => (takeDownTarget = null)} />
{/if}

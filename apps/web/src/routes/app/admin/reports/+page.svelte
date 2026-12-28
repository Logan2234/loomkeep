<script lang="ts">
  import ReportDecisionModal from "./ReportDecisionModal.svelte";
  import {
    type DecisionDraft,
    type DecisionMode,
    decisionFor,
    draftFor,
    suspensionEnd,
  } from "./report-decision";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { ReportDto } from "#lib/api/generated/contracts.js";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { type ReportResolution } from "@loomkeep/shared/contracts";

  import { appConfig } from "#lib/shell/config.svelte.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ReportCard from "./ReportCard.svelte";
  import ReportHistory from "./ReportHistory.svelte";
  import { withSearchParams } from "#lib/shell/url-params.js";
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
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import UserSelector from "#lib/social/UserSelector.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { flip } from "svelte/animate";
  import { SvelteSet } from "svelte/reactivity";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { fade } from "svelte/transition";

  const reduced = prefersReducedMotion();

  // The queue stays in sight; what was decided is listed below it.
  const reporterId = $derived(page.url.searchParams.get("reporter") || null);

  function changeFilters(updates: Record<string, string | null>) {
    void goto(withSearchParams(page.url, updates), {
      reset: false,
    });
  }

  const reportsKey = $derived(
    keys.admin.reports({ status: "PENDING", reporterId }),
  );

  const reportsQuery = createPagedQuery(() => ({
    key: reportsKey,
    fetch: (page) =>
      getAdminReports({
        status: "PENDING",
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
  {:else if summaryQuery.loading}
    <div class="animate-pulse">
      <KpiStripSkeleton count={5} />
      <RankBarsSkeleton count={4} />
    </div>
  {/if}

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
  {:else if reports.length === 0}
    <p class="text-soft py-3">{m.admin_reports_queue_empty()}</p>
  {:else}
    <ul class="space-y-4">
      {#each reports as r (r.id)}
        <li
          animate:flip={{ duration: reduced ? 0 : 160 }}
          in:fade|global={{ duration: reduced ? 0 : 140 }}
          out:fade={{ duration: reduced ? 0 : 100 }}>
          <ReportCard
            report={r}
            busy={rowBusy(r.id)}
            onMeasure={(mode) => openTakeDown(r, mode)}
            onResolve={(status) => resolve(r.id, status)} />
        </li>
      {/each}
    </ul>

    {#if reportsQuery.hasNextPage}
      <LoadMoreButton query={reportsQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}

  <ReportHistory {reporterId} counts={summary} />
  {#if reporterBars.length > 0}
    <section class="mt-12 max-w-xl">
      <h2 class="mb-4 text-xl font-semibold">
        {m.admin_reports_top_reporters()}
      </h2>
      <RankBars items={reporterBars} />
    </section>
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

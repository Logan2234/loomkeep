<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { getAdminReports } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import {
    REPORT_STATUS_LABELS,
    REPORT_TARGET_LABELS,
  } from "#lib/constants/report-labels.js";
  import { m } from "#lib/paraglide/messages.js";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatDateTime,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import type { ReportResolution } from "@loomkeep/shared/contracts";
  import { slide } from "svelte/transition";
  import ReportContent from "./ReportContent.svelte";

  // The reports already decided on, one line each, under the queue.
  let {
    reporterId,
    counts,
  }: {
    reporterId: string | null;
    counts: { resolved: number; dismissed: number } | null;
  } = $props();

  const status = $derived<ReportResolution>(
    page.url.searchParams.get("status") === "DISMISSED"
      ? "DISMISSED"
      : "RESOLVED",
  );
  const key = $derived(keys.admin.reports({ status, reporterId }));
  const historyQuery = createPagedQuery(() => ({
    key,
    fetch: (page) =>
      getAdminReports({ status, page, reporterId: reporterId ?? undefined }),
  }));

  let openId = $state<string | null>(null);

  function changeStatus(value: ReportResolution) {
    void goto(
      withSearchParams(page.url, {
        status: value === "RESOLVED" ? null : value,
      }),
      { replace: true, reset: false },
    );
  }
</script>

<section class="mt-12">
  <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
    <h2 class="text-xl font-semibold">{m.admin_reports_history()}</h2>
    <SegmentedControl
      label={m.admin_reports_history()}
      options={[
        {
          value: "RESOLVED",
          label: m.admin_social_reports_resolved(),
          count: counts?.resolved,
        },
        {
          value: "DISMISSED",
          label: m.admin_reports_dismissed(),
          count: counts?.dismissed,
        },
      ]}
      value={status}
      onChange={changeStatus} />
  </div>

  {#if historyQuery.error}
    <QueryErrorBanner message={historyQuery.error} queryKey={key} />
  {:else if historyQuery.loading}
    <div class="space-y-2" aria-label={m.common_loading()}>
      {#each { length: 3 } as _, i (i)}
        <div class="skeleton h-12 rounded-lg"></div>
      {/each}
    </div>
  {:else if historyQuery.data.length === 0}
    <p class="text-soft py-3">{m.admin_no_data()}</p>
  {:else}
    <ul class="data-list">
      {#each historyQuery.data as report (report.id)}
        {@const open = openId === report.id}
        <li class="border-border @container border-b last:border-b-0">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="report-{report.id}"
            onclick={() => (openId = open ? null : report.id)}
            class="fold-row flex min-h-14 w-full items-center gap-4 py-2 text-left">
            <span
              class="grid min-w-0 flex-1 items-center gap-x-4 @min-[560px]:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_7rem]">
              <span class="flex items-center gap-3 font-semibold">
                <span
                  class="h-2.5 w-2.5 shrink-0 rounded-full {report.status ===
                  'RESOLVED'
                    ? 'bg-success'
                    : 'bg-dim'}"></span>
                {REPORT_STATUS_LABELS[report.status]}
              </span>
              <span
                class="text-soft truncate pl-5.5 text-[0.9375rem] @min-[560px]:pl-0">
                {report.targetOwner
                  ? m.admin_reports_handled_line({
                      target: REPORT_TARGET_LABELS[report.targetType],
                      username: `@${report.targetOwner.username}`,
                    })
                  : REPORT_TARGET_LABELS[report.targetType]}
              </span>
              <span
                class="text-soft truncate pl-5.5 text-[0.9375rem] @min-[560px]:pl-0">
                {m.admin_reports_reported_by()}
                {report.reporter
                  ? `@${report.reporter.username}`
                  : m.admin_reports_deleted_user()}
              </span>
              <span
                class="text-dim pl-5.5 text-[0.9375rem] @min-[560px]:pl-0 @min-[560px]:text-right">
                {formatDate(
                  report.resolvedAt ?? report.createdAt,
                  DATE_MEDIUM_OPTIONS,
                )}
              </span>
            </span>
            <Icon
              name="chevron-down"
              class="fold-chevron text-dim h-4 w-4 shrink-0 {open
                ? 'rotate-180'
                : ''}" />
          </button>
          {#if open}
            <div
              id="report-{report.id}"
              transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
              <div class="bg-bg mb-4 rounded-2xl p-4.5 md:p-5">
                <ReportContent {report} />
                <p class="text-dim mt-3 text-sm">
                  {formatDateTime(report.createdAt)}
                </p>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if historyQuery.hasNextPage}
      <LoadMoreButton query={historyQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}
</section>

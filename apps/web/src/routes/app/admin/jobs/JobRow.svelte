<script lang="ts">
  import type { JobDto } from "#lib/api/generated/contracts.js";
  import { scrollToAdminAnchor } from "#lib/admin/admin-anchor.js";
  import {
    adminJobDescription,
    adminJobLabel,
    adminJobSchedule,
  } from "#lib/constants/admin-presentation.js";
  import { m } from "#lib/paraglide/messages.js";
  import StatFigure from "#lib/stats/StatFigure.svelte";
  import {
    formatDate,
    formatDurationMs,
    formatPercent,
    formatRelative,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import { jobDuration, summarizeRuns } from "./job-runs";

  // A task on one line, its history under it once opened.
  let {
    job,
    open,
    ontoggle,
    launch,
  }: {
    job: JobDto;
    open: boolean;
    ontoggle: () => void;
    launch: { disabled: boolean; running: boolean; run: () => void };
  } = $props();

  const last = $derived(job.runs[0]);
  const stats = $derived(summarizeRuns(job.runs));
  const id = $derived(`job-${job.key}`);

  const at = (iso: string) =>
    formatDate(iso, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: job.timeZone ?? undefined,
    });

  const status = $derived.by(() => {
    if (job.runningSince)
      return {
        dot: "bg-btn animate-pulse motion-reduce:animate-none",
        text: "text-accent",
        label: m.admin_jobs_running_since({ date: at(job.runningSince) }),
      };
    if (last?.status === "FAILURE")
      return {
        dot: "bg-danger",
        text: "text-danger",
        label: m.admin_jobs_failed_ago({
          date: formatRelative(last.startedAt),
        }),
      };
    if (job.overdueSince)
      return {
        dot: "bg-warning",
        text: "text-warning",
        label: m.admin_jobs_late_since({ date: at(job.overdueSince) }),
      };
    if (!last)
      return { dot: "bg-dim", text: "text-dim", label: m.admin_jobs_never() };
    return {
      dot: "bg-success",
      text: "text-soft",
      label: formatRelative(last.startedAt),
    };
  });
</script>

<!-- Columns only where a line has the room: a tablet, less so beside an open
     menu, stacks them as a phone does. -->
<li
  {id}
  use:scrollToAdminAnchor
  class="border-border @container scroll-mt-6 border-b">
  <div class="fold-row flex min-h-14 items-center gap-3 py-2">
    <button
      type="button"
      aria-expanded={open}
      aria-controls="{id}-details"
      onclick={ontoggle}
      class="grid min-h-10 min-w-0 flex-1 items-center gap-x-4 text-left @min-[660px]:grid-cols-[minmax(0,1fr)_10rem_15.5rem]">
      <span class="flex min-w-0 items-center gap-3">
        <span class="h-2.5 w-2.5 shrink-0 rounded-full {status.dot}"></span>
        <span class="min-w-0 font-semibold">{adminJobLabel(job.key)}</span>
      </span>
      <span
        class="text-soft hidden truncate text-[0.9375rem] @min-[660px]:block">
        {adminJobSchedule(job.key)}
      </span>
      <span class="pl-5.5 text-[0.9375rem] @min-[660px]:pl-0 {status.text}">
        {status.label}
      </span>
    </button>
    {#if !job.host}
      <button
        type="button"
        class="btn btn-ghost btn-sm shrink-0"
        aria-label="{m.admin_jobs_launch()} : {adminJobLabel(job.key)}"
        disabled={launch.disabled || !!job.runningSince}
        onclick={launch.run}>
        {launch.running || job.runningSince
          ? m.admin_jobs_running()
          : m.admin_jobs_launch()}
      </button>
    {/if}
    <Icon
      name="chevron-down"
      class="fold-chevron text-dim h-4 w-4 shrink-0 {open
        ? 'rotate-180'
        : ''}" />
  </div>
  {#if open}
    <div
      id="{id}-details"
      transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
      <div class="bg-bg mb-4 rounded-2xl p-4.5 md:p-5">
        <p class="text-soft">{adminJobDescription(job.key)}</p>
        <p class="text-dim mt-1 text-sm">
          {adminJobSchedule(job.key)}{#if job.nextRunAt}. {m.admin_jobs_next_run(
              { date: at(job.nextRunAt) },
            )}{/if}
        </p>
        {#if stats}
          <div
            class="[&>*]:bg-surface-2 mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatFigure
              value={formatPercent(stats.failurePercent)}
              label={m.admin_jobs_failure_rate()} />
            <StatFigure
              value={formatDurationMs(stats.averageMs)}
              label={m.admin_jobs_avg_duration()} />
            <StatFigure
              value={stats.count}
              label={m.admin_jobs_runs_analyzed()} />
          </div>
          <ul
            class="mt-5 max-h-96 overflow-y-auto overscroll-contain"
            aria-label={m.admin_jobs_history({ count: job.runs.length })}>
            {#each job.runs as run (run.id)}
              <li
                class="grid grid-cols-[auto_6rem_4rem] items-baseline gap-x-3 py-1.5 text-[0.9375rem] sm:grid-cols-[auto_7.5rem_4.5rem_minmax(0,1fr)]">
                <span
                  role="img"
                  aria-label={run.status === "FAILURE"
                    ? m.common_failure()
                    : m.common_ok()}
                  class="h-2 w-2 rounded-full {run.status === 'FAILURE'
                    ? 'bg-danger'
                    : 'bg-success'}"></span>
                <span class="text-soft tabular-nums">{at(run.startedAt)}</span>
                <span class="text-dim tabular-nums">
                  {formatDurationMs(jobDuration(run))}
                </span>
                <span
                  class="break-words max-sm:col-span-2 max-sm:col-start-2 {run.status ===
                  'FAILURE'
                    ? 'text-danger'
                    : 'text-soft'}">
                  {(run.status === "FAILURE" ? run.error : run.summary) ?? ""}
                </span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="text-dim mt-3 text-sm">
            {job.host
              ? m.admin_jobs_host_not_configured()
              : m.admin_jobs_no_runs()}
          </p>
        {/if}
      </div>
    </div>
  {/if}
</li>

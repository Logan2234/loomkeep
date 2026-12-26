<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { JobDto } from "#lib/api/generated/contracts.js";
  import { getAdminJobs, runAdminJob } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { adminJobButtonState } from "#lib/constants/admin-presentation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { page } from "$app/state";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import JobRow from "./JobRow.svelte";

  const queryClient = useQueryClient();

  const jobsQuery = createApiQuery(() => ({
    key: keys.admin.jobs(),
    fetch: () => getAdminJobs().then((r) => r.jobs),
    enabled: auth.isAdmin,
    refetchInterval: 5000,
  }));
  const jobs = $derived(jobsQuery.data);
  const apiJobs = $derived(jobs?.filter((job) => !job.host) ?? []);
  const hostJobs = $derived(jobs?.filter((job) => job.host) ?? []);
  const loading = $derived(jobsQuery.loading);
  const error = $derived(jobsQuery.error);

  const runJobMut = createApiMutation(() => ({
    mutate: (key: string) => runAdminJob(key),
    invalidates: invalidate.adminJobs(),
    errorToast: true,
  }));

  function runJob(key: string) {
    runJobMut.mutate(key);
  }

  // The list: one line a task, narrowed to what needs a look.

  type JobFilter = "all" | "late" | "failed";
  let filter = $state<JobFilter>("all");
  const isLate = (job: JobDto) => !!job.overdueSince && !job.runningSince;
  const hasFailed = (job: JobDto) => job.runs[0]?.status === "FAILURE";
  const filters = $derived([
    {
      value: "all" as const,
      label: m.admin_jobs_filter_all(),
      count: jobs?.length,
    },
    {
      value: "late" as const,
      label: m.admin_jobs_filter_late(),
      count: jobs?.filter(isLate).length,
    },
    {
      value: "failed" as const,
      label: m.admin_jobs_filter_failed(),
      count: jobs?.filter(hasFailed).length,
    },
  ]);
  const kept = (job: JobDto) =>
    filter === "all" || (filter === "late" ? isLate(job) : hasFailed(job));

  // A link from the overview opens the task it names.
  let opened = $state<string[]>(
    page.url.hash.startsWith("#job-") ? [page.url.hash.slice(5)] : [],
  );
  const toggleJob = (key: string) =>
    (opened = opened.includes(key)
      ? opened.filter((value) => value !== key)
      : [...opened, key]);
</script>

<div>
  <PageHeader icon="calendar" title={m.admin_jobs_title()} back="/app/admin">
    {#snippet actions()}
      <button
        onclick={() =>
          queryClient.refetchQueries({ queryKey: keys.admin.jobs() })}
        disabled={loading}
        class="btn btn-ghost shrink-0">
        <BusyLabel busy={loading} busyLabel={m.common_loading()}>
          {m.common_refresh()}
        </BusyLabel>
      </button>
    {/snippet}
  </PageHeader>

  {#if error}
    <QueryErrorBanner message={error} queryKey={keys.admin.jobs()} />
  {/if}

  {#if loading && !jobs}
    <div class="space-y-3">
      {#each { length: 2 } as _, i (i)}
        <div class="card h-40 animate-pulse"></div>
      {/each}
    </div>
  {:else if jobs}
    <SegmentedControl
      label={m.common_filter()}
      options={filters}
      value={filter}
      onChange={(value) => (filter = value)}
      class="mb-3" />
    <ul class="data-list">
      {#each apiJobs.filter(kept) as job (job.key)}
        {@render jobRow(job)}
      {/each}
    </ul>
    {#if hostJobs.some(kept)}
      <section aria-labelledby="host-jobs-title" class="mt-11">
        <h2 id="host-jobs-title" class="text-lg font-semibold">
          {m.admin_jobs_host_title()}
        </h2>
        <p class="text-soft mt-1 mb-2.5 max-w-2xl text-[15px]">
          {m.admin_jobs_host_intro()}
        </p>
        <ul class="data-list">
          {#each hostJobs.filter(kept) as job (job.key)}
            {@render jobRow(job)}
          {/each}
        </ul>
      </section>
    {/if}
    {#if !jobs.some(kept)}
      <p class="text-dim py-10 text-center">{m.admin_jobs_filter_none()}</p>
    {/if}
    {#if jobs[0]?.timeZone}
      <p class="text-dim mt-6 text-sm">
        {m.admin_jobs_time_zone({ zone: jobs[0].timeZone })}
      </p>
    {/if}
  {/if}
</div>

{#snippet jobRow(job: JobDto)}
  {@const state = adminJobButtonState(
    runJobMut.loading ? (runJobMut.variables ?? null) : null,
    job.key,
  )}
  <JobRow
    {job}
    open={opened.includes(job.key)}
    ontoggle={() => toggleJob(job.key)}
    launch={{ ...state, run: () => runJob(job.key) }} />
{/snippet}

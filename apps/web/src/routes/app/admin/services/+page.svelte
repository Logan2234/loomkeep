<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import { getAdminServices } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import UpdateCard from "./UpdateCard.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import {
    adminServiceLabel,
    QUOTA_WARN_PERCENT,
  } from "#lib/constants/admin-presentation.js";
  import { formatNumber, formatTime, formatPercent } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { page } from "$app/state";
  import Icon from "#lib/ui/Icon.svelte";
  import OverviewFigure from "../OverviewFigure.svelte";
  import ServiceRow from "./ServiceRow.svelte";
  import {
    isServiceDegraded,
    splitAdminServices,
  } from "#lib/admin/admin-services.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { useQueryClient } from "@tanstack/svelte-query";

  const queryClient = useQueryClient();
  // Reading the page again asks every service again.
  let testing = $state(false);
  async function testAgain() {
    testing = true;
    await queryClient.refetchQueries({ queryKey: keys.admin.services() });
    testing = false;
  }

  const servicesQuery = createApiQuery(() => ({
    key: keys.admin.services(),
    fetch: getAdminServices,
    enabled: auth.isAdmin,
  }));
  const services = $derived(servicesQuery.data?.services ?? null);
  const checkedAt = $derived(servicesQuery.data?.checkedAt ?? null);
  const loading = $derived(servicesQuery.loading);
  const error = $derived(servicesQuery.error);

  const split = $derived(
    splitAdminServices(services ?? [], isHostedInstance()),
  );

  const TIME_SECONDS_OPTIONS: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  };

  // Everything below is derived from the payload the list already renders: the
  // page loads every service in one call, so a summary endpoint would only
  // re-fetch what's on screen (and risk disagreeing with it).

  /** Planned providers are excluded everywhere: they have nothing to be healthy or spend. */
  const live = $derived(split.listed.filter((s) => !s.comingSoon));

  /** Configured and either probed-OK or unprobeable (VAPID has nothing to ping). */
  const healthy = $derived(
    live.filter((s) => s.configured && s.reachable !== false).length,
  );

  const callsToday = $derived(live.reduce((sum, s) => sum + (s.today ?? 0), 0));

  const metered = $derived(live.filter((s) => s.limit !== undefined));

  const busiestQuota = $derived(
    metered.reduce((max, s) => Math.max(max, s.percentUsed ?? 0), 0),
  );

  const busiest = $derived(
    metered.find((s) => (s.percentUsed ?? 0) === busiestQuota),
  );

  // The list: what needs a hand, what runs, and what nobody asked for.

  const sections = $derived([
    {
      title: m.admin_services_todo(),
      services: split.listed.filter(isServiceDegraded),
    },
    {
      title: m.admin_services_running(),
      services: live.filter((s) => s.configured && !isServiceDegraded(s)),
    },
  ]);
  const unset = $derived([
    ...split.listed.filter(
      (s) => s.comingSoon || (!s.configured && !s.required),
    ),
    ...split.folded,
  ]);
  let unsetToggled = $state<boolean | null>(null);
  // Open at once when the address names one of them.
  const unsetOpen = $derived(
    unsetToggled ??
      unset.some(({ key }) => page.url.hash === `#service-${key}`),
  );
</script>

<div>
  <PageHeader icon="monitor" title={m.admin_services_title()} back="/app/admin">
    {#snippet actions()}
      <button
        onclick={testAgain}
        disabled={loading || testing}
        class="btn btn-ghost shrink-0">
        <BusyLabel
          busy={testing}
          done={!servicesQuery.error}
          busyLabel={m.common_loading()}>
          {m.admin_services_test_again()}
        </BusyLabel>
      </button>
    {/snippet}
  </PageHeader>

  <UpdateCard />

  {#if error}
    <QueryErrorBanner message={error} queryKey={keys.admin.services()} />
  {:else if loading && !services}
    <div class="animate-pulse">
      <KpiStripSkeleton count={3} valueClass="skeleton h-6 w-1/2 rounded" />
      <div class="mb-6 grid gap-3.5 lg:grid-cols-2">
        {#each { length: 2 } as _, i (i)}
          <RankBarsSkeleton
            count={4}
            cardClass="card space-y-4 p-4"
            titleClass="skeleton h-3 w-2/5 rounded"
            labelClass="skeleton h-4 w-1/3 rounded"
            valueClass="skeleton h-4 w-1/5 rounded" />
        {/each}
      </div>
      <div class="space-y-8">
        {#each { length: 3 } as _, i (i)}
          <section>
            <div class="skeleton mb-2 h-3 w-16 rounded"></div>
            <div class="border-border overflow-hidden rounded-xl border">
              {#each { length: 3 } as _, j (j)}
                <div
                  class="border-border bg-surface flex h-[72px] items-center gap-4 border-b px-4 last:border-b-0">
                  <div class="min-w-0 flex-1 space-y-2">
                    <div class="skeleton h-4 w-1/3 rounded"></div>
                    <div class="skeleton h-3 w-2/3 rounded"></div>
                  </div>
                  <div class="skeleton h-6 w-14 rounded-full"></div>
                </div>
              {/each}
            </div>
          </section>
        {/each}
      </div>
    </div>
  {:else}
    <div class="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <OverviewFigure
        value="{healthy}/{live.length}"
        label={m.admin_services_running()} />
      <OverviewFigure
        value={formatNumber(callsToday)}
        label={m.admin_services_kpi_calls_today()} />
      {#if busiest}
        <OverviewFigure
          value={formatPercent(busiestQuota)}
          label={m.admin_services_kpi_busiest_quota()}
          hint={adminServiceLabel(busiest.key, busiest.label)}
          tone={busiestQuota >= QUOTA_WARN_PERCENT ? "danger" : "plain"} />
      {/if}
    </div>
    {#each sections as { title, services: rows } (title)}
      {#if rows.length > 0}
        <section class="mb-9">
          <div class="mb-2.5 flex items-baseline justify-between gap-3">
            <h2 class="text-xl font-semibold">{title}</h2>
            <span class="text-soft">{rows.length}</span>
          </div>
          <ul class="data-list">
            {#each rows as service (service.key)}<ServiceRow {service} />{/each}
          </ul>
        </section>
      {/if}
    {/each}
    {#if unset.length > 0}
      <button
        type="button"
        class="btn-text text-soft gap-2 text-base"
        aria-expanded={unsetOpen}
        onclick={() => (unsetToggled = !unsetOpen)}>
        <Icon
          name="chevron-right"
          class="h-4 w-4 transition-transform duration-200 {unsetOpen
            ? 'rotate-90'
            : ''}" />
        {m.admin_services_unset()}
        <span class="text-dim font-normal">{unset.length}</span>
      </button>
      {#if unsetOpen}
        <ul
          class="data-list mt-2"
          transition:slide={{ duration: prefersReducedMotion() ? 0 : 220 }}>
          {#each unset as service (service.key)}<ServiceRow {service} />{/each}
        </ul>
      {/if}
    {/if}
    {#if checkedAt}
      <p class="text-dim mt-6 text-sm">
        {m.admin_services_checked_at({
          time: formatTime(checkedAt, TIME_SECONDS_OPTIONS),
        })}
      </p>
    {/if}
  {/if}
</div>

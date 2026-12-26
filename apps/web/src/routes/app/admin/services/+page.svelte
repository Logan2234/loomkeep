<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import { type Tone, toneClasses } from "#lib/ui/tone.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import { getAdminServices } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { scrollToAdminAnchor } from "#lib/admin/admin-anchor.js";
  import UpdateCard from "./UpdateCard.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import SectionLabel from "#lib/stats/SectionLabel.svelte";
  import {
    groupAdminServices,
    adminServiceLabel,
    adminServiceDetail,
    QUOTA_WARN_PERCENT,
  } from "#lib/constants/admin-presentation.js";
  import {
    formatNumber,
    formatTime,
    formatPercent,
    percentParts,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { page } from "$app/state";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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
  const grouped = $derived(groupAdminServices(split.listed));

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
  /** Providers billed by call but with no documented ceiling — the ones nothing warns about. */
  const unmetered = $derived(
    live.filter((s) => s.limit === undefined && s.today !== undefined),
  );

  const busiestQuota = $derived(
    metered.reduce((max, s) => Math.max(max, s.percentUsed ?? 0), 0),
  );

  const kpis = $derived([
    {
      value: `${healthy}/${live.length}`,
      label: m.admin_services_kpi_operational(),
    },
    {
      value: formatNumber(callsToday),
      label: m.admin_services_kpi_calls_today(),
    },
    {
      ...percentParts(busiestQuota),
      label: m.admin_services_kpi_busiest_quota(),
      alert: busiestQuota >= QUOTA_WARN_PERCENT,
    },
  ]);

  /** Calls counted against the window the provider's own quota resets on. */
  const quotaUsage = (s: ServiceStatusItemDto): number =>
    (s.limit?.window === "month" ? s.thisMonth : s.today) ?? 0;

  const meteredBars = $derived(
    [...metered]
      .sort((a, b) => (b.percentUsed ?? 0) - (a.percentUsed ?? 0))
      .map((s) => ({
        label: adminServiceLabel(s.key, s.label),
        value: quotaUsage(s),
        display: `${formatNumber(quotaUsage(s))} / ${formatNumber(s.limit?.max ?? 0)}`,
        badge: {
          text: formatPercent(s.percentUsed ?? 0),
          tone: ((s.percentUsed ?? 0) >= QUOTA_WARN_PERCENT
            ? "warn"
            : "neutral") as "warn" | "neutral",
        },
      })),
  );

  const unmeteredBars = $derived(
    [...unmetered]
      .sort((a, b) => (b.today ?? 0) - (a.today ?? 0))
      .map((s) => ({
        label: adminServiceLabel(s.key, s.label),
        value: s.today ?? 0,
        display: `${formatNumber(s.today ?? 0)} ${m.admin_period_today()}`,
        badge: { text: m.admin_services_no_limit_badge() },
      })),
  );

  const busiest = $derived(
    metered.find((s) => (s.percentUsed ?? 0) === busiestQuota),
  );

  // The V2's list: what needs a hand, what runs, and what nobody asked for.
  const v2 = isUiV2();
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

  type Health = { label: string; tone: Tone };

  /** Overall health badge for one service, combining config + probe. */
  function health(s: ServiceStatusItemDto): Health {
    if (s.comingSoon) {
      return {
        label: m.common_coming_soon(),
        tone: "neutral",
      };
    }
    if (!s.configured) {
      return s.required
        ? {
            label: m.admin_services_not_configured(),
            tone: "danger",
          }
        : {
            label: m.admin_services_not_configured(),
            tone: "neutral",
          };
    }
    if (s.reachable === true) {
      return {
        label: m.common_ok(),
        tone: "success",
      };
    }
    if (s.reachable === false) {
      return {
        label: m.admin_services_down(),
        tone: "danger",
      };
    }
    // Configured but not probed (no cheap ping, e.g. VAPID).
    return {
      label: m.admin_services_configured_badge(),
      tone: "accent",
    };
  }

  /** Hairline gauge fill color once a documented quota is approached or exceeded. */
  const gaugeCls = (percentUsed: number): string =>
    percentUsed >= QUOTA_WARN_PERCENT ? "bg-danger" : "bg-accent";
</script>

{#snippet serviceRow(s: ServiceStatusItemDto, i: number)}
  {@const h = health(s)}
  <div
    id={`service-${s.key}`}
    use:scrollToAdminAnchor
    class="target:ring-accent bg-surface scroll-mt-6 px-4 py-3 target:ring-2 {i >
    0
      ? 'border-border border-t'
      : ''}">
    <div class="flex items-center gap-3">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <span class="text-fg font-semibold">
            {adminServiceLabel(s.key, s.label)}
          </span>
          {#if s.required}
            <span
              class="border-border text-dim rounded-full border px-1.5 py-0.5 text-[0.55rem] font-bold uppercase">
              {m.common_required()}
            </span>
          {/if}
        </div>
        {#if adminServiceDetail(s)}
          <p class="text-dim mt-0.5 text-xs">
            {adminServiceDetail(s)}
            {#if !s.configured && s.keyUrl}
              · <a
                href={s.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="text-accent decoration-accent/40 hover:decoration-accent underline underline-offset-2">
                {m.admin_services_get_key()}
              </a>
            {/if}
          </p>
        {/if}
      </div>
      {#if s.latencyMs !== undefined}
        <span class="timecode shrink-0 text-xs">
          {s.latencyMs} ms
        </span>
      {/if}
      <span
        class="shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold {toneClasses(
          h.tone,
        )}">
        {h.label}
      </span>
    </div>
    {#if s.today !== undefined}
      <div class="mt-2">
        {#if s.limit && s.percentUsed !== undefined}
          <ProgressBar
            value={s.percentUsed}
            label={m.common_selection_summary({
              label: adminServiceLabel(s.key, s.label),
              selection: formatPercent(s.percentUsed),
            })}
            height="h-px"
            track="bg-border/60"
            fillClass={gaugeCls(s.percentUsed)}
            rounded={false}
            class="w-full" />
          <p class="timecode mt-1.5 text-xs">
            {formatNumber(s.today)} / {formatNumber(s.limit.max)}
            {s.limit.window === "day"
              ? m.admin_period_today()
              : m.admin_period_this_month()}
            ({formatPercent(s.percentUsed)})
          </p>
        {:else}
          <p class="timecode text-xs">
            {formatNumber(s.today)}
            {m.admin_period_today()} · {formatNumber(s.thisMonth ?? 0)}
            {m.admin_period_this_month()}
          </p>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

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
  {:else if v2}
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
  {:else}
    <KpiStrip tiles={kpis} />

    <!-- Quota providers and free-running ones read very differently: one is a
         budget to watch, the other only a volume. Splitting them here keeps the
         list below free of that distinction. -->
    <div class="mb-6 grid gap-3.5 lg:grid-cols-2">
      <div class="card p-4">
        <SectionLabel label={m.admin_services_metered_section()} class="mb-3" />
        <RankBars items={meteredBars} />
      </div>
      <div class="card p-4">
        <SectionLabel
          label={m.admin_services_unmetered_section()}
          class="mb-3" />
        <RankBars items={unmeteredBars} />
      </div>
    </div>

    <div class="space-y-8">
      {#each grouped as group (group.area)}
        <section>
          <h2 class="timecode mb-2 text-xs uppercase">
            {group.label}
          </h2>
          <div class="border-border overflow-hidden rounded-xl border">
            {#each group.items as s, i (s.key)}
              {@render serviceRow(s, i)}
            {/each}
          </div>
        </section>
      {/each}
    </div>

    {#if split.folded.length}
      <details class="mt-8">
        <summary class="timecode cursor-pointer text-xs uppercase">
          {m.admin_services_optional_section({ count: split.folded.length })}
        </summary>
        <div class="border-border mt-2 overflow-hidden rounded-xl border">
          {#each split.folded as s, i (s.key)}
            {@render serviceRow(s, i)}
          {/each}
        </div>
      </details>
    {/if}

    {#if checkedAt}
      <p class="text-dim mt-6 text-xs">
        {m.admin_services_checked_at({
          time: formatTime(checkedAt, TIME_SECONDS_OPTIONS),
        })}
      </p>
    {/if}
  {/if}
</div>

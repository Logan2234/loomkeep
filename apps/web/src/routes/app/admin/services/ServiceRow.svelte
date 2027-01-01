<script lang="ts">
  import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";
  import { scrollToAdminAnchor } from "#lib/admin/admin-anchor.js";
  import {
    adminServiceDetail,
    adminServiceLabel,
    QUOTA_WARN_PERCENT,
  } from "#lib/constants/admin-presentation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber, formatPercent } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import { slide } from "svelte/transition";
  import { isServiceDegraded } from "#lib/admin/admin-services.js";

  // A service on one line: its state, what it spends, and the rest once opened
  // when there is any.
  let { service }: { service: ServiceStatusItemDto } = $props();

  const id = $derived(`service-${service.key}`);
  const label = $derived(adminServiceLabel(service.key, service.label));
  // "Missing key" only repeats the status of a service nobody set up.
  const detail = $derived(
    service.configured || service.failure ? adminServiceDetail(service) : null,
  );
  const expandable = $derived(
    !!detail || !!service.today || !!service.thisMonth,
  );
  const keyUrl = $derived(service.configured ? undefined : service.keyUrl);
  const degraded = $derived(isServiceDegraded(service));

  // The overview links to the one it speaks of.
  // svelte-ignore state_referenced_locally
  let open = $state(location.hash === `#service-${service.key}`);

  const status = $derived.by(() => {
    if (service.comingSoon) return m.common_coming_soon();
    if (!service.configured) return m.admin_services_not_configured();
    if (service.reachable === false) return m.admin_services_silent();
    if (service.reachable && service.latencyMs !== undefined)
      return m.admin_services_answers({ ms: formatNumber(service.latencyMs) });
    return m.admin_services_configured_badge();
  });

  const quota = $derived(
    service.configured && service.limit && service.percentUsed !== undefined
      ? {
          percent: service.percentUsed,
          text: (service.limit.window === "month"
            ? m.admin_services_quota_month
            : m.admin_services_quota_day)({
            used: formatNumber(
              (service.limit.window === "month"
                ? service.thisMonth
                : service.today) ?? 0,
            ),
            max: formatNumber(service.limit.max),
          }),
        }
      : null,
  );
</script>

{#snippet summary()}
  <span
    class="grid min-w-0 flex-1 items-center gap-x-4 gap-y-0.5 @min-[560px]:grid-cols-[13rem_minmax(0,1fr)_14rem]">
    <span class="flex min-w-0 items-center gap-3 font-semibold">
      <span
        class="h-2.5 w-2.5 shrink-0 rounded-full {degraded
          ? 'bg-danger'
          : service.configured && !service.comingSoon
            ? 'bg-success'
            : 'bg-dim'}"></span>
      {label}
    </span>
    <span
      class="pl-5.5 text-[0.9375rem] @min-[560px]:pl-0 {degraded
        ? 'text-danger'
        : 'text-soft'}">
      {status}{service.required && degraded
        ? `, ${m.common_required().toLowerCase()}`
        : ""}
    </span>
    {#if quota || service.today}
      <span class="text-soft pl-5.5 text-[0.9375rem] @min-[560px]:pl-0">
        {quota?.text ??
          m.admin_services_calls_today({
            count: formatNumber(service.today ?? 0),
          })}
        {#if quota}
          <ProgressBar
            value={quota.percent}
            label={m.common_selection_summary({
              label,
              selection: formatPercent(quota.percent),
            })}
            height="h-1.25"
            fillClass={quota.percent >= QUOTA_WARN_PERCENT
              ? "bg-danger"
              : "bg-btn"}
            class="mt-1.5" />
        {/if}
      </span>
    {/if}
  </span>
{/snippet}

<li
  {id}
  use:scrollToAdminAnchor
  class="border-border @container scroll-mt-6 border-b last:border-b-0">
  {#if expandable}
    <button
      type="button"
      aria-expanded={open}
      aria-controls="{id}-details"
      onclick={() => (open = !open)}
      class="fold-row flex min-h-14.5 w-full items-center gap-4 py-2 text-left">
      {@render summary()}
      <Icon
        name="chevron-down"
        class="fold-chevron text-dim h-4 w-4 shrink-0 {open
          ? 'rotate-180'
          : ''}" />
    </button>
  {:else}
    <div class="flex min-h-14.5 items-center gap-4 py-2">
      {@render summary()}
      {#if keyUrl}
        <a
          href={keyUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="link-accent shrink-0 text-[0.9375rem] font-semibold">
          {m.admin_services_get_key()}
        </a>
      {:else}
        <span class="w-4 shrink-0"></span>
      {/if}
    </div>
  {/if}
  {#if expandable && open}
    <div
      id="{id}-details"
      transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
      <div
        class="bg-bg text-soft mb-4 flex flex-col items-start gap-1.5 rounded-2xl p-4.5">
        {#if service.required}<p>{m.common_required()}</p>{/if}
        {#if detail}<p class="wrap-anywhere">{detail}</p>{/if}
        {#if quota || service.today || service.thisMonth}
          <p>
            {m.admin_services_calls_today({
              count: formatNumber(service.today ?? 0),
            })}, {m.admin_services_calls_month({
              count: formatNumber(service.thisMonth ?? 0),
            })}{quota ? ` (${formatPercent(quota.percent)})` : ""}
          </p>
        {/if}
        {#if keyUrl}
          <a
            href={keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="link-accent font-semibold">
            {m.admin_services_get_key()}
          </a>
        {/if}
      </div>
    </div>
  {/if}
</li>

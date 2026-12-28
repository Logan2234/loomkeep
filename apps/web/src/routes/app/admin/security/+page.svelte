<script lang="ts">
  import type { Tone } from "#lib/ui/tone.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { SecurityEventDto } from "#lib/api/generated/contracts.js";
  import KpiStripSkeleton from "#lib/stats/KpiStripSkeleton.svelte";
  import RankBarsSkeleton from "#lib/stats/RankBarsSkeleton.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { typedEntries } from "#lib/ui/object.js";

  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";

  import AdminFilterBar from "../AdminFilterBar.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams, enumParam } from "#lib/shell/url-params.js";
  import {
    getAdminSecurityEvents,
    getAdminSecuritySummary,
  } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import SectionLabel from "#lib/stats/SectionLabel.svelte";
  import { formatDateTime, formatNumber } from "#lib/ui/format.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { m } from "#lib/paraglide/messages.js";
  import { securityEventLabels } from "#lib/constants/security-events.js";
  import type { SecurityEventType } from "@loomkeep/shared/enums";
  import { onDestroy } from "svelte";
  import SecurityJournal from "./SecurityJournal.svelte";

  const TYPE_LABELS = securityEventLabels();

  const TYPE_TONES: Record<SecurityEventType, Tone> = {
    USER_REGISTERED: "success",
    USER_DELETED: "danger",
    EMAIL_CHANGED: "accent",
    PASSWORD_CHANGED: "accent",
    PASSWORD_RESET: "accent",
    LOGIN_FAILED: "danger",
    NEW_DEVICE_LOGIN: "accent",
    MFA_TOTP_ENABLED: "success",
    MFA_TOTP_DISABLED: "warning",
    MFA_EMAIL_ENABLED: "success",
    MFA_EMAIL_DISABLED: "warning",
    MFA_WEBAUTHN_ADDED: "success",
    MFA_WEBAUTHN_REMOVED: "warning",
    MFA_WEBAUTHN_RENAMED: "accent",
    MFA_PASSWORDLESS_ENABLED: "warning",
    MFA_PASSWORDLESS_DISABLED: "success",
    MFA_RECOVERY_CODES_REGENERATED: "accent",
    MFA_RECOVERY_CODE_USED: "warning",
    MFA_CHALLENGE_LOCKED: "danger",
    REAUTH_LOCKED: "danger",
    API_KEY_CREATED: "accent",
    API_KEY_REVOKED: "warning",
    API_KEY_LEAKED: "danger",
    PASSWORD_RESET_LINK_ISSUED: "warning",
  };

  const TYPE_OPTIONS = [
    { label: m.admin_security_all_types(), value: "" },
    ...(Object.keys(TYPE_LABELS) as SecurityEventType[]).map((t) => ({
      label: TYPE_LABELS[t],
      value: t,
    })),
  ];

  const activeType = $derived(
    enumParam(
      page.url.searchParams,
      "type",
      typedEntries(TYPE_LABELS).map(([key]) => key),
      null,
    ),
  );
  let identifierInput = $state(page.url.searchParams.get("identifier") ?? "");
  const identifierFilter = $derived(
    page.url.searchParams.get("identifier") ?? "",
  );
  const copyFeedback = new CopyFeedback<string>();
  const copiedEventId = $derived(copyFeedback.value);
  $effect(() => () => copyFeedback.reset());

  async function copyEvent(event: SecurityEventDto) {
    const content = [
      TYPE_LABELS[event.type],
      event.identifier,
      event.detail,
      event.userAgent,
      formatDateTime(event.createdAt),
    ]
      .filter(Boolean)
      .join("\n");
    await copyFeedback.copy(content, event.id, 1500);
  }

  const eventsQuery = createPagedQuery(() => ({
    key: keys.admin.securityEvents({
      type: activeType,
      identifier: identifierFilter,
    }),
    fetch: (page) =>
      getAdminSecurityEvents({
        type: activeType ?? undefined,
        identifier: identifierFilter || undefined,
        page,
      }),
    refetchInterval: 30_000,
  }));
  function resetFilters() {
    identifierDebounce.cancel();
    void goto(withSearchParams(page.url, { type: null, identifier: null }), {
      reset: false,
    });
  }
  const activeFilters = $derived([
    ...(activeType
      ? [{ label: TYPE_LABELS[activeType], remove: () => changeType(null) }]
      : []),
    ...(identifierFilter
      ? [
          {
            label: identifierFilter,
            remove: () => {
              identifierDebounce.cancel();
              void goto(withSearchParams(page.url, { identifier: null }), {
                reset: false,
              });
            },
          },
        ]
      : []),
  ]);
  const events = $derived(eventsQuery.data);
  const error = $derived(eventsQuery.error);

  const identifierDebounce = debounce(() => {
    void goto(
      withSearchParams(page.url, {
        identifier: identifierInput.trim() || null,
      }),
      { replace: true, reset: false },
    );
  }, SEARCH_DEBOUNCE_MS);
  $effect(() => {
    identifierDebounce.cancel();
    identifierInput = page.url.searchParams.get("identifier") ?? "";
  });
  onDestroy(() => identifierDebounce.cancel());
  function onIdentifierInput() {
    identifierDebounce.call();
  }

  function changeType(type: SecurityEventType | null) {
    identifierDebounce.cancel();
    void goto(
      withSearchParams(page.url, {
        type,
        identifier: identifierInput.trim() || null,
      }),
      { reset: false },
    );
  }

  // Failed logins only, over fixed windows — see the API for why the other
  // event types don't get a rate. Independent of the list's own filters.
  const summaryQuery = createApiQuery(() => ({
    key: keys.admin.securitySummary(),
    fetch: getAdminSecuritySummary,
    refetchInterval: 30_000,
  }));
  const summary = $derived(summaryQuery.data);

  const kpis = $derived(
    summary
      ? [
          {
            value: formatNumber(summary.loginFailed24h),
            label: m.admin_security_failures_day(),
            alert: summary.loginFailed24h > 0,
          },
          {
            value: formatNumber(summary.loginFailed7d),
            label: m.admin_security_failures_week(),
          },
          {
            value: formatNumber(summary.loginFailed30d),
            label: m.admin_security_failures_month(),
          },
          {
            value: formatNumber(summary.loginFailedTotal),
            label: m.admin_security_failures_total(),
          },
        ]
      : [],
  );

  const targetBars = $derived(
    (summary?.topTargets7d ?? []).map((t) => ({
      label: t.identifier,
      value: t.failures,
    })),
  );
</script>

<div>
  <PageHeader icon="shield" title={m.common_security()} back="/app/admin" />

  {#if summaryQuery.error}<QueryErrorBanner
      message={summaryQuery.error}
      queryKey={keys.admin.securitySummary()} />{/if}
  {#if summary}
    <KpiStrip tiles={kpis} />
    {#if targetBars.length > 0}
      <div
        class="card mb-9 max-w-2xl overflow-visible rounded-none border-0 bg-transparent p-0">
        <SectionLabel
          label={m.admin_security_targeted_identifiers()}
          badge={m.admin_security_seven_days()}
          class="mb-3" />
        <RankBars items={targetBars} />
      </div>
    {/if}
  {:else if summaryQuery.loading}
    <div class="animate-pulse">
      <KpiStripSkeleton count={4} />
      <RankBarsSkeleton
        count={1}
        titleClass="skeleton h-3 w-1/2 rounded"
        labelClass="skeleton h-4 w-1/3 rounded" />
    </div>
  {/if}

  <AdminFilterBar
    count={events.length}
    loading={eventsQuery.loading}
    error={!!error}
    active={activeFilters}
    onReset={resetFilters}>
    <Combobox
      label={m.admin_security_all_types()}
      options={TYPE_OPTIONS}
      values={activeType ? [activeType] : []}
      onChange={(v) => changeType((v[0] as SecurityEventType) || null)} />
    <input
      type="search"
      name="identifier"
      aria-label={m.admin_security_search()}
      enterkeyhint="search"
      bind:value={identifierInput}
      oninput={onIdentifierInput}
      placeholder={m.admin_security_search()}
      class="input bg-surface min-w-0 flex-1 border-transparent" />
  </AdminFilterBar>

  {#if error}
    <QueryErrorBanner
      message={error}
      queryKey={keys.admin.securityEvents({
        type: activeType,
        identifier: identifierFilter,
      })} />
  {:else if eventsQuery.loading}
    <div class="space-y-2">
      {#each { length: 6 } as _, i (i)}
        <div class="card animate-pulse p-3.5">
          <div class="flex items-center gap-2">
            <div class="skeleton h-6 w-28 rounded-full"></div>
            <div class="skeleton h-4 w-44 rounded"></div>
            <div class="skeleton ml-auto h-3 w-28 rounded"></div>
          </div>
          <div class="skeleton mt-3 h-3 w-4/5 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if events.length === 0}
    <EmptyState>
      <p>{activeFilters.length ? m.admin_no_matches() : m.admin_no_data()}</p>
      {#if activeFilters.length}<button
          class="btn btn-ghost mt-3"
          onclick={resetFilters}>
          {m.admin_filters_reset()}
        </button>{/if}
    </EmptyState>
  {:else}
    <SecurityJournal
      {events}
      labels={TYPE_LABELS}
      tones={TYPE_TONES}
      copiedId={copiedEventId}
      oncopy={(event) => void copyEvent(event)} />

    {#if eventsQuery.hasNextPage}
      <LoadMoreButton query={eventsQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}
</div>

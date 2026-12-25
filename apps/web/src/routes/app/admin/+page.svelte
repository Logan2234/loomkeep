<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";
  import * as env from "$app/env/public";
  import { adminAttentionData } from "#lib/admin/admin-attention.js";
  import {
    getAdminBackupFiles,
    getAdminJobs,
    getAdminOverview,
    getAdminServices,
  } from "#lib/api/client.js";
  import { getAdminSurvey } from "#lib/api/admin.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import BetaBadge from "#lib/premium/BetaBadge.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { splitAdminServices } from "#lib/admin/admin-services.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
  import { adminJobLabel } from "#lib/constants/admin-presentation.js";
  import { DOCS_URL, GITHUB_REPO_URL } from "#lib/constants/external-links.js";
  import { formatDate, formatNumber, formatRelative } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useAdminUpdateAvailable } from "#lib/admin/admin-update.svelte.js";
  import { useReportsPendingCount } from "#lib/reports/reports-pending.svelte.js";
  import AttentionLink from "./AttentionLink.svelte";
  import type { IconName } from "#lib/types/icon-name.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { adminSearch } from "./admin-search.svelte";
  import AdminSearchField from "./AdminSearchField.svelte";
  import AdminSearchResults from "./AdminSearchResults.svelte";
  import OverviewFigure from "./OverviewFigure.svelte";
  import DashboardTile from "./components/DashboardTile.svelte";
  import { surveyDialog } from "./components/survey-dialog.svelte.js";

  const overviewQuery = createApiQuery(() => ({
    key: keys.admin.overview(),
    fetch: getAdminOverview,
    // The "online now" counter is live: re-read it while the page is open.
    refetchInterval: 30_000,
  }));
  const servicesQuery = createApiQuery(() => ({
    key: keys.admin.services(),
    fetch: getAdminServices,
  }));
  const jobsQuery = createApiQuery(() => ({
    key: keys.admin.jobs(),
    fetch: () => getAdminJobs().then((r) => r.jobs),
  }));
  const backupsQuery = createApiQuery(() => ({
    key: keys.admin.backups(),
    fetch: getAdminBackupFiles,
  }));
  const reportsPending = useReportsPendingCount();
  const adminUpdate = useAdminUpdateAvailable();
  const surveyQuery = createApiQuery(() => ({
    key: keys.admin.survey(),
    fetch: getAdminSurvey,
    retry: 0,
  }));
  const surveyState = $derived(surveyQuery.data?.state);

  const overview = $derived(overviewQuery.data);
  const services = $derived(servicesQuery.data?.services ?? null);
  const jobs = $derived(jobsQuery.data);
  const backups = $derived(backupsQuery.data?.files);
  const attention = $derived(
    adminAttentionData(services, jobs, backupsQuery.data),
  );
  const loadingText = (loading: boolean) =>
    loading ? m.common_loading() : m.common_unavailable();

  const usersTotal = $derived(overview?.accounts ?? null);
  const usersDelta7d = $derived(overview?.newAccountsLast7Days ?? null);
  const usersOnline = $derived(overview?.connectedNow ?? null);

  /** A service counts as degraded once it's live/required and either unconfigured or unreachable. */
  function isDegraded(s: ServiceStatusItemDto): boolean {
    if (s.comingSoon) return false;
    if (!s.configured) return s.required;
    return s.reachable === false;
  }
  const servicesLive = $derived(
    splitAdminServices(services ?? [], isHostedInstance()).listed.filter(
      (s) => !s.comingSoon,
    ),
  );
  const servicesDegraded = $derived(servicesLive.filter(isDegraded).length);

  const jobsFailedRecent = $derived(
    jobs?.filter((j) => j.runs[0]?.status === "FAILURE").length ?? null,
  );
  const jobsLastRunAt = $derived.by(() => {
    if (!jobs) return null;
    const starts = jobs
      .map((j) => j.runs[0]?.startedAt)
      .filter((d): d is string => !!d);
    return starts.length > 0 ? starts.reduce((a, b) => (a > b ? a : b)) : null;
  });

  const cacheTotal = $derived(overview?.cachedItems ?? null);

  /** Per-row metric, only shown when a cheap real number backs it — no invented data. */
  const metricByHref = $derived.by((): Record<string, string | undefined> => {
    return {
      "/app/admin/users":
        usersTotal !== null ? formatNumber(usersTotal) : undefined,
      "/app/admin/communications":
        overview !== null
          ? m.admin_push_subscribers_count({
              count: formatNumber(overview.accountsWithPush),
            })
          : undefined,
      "/app/admin/services": services
        ? `${servicesLive.length - servicesDegraded}/${servicesLive.length}`
        : undefined,
      "/app/admin/jobs": jobsLastRunAt
        ? formatRelative(jobsLastRunAt)
        : undefined,
      "/app/admin/backup":
        backups && attention.latest
          ? m.admin_backup_count_latest({
              count: attention.available.length,
              date: formatRelative(attention.latest.createdAt),
            })
          : backups
            ? m.admin_no_backups()
            : undefined,
      "/app/admin/cache":
        cacheTotal !== null
          ? m.common_item_count_many({ count: formatNumber(cacheTotal) })
          : undefined,
      "/app/admin/reports": !reportsPending.available
        ? undefined
        : reportsPending.count > 0
          ? m.admin_reports_pending_count({ count: reportsPending.count })
          : m.admin_up_to_date(),
    };
  });

  // In place of a figure, a word would run over its neighbour.
  const figureText = (loading: boolean) => (loading ? "…" : "–");

  const grouped = VISIBLE_ADMIN_NAV_GROUPS;

  const v2 = isUiV2();
  let searchInput = $state<HTMLInputElement>();
  const searching = $derived(!!adminSearch.query.trim());

  /** What asks for an administrator, the urgent first. */
  const todo = $derived.by(() => {
    const items: {
      icon: IconName;
      title: string;
      detail: string;
      tone: "danger" | "warning";
      href?: string;
      onclick?: () => void;
    }[] = [
      ...attention.degraded.map((service) => ({
        icon: "monitor" as const,
        title: service.configured
          ? m.admin_service_down({ name: service.label })
          : m.admin_service_missing({ name: service.label }),
        detail: m.admin_services_title(),
        tone: "danger" as const,
        href: `/app/admin/services#service-${service.key}`,
      })),
      ...attention.failed.map((job) => ({
        icon: "calendar" as const,
        title: m.admin_job_failed({ name: adminJobLabel(job.key) }),
        detail: m.admin_jobs_title(),
        tone: "danger" as const,
        href: `/app/admin/jobs#job-${job.key}`,
      })),
      ...attention.overdueHost.map((job) => ({
        icon: "calendar" as const,
        title: adminJobLabel(job.key),
        detail: m.admin_jobs_late_since({
          date: formatDate(job.overdueSince!),
        }),
        tone: "warning" as const,
        href: `/app/admin/jobs#job-${job.key}`,
      })),
    ];
    if (
      appConfig.socialEnabled &&
      reportsPending.available &&
      reportsPending.count > 0
    )
      items.push({
        icon: "flag",
        title: m.admin_social_reports_title(),
        detail: m.admin_reports_pending_count({ count: reportsPending.count }),
        tone: "warning",
        href: "/app/admin/reports?status=PENDING",
      });
    if (backupsQuery.data && (attention.anomalies || !attention.latest))
      items.push({
        icon: "archive",
        title: attention.anomalies
          ? m.admin_backup_anomalies({ count: attention.anomalies })
          : m.admin_no_backup_yet(),
        detail: m.admin_backup_title(),
        tone: "warning",
        href: "/app/admin/backup",
      });
    if (adminUpdate.available)
      items.push({
        icon: "sparkles",
        title: m.admin_update_attention(),
        detail: m.admin_services_title(),
        tone: "warning",
        href: "/app/admin/services",
      });
    if (surveyState === "row")
      items.push({
        icon: "heart",
        title: m.admin_survey_attention_title(),
        detail: m.admin_survey_attention_detail(),
        tone: "warning",
        onclick: () => (surveyDialog.open = true),
      });
    return items;
  });
  const todoPending = $derived(
    overviewQuery.loading ||
      servicesQuery.loading ||
      jobsQuery.loading ||
      backupsQuery.loading ||
      (appConfig.socialEnabled &&
        !reportsPending.available &&
        !reportsPending.error),
  );
  const todoPartial = $derived(
    !!servicesQuery.error ||
      !!jobsQuery.error ||
      !!backupsQuery.error ||
      (appConfig.socialEnabled && !!reportsPending.error),
  );
</script>

<div>
  <PageHeader
    icon="shield"
    title={m.admin_dashboard_title()}
    back="/app"
    backInHistory>
    {#snippet actions()}
      <div class="flex shrink-0 items-center gap-2.5">
        <a
          href={`${DOCS_URL}/self-hosting/administration/`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={v2 && layout.compact ? m.admin_docs_link() : undefined}
          class={v2 && layout.compact
            ? "btn-icon h-11 w-11"
            : "btn btn-ghost shrink-0"}>
          <Icon
            name="book-open"
            class={v2 && layout.compact ? "h-5 w-5" : "h-4 w-4"} />
          {#if !(v2 && layout.compact)}{m.admin_docs_link()}{/if}
        </a>
        {#if v2 && !layout.compact}
          <AdminSearchField bind:input={searchInput} class="w-72" />
        {/if}
      </div>
    {/snippet}
  </PageHeader>

  {#if v2 && layout.compact}
    <AdminSearchField bind:input={searchInput} class="mb-6" />
  {/if}

  {#if v2 && searching}
    <AdminSearchResults
      onclear={() => {
        adminSearch.query = "";
        searchInput?.focus();
      }} />
  {/if}

  <div hidden={v2 && searching}>
    {#if v2}
      {@render figures()}
    {:else}
      <!-- Each indicator links to its operational page. -->
      <div
        class="border-border bg-border mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-3 {appConfig.socialEnabled
          ? 'lg:grid-cols-5'
          : 'lg:grid-cols-4'}">
        <DashboardTile
          href="/app/admin/users"
          dot={overview ? "success" : "dim"}
          label={m.common_users()}
          value={usersTotal !== null
            ? formatNumber(usersTotal)
            : loadingText(overviewQuery.loading)}
          hint={usersDelta7d !== null
            ? m.admin_users_added_7d({ count: formatNumber(usersDelta7d) })
            : " "}>
          <span class="text-dim flex items-center gap-1.5 text-xs">
            {#if usersOnline !== null}
              <span
                class="bg-success h-1.5 w-1.5 rounded-full"
                aria-hidden="true"></span>
              {m.admin_users_online_now({ count: formatNumber(usersOnline) })}
            {:else}
              &nbsp;
            {/if}
          </span>
        </DashboardTile>

        <DashboardTile
          href="/app/admin/services"
          dot={!services ? "dim" : servicesDegraded > 0 ? "danger" : "success"}
          label={m.admin_services_title()}
          value={services
            ? `${servicesLive.length - servicesDegraded}/${servicesLive.length}`
            : loadingText(servicesQuery.loading)}
          alert={servicesDegraded > 0}
          hint={services
            ? servicesDegraded > 0
              ? m.admin_degraded_count({ count: servicesDegraded })
              : m.admin_services_all_healthy()
            : m.common_unavailable()} />

        <DashboardTile
          href="/app/admin/jobs"
          dot={jobsFailedRecent === null
            ? "dim"
            : jobsFailedRecent
              ? "danger"
              : "success"}
          label={m.admin_jobs_last_failure()}
          value={jobsFailedRecent !== null
            ? formatNumber(jobsFailedRecent)
            : loadingText(jobsQuery.loading)}
          alert={!!jobsFailedRecent}
          hint={jobsLastRunAt
            ? m.admin_last_run({ date: formatRelative(jobsLastRunAt) })
            : m.common_unavailable()} />

        {#if appConfig.socialEnabled}
          <DashboardTile
            href="/app/admin/reports"
            dot={!reportsPending.available
              ? "dim"
              : reportsPending.count > 0
                ? "danger"
                : "success"}
            label={m.admin_social_reports_title()}
            value={reportsPending.available
              ? formatNumber(reportsPending.count)
              : loadingText(!reportsPending.error)}
            alert={reportsPending.count > 0}
            hint={!reportsPending.available
              ? loadingText(!reportsPending.error)
              : reportsPending.count > 0
                ? m.admin_moderation_pending()
                : m.admin_up_to_date()} />
        {/if}

        <DashboardTile
          href="/app/admin/backup"
          label={m.admin_backup_title()}
          valueClass="text-xl"
          value={backupsQuery.data
            ? attention.latest
              ? formatRelative(attention.latest.createdAt)
              : m.admin_no_backups()
            : loadingText(backupsQuery.loading)}
          hint={backupsQuery.data
            ? m.admin_backup_available({ count: attention.available.length })
            : loadingText(backupsQuery.loading)}>
          {#if attention.anomalies}
            <span class="text-warning text-xs">
              {m.admin_backup_anomalies({ count: attention.anomalies })}
            </span>
          {/if}
        </DashboardTile>
      </div>
    {/if}

    {#if overviewQuery.error || servicesQuery.error || jobsQuery.error || backupsQuery.error || reportsPending.error}
      <div class="mb-8 space-y-2" aria-label={m.common_error()}>
        {#if overviewQuery.error}
          <QueryErrorBanner
            class=""
            message={`${m.common_users()}: ${overviewQuery.error}`}
            queryKey={keys.admin.overview()} />
        {/if}
        {#if servicesQuery.error}
          <QueryErrorBanner
            class=""
            message={`${m.admin_services_title()}: ${servicesQuery.error}`}
            queryKey={keys.admin.services()} />
        {/if}
        {#if jobsQuery.error}
          <QueryErrorBanner
            class=""
            message={`${m.admin_jobs_title()}: ${jobsQuery.error}`}
            queryKey={keys.admin.jobs()} />
        {/if}
        {#if backupsQuery.error}
          <QueryErrorBanner
            class=""
            message={`${m.admin_backup_title()}: ${backupsQuery.error}`}
            queryKey={keys.admin.backups()} />
        {/if}
        {#if reportsPending.error}
          <QueryErrorBanner
            class=""
            message={`${m.admin_social_reports_title()}: ${reportsPending.error}`}
            onRetry={reportsPending.retry} />
        {/if}
      </div>
    {/if}

    {#if v2}
      {@render todoList()}
      {@render menu()}
    {:else}
      <section class="card mb-8 p-5" aria-labelledby="admin-attention-title">
        <h2
          id="admin-attention-title"
          class="font-display mb-3 text-lg font-bold">
          {m.admin_attention()}
        </h2>
        <ul class="space-y-1">
          {#each attention.degraded as service (service.key)}<li>
              <AttentionLink
                href={`/app/admin/services#service-${service.key}`}
                icon="gauge"
                title={service.label}
                detail={m.admin_services_title()}
                tone="danger" />
            </li>{/each}
          {#each attention.failed as job (job.key)}<li>
              <AttentionLink
                href={`/app/admin/jobs#job-${job.key}`}
                icon="calendar"
                title={adminJobLabel(job.key)}
                detail={m.common_failure()}
                tone="danger" />
            </li>{/each}
          {#each attention.overdueHost as job (job.key)}<li>
              <AttentionLink
                href={`/app/admin/jobs#job-${job.key}`}
                icon="calendar"
                title={adminJobLabel(job.key)}
                detail={m.admin_jobs_overdue({
                  date: formatDate(job.overdueSince!),
                })}
                tone="warning" />
            </li>{/each}
          {#if appConfig.socialEnabled && reportsPending.available && reportsPending.count > 0}<li>
              <AttentionLink
                href="/app/admin/reports?status=PENDING"
                icon="flag"
                title={m.admin_reports_pending_count({
                  count: reportsPending.count,
                })}
                detail={m.admin_social_reports_title()}
                tone="warning" />
            </li>{/if}
          {#if backupsQuery.data && (attention.anomalies || !attention.latest)}<li>
              <AttentionLink
                href="/app/admin/backup"
                icon="database"
                title={attention.anomalies
                  ? m.admin_backup_anomalies({ count: attention.anomalies })
                  : m.admin_no_backups()}
                detail={m.admin_backup_title()}
                tone="warning" />
            </li>{/if}
          {#if adminUpdate.available}<li>
              <AttentionLink
                href="/app/admin/services"
                icon="sparkles"
                title={m.admin_update_attention()}
                detail={m.admin_services_title()}
                tone="warning" />
            </li>{/if}
          {#if surveyState === "row"}<li>
              <AttentionLink
                onclick={() => (surveyDialog.open = true)}
                icon="heart"
                title={m.admin_survey_attention_title()}
                detail={m.admin_survey_attention_detail()}
                tone="warning" />
            </li>{/if}
        </ul>
        {#if overviewQuery.loading || servicesQuery.loading || jobsQuery.loading || backupsQuery.loading || (appConfig.socialEnabled && !reportsPending.available && !reportsPending.error)}<p
            class="text-dim mt-3 text-sm"
            role="status">
            {m.common_loading()}
          </p>
        {:else if !attention.degraded.length && !attention.failed.length && !attention.overdueHost.length && !(appConfig.socialEnabled && reportsPending.count > 0) && !(backupsQuery.data && (attention.anomalies || !attention.latest)) && !adminUpdate.available && surveyState !== "row"}<p
            class="text-dim text-sm">
            {m.admin_attention_empty()}
          </p>{/if}
        {#if servicesQuery.error || jobsQuery.error || backupsQuery.error || (appConfig.socialEnabled && reportsPending.error)}<p
            class="text-warning mt-3 text-sm">
            {m.admin_attention_partial()}
          </p>{/if}
        {#if surveyState === "link"}
          <button
            type="button"
            class="btn-text mt-3"
            onclick={() => (surveyDialog.open = true)}>
            {m.admin_survey_link()}
          </button>
        {/if}
      </section>

      <div class="grid items-start gap-8 lg:grid-cols-2">
        {#each grouped as cat (cat.label)}
          <section>
            <h2
              class="text-dim mb-2 flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
              {cat.label}
              <span class="bg-border h-px flex-1"></span>
            </h2>
            <div class="border-border overflow-hidden rounded-xl border">
              {#each cat.items as item, i (item.href)}
                <a
                  href={item.href}
                  class="bg-surface hover:bg-surface-2 flex items-center gap-3 px-4 py-3 transition-colors {i >
                  0
                    ? 'border-border border-t'
                    : ''}">
                  <span
                    class="bg-accent/10 text-accent grid h-9 w-9 shrink-0 place-items-center rounded-lg">
                    <Icon name={item.icon} class="h-4.5 w-4.5" />
                  </span>
                  <div class="min-w-0 flex-1">
                    <span class="text-fg flex items-center gap-2 font-semibold">
                      {item.label}
                      {#if appConfig.socialEnabled && item.href === "/app/admin/reports" && reportsPending.count > 0}
                        <span
                          class="bg-accent text-accent-fg rounded-full px-1.5 py-0.5 text-[0.65rem] font-bold">
                          {reportsPending.count}
                        </span>
                      {:else if item.href === "/app/admin/services" && servicesDegraded > 0}
                        <Pill tone="danger" small>
                          {m.admin_degraded_count({ count: servicesDegraded })}
                        </Pill>
                      {/if}
                    </span>
                    <p class="text-dim mt-0.5 text-sm">{item.description}</p>
                  </div>
                  {#if metricByHref[item.href]}
                    <span
                      class="timecode hidden shrink-0 text-xs whitespace-nowrap sm:block">
                      {metricByHref[item.href]}
                    </span>
                  {/if}
                  <Icon
                    name="chevron-right"
                    class="text-dim h-4 w-4 shrink-0" />
                </a>
              {/each}
            </div>
          </section>
        {/each}
      </div>
    {/if}

    <p class="text-dim mt-8 flex items-center justify-center gap-2 text-xs">
      <a
        href={GITHUB_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        class="btn-text font-normal {appConfig.version ? '' : 'invisible'}">
        {m.app_version({ version: appConfig.version })}
        {#if appConfig.gitSha && appConfig.gitSha !== "unknown"}
          <span class="opacity-60">({appConfig.gitSha})</span>
        {/if}
      </a>
      {#if env.PUBLIC_IS_BETA === "true"}<BetaBadge />{/if}
    </p>
  </div>
</div>

{#snippet figures()}
  <div
    class="mt-2 mb-11 grid grid-cols-2 gap-x-7 gap-y-8 sm:grid-cols-3 {appConfig.socialEnabled
      ? 'lg:grid-cols-5'
      : 'lg:grid-cols-4'}">
    <OverviewFigure
      href="/app/admin/users"
      value={usersTotal !== null
        ? formatNumber(usersTotal)
        : figureText(overviewQuery.loading)}
      label={m.common_users()}
      hint={[
        usersOnline !== null
          ? m.admin_users_online_now({ count: formatNumber(usersOnline) })
          : null,
        usersDelta7d
          ? m.admin_users_added_7d({ count: formatNumber(usersDelta7d) })
          : null,
      ]
        .filter(Boolean)
        .join(", ")} />
    <OverviewFigure
      href="/app/admin/services"
      value={services
        ? m.admin_overview_services({
            up: servicesLive.length - servicesDegraded,
            total: servicesLive.length,
          })
        : figureText(servicesQuery.loading)}
      label={m.admin_services_title()}
      hint={services
        ? servicesDegraded > 0
          ? m.admin_overview_to_check({ count: servicesDegraded })
          : m.admin_services_all_healthy()
        : ""}
      tone={servicesDegraded > 0 ? "danger" : "plain"} />
    <OverviewFigure
      href="/app/admin/jobs"
      value={jobsFailedRecent !== null
        ? formatNumber(jobsFailedRecent)
        : figureText(jobsQuery.loading)}
      label={m.admin_overview_jobs_failed()}
      hint={jobsLastRunAt
        ? m.admin_last_run({ date: formatRelative(jobsLastRunAt) })
        : ""}
      tone={jobsFailedRecent ? "danger" : "plain"} />
    {#if appConfig.socialEnabled}
      <OverviewFigure
        href="/app/admin/reports"
        value={reportsPending.available
          ? formatNumber(reportsPending.count)
          : figureText(!reportsPending.error)}
        label={m.admin_social_reports_title()}
        hint={reportsPending.available
          ? reportsPending.count > 0
            ? m.admin_moderation_pending()
            : m.admin_up_to_date()
          : ""}
        tone={reportsPending.count > 0 ? "warning" : "plain"} />
    {/if}
    <OverviewFigure
      href="/app/admin/backup"
      value={backupsQuery.data
        ? attention.latest
          ? formatRelative(attention.latest.createdAt)
          : m.admin_overview_backup_none()
        : figureText(backupsQuery.loading)}
      label={m.admin_backup_title()}
      hint={backupsQuery.data
        ? attention.anomalies
          ? m.admin_backup_anomalies({ count: attention.anomalies })
          : m.admin_backup_available({ count: attention.available.length })
        : ""}
      tone={backupsQuery.data && (attention.anomalies || !attention.latest)
        ? "warning"
        : "plain"} />
  </div>
{/snippet}

{#snippet todoList()}
  <section class="mb-11" aria-labelledby="admin-attention-title">
    <div class="mb-1 flex items-baseline justify-between gap-3">
      <h2 id="admin-attention-title" class="text-xl font-semibold">
        {m.admin_attention()}
      </h2>
      {#if todo.length > 0}
        <span class="text-soft">{todo.length}</span>
      {/if}
    </div>
    <ul>
      {#each todo as item (`${item.href}${item.title}`)}
        <li class="border-border border-b last:border-b-0">
          <svelte:element
            this={item.href ? "a" : "button"}
            href={item.href}
            type={item.href ? undefined : "button"}
            role={item.href ? undefined : "button"}
            onclick={item.onclick}
            class="group flex min-h-16 w-full items-center gap-4 py-2.5 text-left">
            <span
              class="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-[11px] {item.tone ===
              'danger'
                ? 'bg-danger/15 text-danger'
                : 'bg-warning/15 text-warning'}">
              <Icon name={item.icon} class="h-4.5 w-4.5" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{item.title}</span>
              <span class="text-soft block text-[15px]">{item.detail}</span>
            </span>
            <Icon
              name="chevron-right"
              class="text-dim h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none" />
          </svelte:element>
        </li>
      {/each}
    </ul>
    {#if todoPending}
      <p class="text-dim mt-2" role="status">{m.common_loading()}</p>
    {:else if todo.length === 0}
      <p class="text-soft">{m.admin_attention_empty()}</p>
    {/if}
    {#if todoPartial}
      <p class="text-warning mt-3 text-[15px]">{m.admin_attention_partial()}</p>
    {/if}
    {#if surveyState === "link"}
      <button
        type="button"
        class="btn-text mt-3"
        onclick={() => (surveyDialog.open = true)}>
        {m.admin_survey_link()}
      </button>
    {/if}
  </section>
{/snippet}

{#snippet menu()}
  <div class="grid items-start gap-x-14 gap-y-9 lg:grid-cols-2">
    {#each grouped as group (group.label)}
      <section>
        <h2 class="text-soft mb-1 font-semibold">{group.label}</h2>
        <ul>
          {#each group.items as item (item.href)}
            <li>
              <a
                href={item.href}
                class="hover:bg-surface -mx-3 flex min-h-12.5 items-center gap-3.5 rounded-xl px-3 transition-colors duration-150">
                <Icon name={item.icon} class="text-accent h-5 w-5 shrink-0" />
                <span class="min-w-0 flex-1 font-semibold">{item.label}</span>
                {#if metricByHref[item.href]}
                  <span class="text-dim shrink-0 text-[15px]">
                    {metricByHref[item.href]}
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{/snippet}

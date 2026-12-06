<script lang="ts">
  // "Système": what the instance costs to run. Every figure is a live
  // snapshot — nothing here is historised. Database size / per-table
  // breakdown deliberately isn't here — see the Homepage dashboard's "DB"
  // tile (docker/hosted/homepage/services.yaml), sourced from Prometheus instead.
  import type { AdminSystemSectionDto } from "#lib/api/generated/contracts.js";
  import { formatBytes, formatNumber, formatRelative } from "#lib/ui/format.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { adminServiceLabel } from "#lib/constants/admin-presentation.js";
  import StatFigure from "#lib/stats/StatFigure.svelte";
  import { surveyAnswerLabel } from "#lib/constants/instance-survey.js";

  let { stats }: { stats: AdminSystemSectionDto } = $props();

  // A provider is flagged once it has burnt 80 % of its documented daily
  // quota — early enough to react before the day's calls start failing.
  const QUOTA_WARN_PERCENT = 80;

  const providerItems = $derived(
    stats.providerCalls.map((p) => ({
      label: adminServiceLabel("", p.provider),
      value: p.calls,
      display: formatNumber(p.calls),
      badge:
        p.percentUsed === null
          ? { text: m.admin_services_no_limit_badge() }
          : {
              text: m.admin_system_quota_badge({ percent: p.percentUsed }),
              tone:
                p.percentUsed >= QUOTA_WARN_PERCENT
                  ? ("warn" as const)
                  : ("neutral" as const),
            },
    })),
  );

  const opsItems = $derived([
    {
      value: formatNumber(stats.ops.notificationsTotal),
      label: m.admin_system_notifs_total(),
    },
    // A count, not a live/dead ratio: nothing tracks whether an endpoint still
    // answers, so a denominator here would be invented.
    {
      value: formatNumber(stats.ops.pushSubscriptions),
      label: m.admin_system_push_subscriptions(),
    },
    {
      value: formatNumber(stats.ops.failedLogins24h),
      label: m.admin_system_failed_logins(),
    },
    {
      value: stats.ops.lastBackup
        ? formatRelative(stats.ops.lastBackup.createdAt)
        : m.admin_no_backups(),
      label: stats.ops.lastBackup
        ? m.admin_system_last_backup_with_size({
            size: formatBytes(stats.ops.lastBackup.sizeBytes),
          })
        : m.admin_system_last_backup(),
    },
  ]);

  const versionItems = $derived(
    (stats.selfHostedInstances?.versions ?? []).map((v) => ({
      label: v.version,
      value: v.instances,
      display: formatNumber(v.instances),
    })),
  );

  const survey = $derived(stats.selfHostSurvey);

  const surveyGroups = $derived(
    survey
      ? [
          {
            title: m.admin_survey_line_audience(),
            question: "audience" as const,
            counts: survey.audience,
          },
          {
            title: m.admin_survey_line_hosting(),
            question: "hosting" as const,
            counts: survey.hosting,
          },
          {
            title: m.admin_survey_line_source(),
            question: "source" as const,
            counts: survey.source,
          },
          {
            title: m.admin_survey_line_reasons(),
            question: "reasons" as const,
            counts: survey.reasons,
          },
          {
            title: m.admin_survey_line_media(),
            question: "media" as const,
            counts: survey.media,
          },
          {
            title: m.admin_survey_line_previous(),
            question: "previousTools" as const,
            counts: survey.previousTools,
          },
        ]
          .filter((group) => group.counts.length > 0)
          .map((group) => ({
            ...group,
            items: group.counts.map((row) => ({
              label: surveyAnswerLabel(group.question, row.value),
              value: row.count,
              display: formatNumber(row.count),
            })),
          }))
      : [],
  );

  const localeItems = $derived(
    (survey?.locales ?? []).map((row) => ({
      label: row.value.toUpperCase(),
      value: row.count,
      display: formatNumber(row.count),
    })),
  );
</script>

<div class="grid gap-3.5 lg:grid-cols-2">
  <div class="card p-4">
    <h3 class="font-display text-[0.9375rem] font-bold">
      {m.admin_system_api_calls_title()}
    </h3>
    <p class="text-dim mt-0.5 mb-3.5 text-xs">
      {m.common_today()}
    </p>
    {#if providerItems.length === 0}
      <p class="text-dim text-sm">{m.admin_system_no_calls_today()}</p>
    {:else}
      <RankBars items={providerItems} />
    {/if}
    <p class="text-dim mt-2.5 text-xs italic">
      {m.admin_system_quota_detail_hint()}
      <a href="/app/admin/services" class="link-accent not-italic">
        {m.admin_services_title()}
      </a>.
    </p>
  </div>

  <div class="card p-4">
    <h3 class="font-display text-[0.9375rem] font-bold">
      {m.admin_system_ops_signals_title()}
    </h3>
    <p class="text-dim mt-0.5 mb-3.5 text-xs">{m.admin_system_misc()}</p>
    <div class="grid grid-cols-2 gap-3">
      {#each opsItems as item (item.label)}
        <StatFigure value={item.value} label={item.label} />
      {/each}
    </div>
    <p class="text-dim mt-3 text-xs italic">
      {m.admin_system_ops_hint()}
    </p>
  </div>

  {#if stats.selfHostedInstances}
    <div class="card p-4">
      <h3 class="font-display text-[0.9375rem] font-bold">
        {m.admin_system_instances_title()}
      </h3>
      <p class="text-dim mt-0.5 mb-3.5 text-xs">
        {m.admin_system_instances_period()}
      </p>
      {#if stats.selfHostedInstances.active30d === 0}
        <p class="text-dim text-sm">{m.admin_system_instances_empty()}</p>
      {:else}
        <div class="mb-3.5">
          <StatFigure
            value={stats.selfHostedInstances.active30d}
            label={m.admin_system_instances_title()} />
        </div>
        <RankBars items={versionItems} />
      {/if}
      <p class="text-dim mt-3 text-xs italic">
        {m.admin_system_instances_hint()}
      </p>
    </div>
  {/if}

  {#if survey}
    <div class="card p-4 lg:col-span-2">
      <h3 class="font-display text-[0.9375rem] font-bold">
        {m.admin_survey_stats_title()}
      </h3>
      <p class="text-dim mt-0.5 mb-3.5 text-xs">
        {m.admin_survey_stats_total({ count: survey.total })}
      </p>
      {#if survey.total === 0}
        <p class="text-dim text-sm">{m.admin_survey_stats_empty()}</p>
      {:else}
        <div class="grid gap-x-8 gap-y-5 md:grid-cols-2">
          {#each surveyGroups as group (group.question)}
            <div>
              <h4 class="mb-2 text-sm font-bold">{group.title}</h4>
              <RankBars items={group.items} />
            </div>
          {/each}
          {#if localeItems.length > 0}
            <div>
              <h4 class="mb-2 text-sm font-bold">
                {m.admin_survey_stats_locales()}
              </h4>
              <RankBars items={localeItems} />
            </div>
          {/if}
        </div>
        {#if survey.missing.length > 0}
          <h4 class="mt-5 mb-2 text-sm font-bold">
            {m.admin_survey_stats_missing()}
          </h4>
          <ul class="space-y-2 text-sm">
            {#each survey.missing as note (note.day + note.text)}
              <li>
                <span class="timecode mr-2 text-xs">
                  {note.day} · {note.version}
                </span>
                {note.text}
              </li>
            {/each}
          </ul>
        {/if}
        {#if survey.contacts.length > 0}
          <h4 class="mt-5 mb-2 text-sm font-bold">
            {m.admin_survey_stats_contacts()}
          </h4>
          <ul class="space-y-1 text-sm">
            {#each survey.contacts as contact (contact.day + contact.email)}
              <li>
                <span class="timecode mr-2 text-xs">{contact.day}</span>
                {contact.email}
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
      <p class="text-dim mt-3 text-xs italic">
        {m.admin_survey_stats_hint()}
      </p>
    </div>
  {/if}
</div>

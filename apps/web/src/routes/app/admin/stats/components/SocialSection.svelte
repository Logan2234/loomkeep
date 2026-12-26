<script lang="ts">
  // "Social": what the P4 surface actually produced, instance-wide. Only
  // mounted when the API reports the section enabled (SOCIAL_ENABLED).
  import Columns from "#lib/stats/Columns.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import StatsCard from "./StatsCard.svelte";
  import type { EnabledSocialSectionDto } from "#lib/api/generated/contracts.js";
  import { getAdminSocialActivityTrend } from "#lib/api/client.js";
  import HistogramBars from "#lib/stats/HistogramBars.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StatFigure from "#lib/stats/StatFigure.svelte";
  import { REPORT_CATEGORY_LABELS } from "#lib/constants/report-labels.js";
  import { formatNumber, formatPercent } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import TrendPeriodCard from "./TrendPeriodCard.svelte";

  let { stats }: { stats: EnabledSocialSectionDto } = $props();

  const totals = $derived([
    {
      value: formatNumber(stats.totals.reviews),
      label: m.profile_reviews_count_plural(),
    },
    {
      value: formatNumber(stats.totals.comments),
      label: m.common_comments(),
    },
    { value: formatNumber(stats.totals.lists), label: m.common_lists() },
    {
      value: formatNumber(stats.totals.follows),
      label: m.admin_social_total_follows(),
    },
    {
      value: formatNumber(stats.totals.reactions),
      label: m.admin_social_total_reactions(),
    },
    {
      value: formatNumber(stats.totals.helpfulVotes),
      label: m.admin_social_total_helpful_votes(),
    },
    {
      value: formatNumber(stats.totals.blocks),
      label: m.admin_social_total_blocks(),
    },
    {
      value: formatPercent(stats.totals.deletedCommentPercent),
      label: m.admin_social_total_deleted_comments(),
    },
  ]);

  const ratingBars = $derived(
    stats.ratings.distribution.map((b) => ({
      label: String(b.rating),
      value: b.count,
    })),
  );

  const contributorItems = $derived(
    stats.topContributors.map((c) => ({
      label: `@${c.username}`,
      value: c.contributions,
    })),
  );

  const categoryItems = $derived(
    stats.reports.byCategory.map((c) => ({
      label: REPORT_CATEGORY_LABELS[c.category],
      value: c.count,
    })),
  );

  // Split over every account on the instance — see the API service for why the
  // denominator isn't narrowed to "socially active" accounts.
  const totalAccounts = $derived(stats.contributors + stats.readers);
  const contributorShare = $derived(
    totalAccounts === 0
      ? null
      : Math.round((stats.contributors / totalAccounts) * 100),
  );
</script>

<TrendPeriodCard
  title={m.admin_social_activity_title()}
  description={m.admin_social_activity_desc()}
  initial={stats.activity}
  load={getAdminSocialActivityTrend}>
  {#snippet footer(trend)}
    <p class="timecode v2:text-sm mt-1.5 text-xs">
      {m.admin_social_activity_footer({ count: formatNumber(trend.total) })}
    </p>
  {/snippet}
</TrendPeriodCard>

<div class="v2:mt-9 mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
  {#each totals as t (t.label)}
    <div class="card v2:border-0 v2:bg-transparent v2:p-0 p-4">
      <StatFigure value={t.value} label={t.label} />
    </div>
  {/each}
</div>

<div
  class="v2:mt-11 v2:gap-x-11 v2:gap-y-11 mt-3.5 grid gap-3.5 lg:grid-cols-3">
  <StatsCard
    title={m.admin_social_reports_title()}
    description={m.admin_social_moderation()}
    class="border-danger/40">
    {#snippet action()}
      <a
        href="/app/admin/reports"
        class="link-accent ml-auto text-xs font-bold">
        {m.admin_social_reports_queue_link()}
      </a>
    {/snippet}
    <div class="grid grid-cols-2 gap-3">
      <StatFigure
        value={formatNumber(stats.reports.pending)}
        label={m.common_pending()}
        alert={stats.reports.pending > 0} />
      <StatFigure
        value={formatNumber(stats.reports.resolved)}
        label={m.admin_social_reports_resolved()} />
      <StatFigure
        value={stats.reports.medianResolutionHours === null
          ? m.admin_metric_no_sample()
          : `${formatNumber(stats.reports.medianResolutionHours)} h`}
        label={m.admin_social_reports_median_delay()} />
      <StatFigure
        value={stats.reports.foundedPercent === null
          ? m.admin_metric_no_sample()
          : formatPercent(stats.reports.foundedPercent)}
        label={m.admin_social_reports_founded_rate()} />
    </div>
    {#if categoryItems.length > 0}
      <p
        class="text-dim v2:text-sm v2:font-semibold v2:normal-case mt-3.5 mb-2 text-xs font-bold uppercase">
        {m.admin_social_by_category()}
      </p>
      <RankBars items={categoryItems} />
    {/if}
  </StatsCard>

  <StatsCard
    title={m.admin_social_ratings_title()}
    description={m.admin_social_ratings_desc({
      avgPart:
        stats.ratings.average === null
          ? ""
          : m.admin_social_ratings_avg_suffix({
              avg: formatNumber(stats.ratings.average),
            }),
      total: formatNumber(stats.ratings.total),
      reviewWord:
        stats.ratings.total > 1
          ? m.profile_reviews_count_plural()
          : m.profile_reviews_count_singular(),
    })}>
    {#if isUiV2()}
      <Columns points={ratingBars} label={m.admin_social_ratings_title()} />
    {:else}
      <HistogramBars bars={ratingBars} />
    {/if}
  </StatsCard>

  <StatsCard
    title={m.admin_social_top_contributors_title()}
    description={m.admin_social_top_contributors_desc()}>
    <RankBars items={contributorItems} />
    <div class="mt-3">
      <StatFigure
        value={contributorShare === null
          ? m.admin_metric_no_sample()
          : `${formatPercent(contributorShare)} / ${formatPercent(100 - contributorShare)}`}
        label={m.admin_social_contributors_readers({
          contributors: formatNumber(stats.contributors),
          total: formatNumber(totalAccounts),
        })} />
    </div>
  </StatsCard>
</div>

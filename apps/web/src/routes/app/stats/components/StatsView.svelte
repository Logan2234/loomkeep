<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getStatsOverview,
    getStatsPiles,
    getStatsWorksByDecade,
    getStatsWorksByRating,
    getVideoTemporal,
  } from "#lib/api/stats.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import { isPileEmpty, pileTile } from "#lib/library/pile.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import InsufficientDataNotice from "#lib/stats/InsufficientDataNotice.svelte";
  import { POSSESSION_STATUS_LABEL } from "#lib/stats/possession-labels.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StackedBar from "#lib/stats/StackedBar.svelte";
  import {
    STATUS_BUCKET_COLOR,
    STATUS_BUCKET_LABEL,
    STATUS_BUCKET_ORDER,
    type StatsDomainChoice,
  } from "#lib/stats/stats-domain.js";
  import StatsPremiumBlock from "#lib/stats/StatsPremiumBlock.svelte";
  import StatsWorksModal from "#lib/stats/StatsWorksModal.svelte";
  import YearHeatmap from "#lib/stats/YearHeatmap.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { formatNumber, PERCENT_OPTIONS } from "#lib/ui/format.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { STATS_DOMAINS, type StatsDomain } from "@loomkeep/shared/contracts";
  import { Domain } from "@loomkeep/shared/enums";
  import BookDetail from "./BookDetail.svelte";
  import DomainCard from "./DomainCard.svelte";
  import GameDetail from "./GameDetail.svelte";
  import MusicDetail from "./MusicDetail.svelte";
  import PodcastDetail from "./PodcastDetail.svelte";
  import SocialSummary from "./SocialSummary.svelte";
  import VideoDetail from "./VideoDetail.svelte";

  // /app/stats: "All" sums up, each domain keeps its detail in its
  // own tab.
  const enabled = $derived<StatsDomain[]>(
    STATS_DOMAINS.filter(isDomainEnabled),
  );
  // The domain with nothing to count yet, only for who turned it on.
  const planned = $derived(
    [Domain.BOARDGAMES].filter((domain) =>
      auth.user?.enabledDomains?.includes(domain),
    ),
  );
  const tabs = $derived([
    { value: "ALL", label: m.search_tab_all() },
    ...enabled.map((domain) => ({
      value: domain,
      label: DOMAINS[domain].label,
      icon: DOMAINS[domain].icon,
    })),
    ...planned.map((domain) => ({
      value: domain,
      label: DOMAINS[domain].label,
      icon: DOMAINS[domain].icon,
      disabled: true,
    })),
  ]);

  const selected = $derived<StatsDomainChoice>(
    enabled.find((domain) => domain === page.url.searchParams.get("domain")) ??
      "ALL",
  );
  const tabHref = (choice: string) =>
    withSearchParams(page.url, { domain: choice === "ALL" ? null : choice });

  // The rankings, spreads and dates come from the API's ee/stats, empty for
  // whom they're locked: those blocks give way to one that says so.
  const eeLock = useEeLock();
  const locked = $derived(eeLock.locked);

  const overviewQuery = createApiQuery(() => ({
    key: keys.stats.overview(selected),
    fetch: () => getStatsOverview(selected),
  }));
  const overview = $derived(overviewQuery.data);
  const breakdownOf = (domain: StatsDomain) =>
    overview?.breakdowns.find((b) => b.domain === domain);

  const pilesQuery = createApiQuery(() => ({
    key: keys.stats.piles(selected),
    fetch: () => getStatsPiles(selected),
  }));
  const piles = $derived(
    (pilesQuery.data ?? [])
      .filter(({ pile }) => !isPileEmpty(pile))
      .map(({ domain, pile }) => ({ domain, ...pileTile(domain, pile) })),
  );

  const showsYear = $derived(
    selected === "ALL" && !locked && enabled.includes(Domain.MEDIA),
  );
  const yearQuery = createApiQuery(() => ({
    key: keys.stats.videoTemporal("ALL"),
    fetch: () => getVideoTemporal("ALL"),
    enabled: showsYear,
  }));

  // The works behind a bar. Keyed on what was pressed, so a slow answer never
  // lands under another one's title.
  let drill = $state<{ by: "rating" | "decade"; value: number } | null>(null);
  const drillQuery = createApiQuery(() => {
    const { by, value } = drill ?? { by: "rating" as const, value: 0 };
    const domain = selected;
    return {
      key: keys.stats.works(domain, by, value),
      fetch: () =>
        by === "decade"
          ? getStatsWorksByDecade(domain, value)
          : getStatsWorksByRating(domain, value),
      enabled: drill !== null,
    };
  });
</script>

{#snippet pileFigures()}
  {#each piles as pile (pile.domain)}
    <Figure
      value={pile.value}
      unit={pile.unit}
      label={pile.label}
      hint={pile.hint} />
  {/each}
{/snippet}

<div class="mx-auto max-w-5xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon="stats"
    title={m.common_stats()} />

  <Tabs
    class="mb-7"
    label={m.common_stats()}
    {tabs}
    current={selected as string}
    onSelect={(choice) =>
      void goto(tabHref(choice), { replace: true, reset: false })} />

  <TabPanels current={selected}>
    {#if overviewQuery.error}
      <Banner variant="error">{overviewQuery.error}</Banner>
    {:else if !overview}
      <div class="grid grid-cols-2 gap-5 md:grid-cols-4" aria-hidden="true">
        {#each { length: 4 } as _, i (i)}
          <div>
            <div class="skeleton h-10 w-24 rounded-lg"></div>
            <div class="skeleton mt-2.5 h-4 w-28 rounded"></div>
          </div>
        {/each}
      </div>
    {:else if overview.total === 0}
      <EmptyState art="chart">{m.stats_empty()}</EmptyState>
    {:else}
      <div class="flex flex-col gap-11">
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Figure large value={overview.total} label={m.common_works()} />
          <Figure
            large
            value={formatNumber(overview.completionRate, PERCENT_OPTIONS)}
            label={m.stats_finished()} />
          <Figure
            large
            value={formatNumber(overview.abandonRate, PERCENT_OPTIONS)}
            label={m.stats_dropped()} />
          <Figure
            large
            value={overview.averageRating ?? "—"}
            label={m.stats_avg_rating()} />
        </div>

        {#if selected === "MEDIA"}
          <VideoDetail
            breakdown={breakdownOf("MEDIA")}
            {locked}
            pile={pileFigures} />
        {:else if selected === "GAMES"}
          <GameDetail
            breakdown={breakdownOf("GAMES")}
            {locked}
            pile={pileFigures} />
        {:else if selected === "BOOKS"}
          <BookDetail
            breakdown={breakdownOf("BOOKS")}
            {locked}
            pile={pileFigures} />
        {:else if selected === "MUSIC"}
          <MusicDetail
            breakdown={breakdownOf("MUSIC")}
            {locked}
            pile={pileFigures} />
        {:else if selected === "PODCASTS"}
          <PodcastDetail
            breakdown={breakdownOf("PODCASTS")}
            pile={pileFigures} />
        {:else}
          {#if piles.length > 0}
            <SideBlock title={m.pile_title()}>
              <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                {@render pileFigures()}
              </div>
            </SideBlock>
          {/if}
          {#if showsYear && yearQuery.data}
            <SideBlock title={m.stats_year_on_screen()}>
              <YearHeatmap days={yearQuery.data.heatmap} />
            </SideBlock>
          {/if}
        {/if}

        <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
          {#if selected === "ALL"}
            <SideBlock title={m.stats_composition()}>
              <StackedBar
                segments={overview.breakdowns.map((b) => ({
                  label: DOMAINS[b.domain].label,
                  icon: DOMAINS[b.domain].icon,
                  color: DOMAINS[b.domain].accent,
                  value: b.total,
                }))} />
            </SideBlock>
          {:else}
            <SideBlock title={m.stats_progression()}>
              <StackedBar
                segments={STATUS_BUCKET_ORDER.map((bucket) => ({
                  label: STATUS_BUCKET_LABEL[bucket],
                  color: STATUS_BUCKET_COLOR[bucket],
                  value:
                    breakdownOf(selected)?.byStatus.find(
                      (s) => s.bucket === bucket,
                    )?.count ?? 0,
                }))} />
            </SideBlock>
          {/if}
          {#if !locked}
            <SideBlock title={m.stats_your_ratings()}>
              {#if overview.ratedCount > 0}
                <Columns
                  points={overview.ratingDistribution.map((b) => ({
                    label: String(b.rating),
                    value: b.count,
                  }))}
                  label={m.stats_your_ratings()}
                  onSelect={(rating) =>
                    (drill = { by: "rating", value: Number(rating) })} />
              {:else}
                <p class="text-dim">{m.stats_no_rated()}</p>
              {/if}
            </SideBlock>
          {/if}
        </div>

        {#if selected === "ALL" && enabled.length > 1}
          <SideBlock title={m.stats_by_domain()}>
            <div class="grid gap-3 md:grid-cols-2">
              {#each enabled as domain (domain)}
                <DomainCard
                  {domain}
                  breakdown={breakdownOf(domain)}
                  href={tabHref(domain)} />
              {/each}
            </div>
          </SideBlock>
        {/if}

        <!-- A podcast has no release decade, and isn't owned. -->
        {#if !locked && selected !== "PODCASTS"}
          <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
            <SideBlock title={m.stats_decade()}>
              {#if overview.decades.length > 0}
                <Columns
                  points={overview.decades.map((b) => ({
                    label: String(b.decade),
                    value: b.count,
                  }))}
                  label={m.stats_decade()}
                  onSelect={(decade) =>
                    (drill = { by: "decade", value: Number(decade) })} />
              {:else}
                <p class="text-dim">{m.stats_no_decade()}</p>
              {/if}
            </SideBlock>
            <SideBlock title={m.stats_how_you_have_them()}>
              {#if overview.possession.sufficientData}
                <RankBars
                  items={overview.possession.byStatus
                    .map((s) => ({
                      label: POSSESSION_STATUS_LABEL[s.status] ?? s.status,
                      value: s.count,
                    }))
                    .sort((a, b) => b.value - a.value)} />
              {:else}
                <InsufficientDataNotice
                  domain={selected === "ALL" ? undefined : selected}
                  renseignedRatio={overview.possession.renseignedRatio} />
              {/if}
            </SideBlock>
          </div>
        {/if}

        {#if selected === "ALL" && appConfig.socialEnabled && !locked}
          <SocialSummary />
        {/if}
        {#if locked}
          <StatsPremiumBlock />
        {/if}
      </div>
    {/if}
  </TabPanels>
</div>

{#if drill}
  <StatsWorksModal
    title={drill.by === "decade"
      ? m.stats_modal_released({ decade: drill.value })
      : m.stats_modal_rated({ rating: drill.value })}
    works={drillQuery.data ?? []}
    loading={drillQuery.loading}
    error={drillQuery.error}
    onclose={() => (drill = null)} />
{/if}

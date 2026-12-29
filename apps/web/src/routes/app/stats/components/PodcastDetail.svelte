<script lang="ts">
  import type {
    DomainStatusBreakdownDto,
    PodcastRankDto,
  } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getDormantPodcasts,
    getPodcastStats,
    getPodcastTemporal,
  } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import { listensPerMonth, listensPerYear } from "#lib/stats/listens.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StatsWorksModal from "#lib/stats/StatsWorksModal.svelte";
  import {
    formatHours,
    formatNumber,
    hoursParts,
    PERCENT_OPTIONS,
  } from "#lib/ui/format.js";
  import { genreLabel } from "#lib/work/genre-label.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { StatsWindow, WatchStaleness } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";
  import ActivityYear from "./ActivityYear.svelte";
  import WhenBlock from "./WhenBlock.svelte";

  let {
    breakdown,
    locked,
    pile,
  }: {
    breakdown: DomainStatusBreakdownDto | undefined;
    locked: boolean;
    pile: Snippet;
  } = $props();

  const statsQuery = createApiQuery(() => ({
    key: keys.stats.podcasts(),
    fetch: getPodcastStats,
  }));
  const podcasts = $derived(statsQuery.data);
  const following = $derived(
    breakdown?.byStatus.find((s) => s.bucket === "IN_PROGRESS")?.count ?? 0,
  );
  // A feed sometimes leaves an episode's length out: the time says so.
  const coverage = $derived(
    podcasts && podcasts.timedListens < podcasts.episodesListened
      ? m.stats_podcasts_coverage({
          pct: Math.floor(
            (podcasts.timedListens / podcasts.episodesListened) * 100,
          ),
        })
      : null,
  );
  // Twelve months overflow a phone.
  const months = $derived(
    listensPerMonth(podcasts?.listensByMonth ?? [], layout.compact ? 6 : 12),
  );
  const years = $derived(listensPerYear(podcasts?.listensByMonth ?? []));
  const episodes = (count: number) =>
    count === 1
      ? m.home_episodes_one({ count })
      : m.home_episodes_many({ count });

  const ranking = (ranks: PodcastRankDto[], name = (label: string) => label) =>
    ranks.map((rank) => ({
      label: name(rank.label),
      value: rank.durationMin,
      display:
        rank.durationMin > 0
          ? formatHours(rank.durationMin)
          : episodes(rank.episodes),
    }));

  let period = $state<StatsWindow>("ALL");
  const temporalQuery = createApiQuery(() => ({
    key: keys.stats.podcastTemporal(period),
    fetch: () => getPodcastTemporal(period),
    enabled: !locked,
    keepPreviousData: true,
  }));

  // How soon an episode is heard: in hours the first day, then in days.
  const delay = $derived.by(() => {
    const hours = podcasts?.releaseListening?.medianHours;
    if (hours === undefined) return null;
    return hours < 24
      ? hoursParts(hours * 60)
      : { value: Math.round(hours / 24), unit: m.stats_days_short() };
  });

  let dormant = $state<WatchStaleness | null>(null);
  const dormantQuery = createApiQuery(() => {
    const kind = dormant;
    return {
      key: keys.stats.dormantPodcasts(kind ?? ""),
      fetch: () => getDormantPodcasts(kind!),
      enabled: kind !== null,
    };
  });
</script>

{#snippet see(kind: WatchStaleness)}
  <button
    type="button"
    class="link-accent mt-0.5 text-sm"
    onclick={() => (dormant = kind)}>
    {m.common_see()}
  </button>
{/snippet}

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if podcasts}
  <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
    <Figure
      {...hoursParts(podcasts.listenDurationMin)}
      label={m.stats_music_duration()}
      hint={coverage} />
    <Figure
      value={podcasts.episodesListened}
      label={m.stats_podcasts_episodes()} />
    <Figure value={following} label={m.stats_podcasts_following()} />
    {@render pile()}
  </div>

  {#if !locked}
    <ActivityYear domain="PODCASTS" />
    <!-- Nothing dated yet: said once, under the listens per month. -->
    {#if temporalQuery.data && years.length > 0}
      <WhenBlock
        title={m.stats_when_you_listen()}
        times={temporalQuery.data}
        bind:period />
    {/if}
  {/if}

  {#if years.length > 0}
    <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
      <SideBlock title={m.stats_music_listens_by_month()}>
        <Columns points={months} label={m.stats_music_listens_by_month()} />
      </SideBlock>
      <SideBlock title={m.stats_music_listens_by_year()}>
        <Columns points={years} label={m.stats_music_listens_by_year()} />
      </SideBlock>
    </div>
  {:else}
    <SideBlock title={m.stats_music_listens_by_month()}>
      <p class="text-dim">{m.stats_music_no_listens()}</p>
    </SideBlock>
  {/if}

  {#if podcasts.topShows.length > 0}
    <SideBlock title={m.stats_podcasts_top_shows()}>
      <RankBars
        items={ranking(
          podcasts.topShows.map(({ title, ...show }) => ({
            label: title,
            ...show,
          })),
        )} />
    </SideBlock>
  {/if}

  {#if !locked}
    {#if podcasts.topGenres.length > 0 || podcasts.topAuthors.length > 0}
      <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
        <SideBlock title={m.stats_favorite_genres()}>
          <RankBars items={ranking(podcasts.topGenres, genreLabel)} />
        </SideBlock>
        <SideBlock title={m.stats_podcasts_top_authors()}>
          <RankBars items={ranking(podcasts.topAuthors)} />
        </SideBlock>
      </div>
    {/if}

    <SideBlock title={m.stats_podcasts_keeping_up()}>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        {#if podcasts.releaseListening && delay}
          <Figure {...delay} label={m.stats_podcasts_delay()} />
          <Figure
            value={formatNumber(
              podcasts.releaseListening.withinWeekShare,
              PERCENT_OPTIONS,
            )}
            label={m.stats_podcasts_within_week()} />
        {/if}
        <Figure value={podcasts.pausedCount} label={m.stats_waiting_paused()}>
          {#snippet action()}
            {#if podcasts.pausedCount > 0}{@render see("PAUSED")}{/if}
          {/snippet}
        </Figure>
        <Figure value={podcasts.ghostCount} label={m.stats_waiting_silent()}>
          {#snippet action()}
            {#if podcasts.ghostCount > 0}{@render see("GHOST")}{/if}
          {/snippet}
        </Figure>
      </div>
    </SideBlock>
  {/if}
{/if}

{#if dormant}
  <StatsWorksModal
    title={dormant === "PAUSED"
      ? m.stats_podcasts_paused()
      : m.stats_podcasts_dormant()}
    works={dormantQuery.data ?? []}
    loading={dormantQuery.loading}
    error={dormantQuery.error}
    onclose={() => (dormant = null)} />
{/if}

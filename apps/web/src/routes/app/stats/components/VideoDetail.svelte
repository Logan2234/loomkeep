<script lang="ts">
  import type {
    DomainStatusBreakdownDto,
    VideoStatsDto,
  } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getVideoSeries,
    getVideoStats,
    getVideoTemporal,
  } from "#lib/api/stats.js";
  import { MEDIA_TYPE_PLURAL_LABEL } from "#lib/constants/media-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import Columns from "#lib/stats/Columns.svelte";
  import CountryMap from "#lib/stats/CountryMap.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StackedBar from "#lib/stats/StackedBar.svelte";
  import StatsWorksModal from "#lib/stats/StatsWorksModal.svelte";
  import YearHeatmap from "#lib/stats/YearHeatmap.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import {
    formatDate,
    formatHours,
    formatMonth,
    formatNumber,
    formatRuntime,
    hoursParts,
  } from "#lib/ui/format.js";
  import { STATS_WINDOWS } from "@loomkeep/shared/contracts";
  import type { StatsWindow, WatchStaleness } from "@loomkeep/shared/contracts";
  import type { MediaType } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";
  import Extremes from "./Extremes.svelte";

  // What the V2 says of one's films, series and anime.
  let {
    breakdown,
    locked,
    pile,
  }: {
    breakdown: DomainStatusBreakdownDto | undefined;
    locked: boolean;
    /** What's left to watch, the last of the figures. */
    pile: Snippet;
  } = $props();

  const statsQuery = createApiQuery(() => ({
    key: keys.stats.video(),
    fetch: getVideoStats,
  }));
  const video = $derived(statsQuery.data);

  let period = $state<StatsWindow>("ALL");
  const temporalQuery = createApiQuery(() => ({
    key: keys.stats.videoTemporal(period),
    fetch: () => getVideoTemporal(period),
    enabled: !locked,
    keepPreviousData: true,
  }));
  const temporal = $derived(temporalQuery.data);

  const PERIODS: Record<StatsWindow, () => string> = {
    ALL: m.search_tab_all,
    YEAR: m.common_year,
    MONTH: m.common_month,
    WEEK: m.common_week,
  };

  // Monday first; the API's days start on Sunday.
  const weekdays = $derived(
    [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
      label: formatDate(new Date(Date.UTC(2026, 7, 30 + weekday)), {
        weekday: "short",
        timeZone: "UTC",
      }),
      value: temporal?.byWeekday.find((w) => w.weekday === weekday)?.count ?? 0,
    })),
  );
  const hours = $derived(
    (temporal?.byHour ?? []).map((h) => ({
      label: m.stats_clock_hour({ hour: h.hour }),
      value: h.count,
    })),
  );
  const months = $derived(
    (temporal?.monthlyMinutes ?? []).map((month) => ({
      label: formatMonth(month.month),
      value: month.minutes,
    })),
  );

  const inProgress = $derived(
    breakdown?.byStatus.find((s) => s.bucket === "IN_PROGRESS")?.count ?? 0,
  );

  const TINT: Record<MediaType, string> = {
    SERIES: "var(--stat-media)",
    ANIME: "color-mix(in srgb, var(--stat-media) 62%, var(--surface-2))",
    MOVIE: "color-mix(in srgb, var(--stat-media) 34%, var(--surface-2))",
  };
  let typesBy = $state<"time" | "count">("time");
  const types = $derived(
    (video?.typeSplit ?? []).map((type) => ({
      label: MEDIA_TYPE_PLURAL_LABEL[type.type],
      color: TINT[type.type],
      value: typesBy === "time" ? type.minutes : type.count,
    })),
  );

  const extreme = (label: string, film: VideoStatsDto["longestFilm"]) =>
    film && {
      label,
      title: film.title,
      href: film.href,
      amount: formatRuntime(film.minutes),
    };
  const days = $derived(video ? Math.round(video.totalMinutes / 1440) : 0);

  let countriesBy = $state<"titles" | "minutes">("titles");

  let staleness = $state<WatchStaleness | null>(null);
  const seriesQuery = createApiQuery(() => {
    const kind = staleness;
    return {
      key: keys.stats.videoSeries(kind ?? ""),
      fetch: () => getVideoSeries(kind!),
      enabled: kind !== null,
    };
  });
</script>

{#snippet see(kind: WatchStaleness)}
  <button
    type="button"
    class="link-accent mt-0.5 text-sm"
    onclick={() => (staleness = kind)}>
    {m.common_see()}
  </button>
{/snippet}

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if video}
  <div class="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-4">
    <Figure
      {...hoursParts(video.totalMinutes)}
      label={m.stats_video_watch_time()}
      hint={days === 1
        ? m.stats_approx_day({ days })
        : m.stats_approx_days({ days })} />
    <Figure
      value={video.episodesWatched}
      label={m.stats_video_episodes()}
      hint={video.avgEpisodeRuntimeMin === null
        ? null
        : m.stats_on_average({
            amount: formatRuntime(video.avgEpisodeRuntimeMin),
          })} />
    <Figure
      value={video.seasonsCompleted}
      label={m.stats_video_seasons()}
      hint={m.stats_video_progress_count({ count: inProgress })} />
    {@render pile()}
  </div>

  {#if temporal}
    <SideBlock title={m.stats_year_on_screen()}>
      <YearHeatmap days={temporal.heatmap} />
    </SideBlock>

    <section>
      <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 class="text-xl font-bold">{m.stats_when_you_watch()}</h2>
        <SegmentedControl
          class="md:ml-auto"
          label={m.stats_when_you_watch()}
          options={STATS_WINDOWS.map((value) => ({
            value,
            label: PERIODS[value](),
          }))}
          value={period}
          onChange={(next) => (period = next)} />
      </div>
      <div class="grid gap-x-10 gap-y-6 md:grid-cols-[2fr_5fr]">
        <Columns
          points={weekdays}
          label={m.stats_video_weekday()}
          height={110} />
        <Columns
          points={hours}
          label={m.stats_video_hour()}
          labelEvery={3}
          height={110} />
      </div>
    </section>

    <SideBlock
      title={m.stats_hours_per_month()}
      note={temporal.mostActiveYear === null
        ? null
        : `${m.stats_video_most_active_year_label()} ${temporal.mostActiveYear}`}>
      <Columns
        points={months}
        label={m.stats_video_monthly_hours()}
        format={formatHours} />
    </SideBlock>
  {/if}

  <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
    <SideBlock title={m.stats_types()}>
      {#snippet action()}
        <SegmentedControl
          label={m.stats_types()}
          options={[
            { value: "time", label: m.common_time() },
            { value: "count", label: m.common_count() },
          ]}
          value={typesBy}
          onChange={(next) => (typesBy = next)} />
      {/snippet}
      <StackedBar
        segments={types}
        formatValue={typesBy === "time" ? formatHours : formatNumber} />
      {#if !locked}
        <Extremes
          items={[
            extreme(m.stats_film_longest(), video.longestFilm),
            extreme(m.stats_film_shortest(), video.shortestFilm),
          ]} />
      {/if}
    </SideBlock>
    {#if !locked}
      <SideBlock title={m.stats_favorite_genres()}>
        <RankBars
          items={video.genres.map((g) => ({
            label: g.genre,
            value: g.count,
          }))} />
      </SideBlock>
    {/if}
  </div>

  {#if !locked && video.countries.length > 0}
    <SideBlock
      title={m.stats_video_countries()}
      note={video.countries.length === 1
        ? m.stats_video_countries_count_one({ count: 1 })
        : m.stats_video_countries_count_many({
            count: video.countries.length,
          })}>
      {#snippet action()}
        <SegmentedControl
          label={m.stats_video_countries()}
          options={[
            { value: "titles", label: m.common_count() },
            { value: "minutes", label: m.common_time() },
          ]}
          value={countriesBy}
          onChange={(next) => (countriesBy = next)} />
      {/snippet}
      <CountryMap countries={video.countries} metric={countriesBy} />
    </SideBlock>
  {/if}

  <SideBlock title={m.stats_waiting()}>
    <div class="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-5">
      <Figure value={inProgress} label={m.library_status_in_progress()} />
      {#if !locked}
        <Figure value={video.pausedCount} label={m.stats_waiting_paused()}>
          {#snippet action()}
            {#if video.pausedCount > 0}{@render see("PAUSED")}{/if}
          {/snippet}
        </Figure>
        <Figure value={video.ghostCount} label={m.stats_waiting_silent()}>
          {#snippet action()}
            {#if video.ghostCount > 0}{@render see("GHOST")}{/if}
          {/snippet}
        </Figure>
        <Figure
          value={video.moviesRewatchedCount}
          label={m.stats_video_rewatched()} />
        <Figure
          value={video.longestBingeCount}
          label={m.stats_waiting_marathon()} />
      {/if}
    </div>
  </SideBlock>
{/if}

{#if staleness}
  <StatsWorksModal
    title={staleness === "PAUSED"
      ? m.stats_video_paused_series()
      : m.stats_video_ghost_series()}
    works={seriesQuery.data ?? []}
    loading={seriesQuery.loading}
    error={seriesQuery.error}
    onclose={() => (staleness = null)} />
{/if}

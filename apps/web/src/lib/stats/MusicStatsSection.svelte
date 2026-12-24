<script lang="ts">
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getMusicStats } from "#lib/api/stats.js";
  import {
    formatDate,
    formatPercent,
    MONTH_SHORT_OPTIONS,
  } from "#lib/ui/format.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import PremiumTeaser from "../premium/PremiumTeaser.svelte";
  import HistogramBars from "./HistogramBars.svelte";
  import RankBars from "./RankBars.svelte";
  import StackedBar from "./StackedBar.svelte";
  import StatTile from "./StatTile.svelte";

  let {
    musicBreakdown,
    locked,
  }: {
    musicBreakdown: DomainStatusBreakdownDto | undefined;
    locked: boolean;
  } = $props();

  const musicStats = createApiQuery(() => ({
    key: keys.stats.music(),
    fetch: getMusicStats,
  }));
  const music = $derived(musicStats.data);
  const error = $derived(musicStats.error);

  const listenedCount = $derived(
    musicBreakdown?.byStatus.find((s) => s.bucket === "DONE")?.count ?? 0,
  );

  const hours = $derived(music ? Math.round(music.listenDurationMin / 60) : 0);

  // The last twelve months (six on a phone, where twelve overflow), this
  // one included, the empty ones too.
  const monthBars = $derived.by(() => {
    const counts = new Map(
      (music?.listensByMonth ?? []).map((b) => [b.month, b.count]),
    );
    const months = layout.compact ? 6 : 12;
    const now = new Date();
    return Array.from({ length: months }, (_, i) => {
      const month = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1) + i, 1),
      );
      const key = month.toISOString().slice(0, 7);
      return {
        label: formatDate(`${key}-01`, MONTH_SHORT_OPTIONS),
        value: counts.get(key) ?? 0,
      };
    });
  });

  const yearBars = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const b of music?.listensByMonth ?? []) {
      const year = b.month.slice(0, 4);
      counts.set(year, (counts.get(year) ?? 0) + b.count);
    }
    return [...counts].map(([label, value]) => ({ label, value }));
  });

  const relistenedItems = $derived(
    (music?.mostRelistened ?? []).map((a) => ({
      label: a.label,
      value: a.count,
    })),
  );

  const artistItems = $derived(
    music
      ? music.topArtists.map((a) => ({ label: a.label, value: a.count }))
      : [],
  );

  const TYPE_TINTS = [
    "var(--stat-music)",
    "color-mix(in srgb, var(--stat-music) 60%, var(--surface))",
    "color-mix(in srgb, var(--stat-music) 38%, var(--surface))",
    "color-mix(in srgb, var(--stat-music) 20%, var(--surface))",
  ];
  const typeSegments = $derived(
    (music ? music.releaseTypeSplit : []).map((t, i) => ({
      label: albumTypeLabel(t.label),
      color: TYPE_TINTS[i % TYPE_TINTS.length],
      value: t.count,
    })),
  );
</script>

{#if error}
  <p class="text-danger text-sm">{error}</p>
{:else if music}
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <StatTile
      value={hours}
      unit={m.common_hours_short()}
      label={m.stats_music_duration()} />
    <StatTile value={listenedCount} label={m.stats_music_listened()} />
    <StatTile
      value={music.distinctArtistsCount}
      label={m.stats_music_distinct_artists()} />
    <StatTile value={music.totalTracks} label={m.stats_music_total_tracks()} />
  </div>

  <div class="mt-5 grid gap-5 md:grid-cols-2">
    <section class="panel md:p-5">
      <h3 class="panel-head font-display text-lg font-bold md:mb-4">
        {m.stats_music_listens_by_month()}
      </h3>
      <div class="panel-body">
        {#if yearBars.length > 0}
          <HistogramBars bars={monthBars} />
        {:else}
          <p class="text-dim text-sm">{m.stats_music_no_listens()}</p>
        {/if}
      </div>
    </section>
    <section class="panel md:p-5">
      <h3 class="panel-head font-display text-lg font-bold md:mb-4">
        {m.stats_music_listens_by_year()}
      </h3>
      <div class="panel-body">
        {#if yearBars.length > 0}
          <HistogramBars bars={yearBars} />
        {:else}
          <p class="text-dim text-sm">{m.stats_music_no_listens()}</p>
        {/if}
      </div>
    </section>
  </div>

  <PremiumTeaser {locked} class="mt-5 block">
    <div class="grid gap-5 md:grid-cols-2">
      <section class="panel md:p-5">
        <h3 class="panel-head font-display text-lg font-bold md:mb-4">
          {m.stats_music_top_artists()}
        </h3>
        <div class="panel-body">
          {#if artistItems.length > 0}
            <RankBars items={artistItems} />
          {:else}
            <p class="text-dim text-sm">{m.stats_music_no_artists()}</p>
          {/if}
        </div>
      </section>
      <section class="panel md:p-5">
        <h3 class="panel-head font-display text-lg font-bold md:mb-4">
          {m.stats_music_most_relistened()}
        </h3>
        <div class="panel-body">
          {#if relistenedItems.length > 0}
            <RankBars items={relistenedItems} />
          {:else}
            <p class="text-dim text-sm">{m.stats_music_no_relistens()}</p>
          {/if}
        </div>
      </section>
      <section class="panel md:p-5">
        <h3 class="panel-head font-display text-lg font-bold md:mb-4">
          {m.stats_music_relisten_share()}
        </h3>
        <div class="panel-body">
          <p class="timecode text-3xl font-bold">
            {formatPercent(music.relistenShare * 100)}
          </p>
        </div>
      </section>
      <section class="panel md:p-5">
        <h3 class="panel-head font-display text-lg font-bold md:mb-4">
          {m.music_release_type()}
        </h3>
        <div class="panel-body">
          {#if typeSegments.length > 0}
            <StackedBar segments={typeSegments} />
          {:else}
            <p class="text-dim text-sm">{m.stats_music_no_albums()}</p>
          {/if}
        </div>
      </section>
    </div>
  </PremiumTeaser>
{/if}

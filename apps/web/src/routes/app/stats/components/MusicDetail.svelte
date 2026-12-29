<script lang="ts">
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getMusicStats } from "#lib/api/stats.js";
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import { listensPerMonth, listensPerYear } from "#lib/stats/listens.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import StackedBar from "#lib/stats/StackedBar.svelte";
  import { formatPercent, hoursParts } from "#lib/ui/format.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { Snippet } from "svelte";
  import ActivityYear from "./ActivityYear.svelte";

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
    key: keys.stats.music(),
    fetch: getMusicStats,
  }));
  const music = $derived(statsQuery.data);
  const listened = $derived(
    breakdown?.byStatus.find((s) => s.bucket === "DONE")?.count ?? 0,
  );
  // Twelve months overflow a phone.
  const months = $derived(
    listensPerMonth(music?.listensByMonth ?? [], layout.compact ? 6 : 12),
  );
  const years = $derived(listensPerYear(music?.listensByMonth ?? []));

  const TINTS = [100, 70, 45, 28];
  const types = $derived(
    (music?.releaseTypeSplit ?? []).map((type, i) => ({
      label: albumTypeLabel(type.label),
      color: `color-mix(in srgb, var(--stat-music) ${TINTS[i % TINTS.length]}%, var(--surface-2))`,
      value: type.count,
    })),
  );
  const counts = (rows: { label: string; count: number }[]) =>
    rows.map(({ label, count }) => ({ label, value: count }));
</script>

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if music}
  <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
    <Figure
      {...hoursParts(music.listenDurationMin)}
      label={m.stats_music_duration()} />
    <Figure value={listened} label={m.stats_music_listened()} />
    {@render pile()}
    <Figure
      value={music.distinctArtistsCount}
      label={m.stats_music_distinct_artists()} />
    <Figure value={music.totalTracks} label={m.stats_music_total_tracks()} />
    {#if !locked}
      <Figure
        value={formatPercent(music.relistenShare * 100)}
        label={m.stats_music_relisten_share()} />
    {/if}
  </div>

  {#if !locked}
    <ActivityYear domain="MUSIC" />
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

  {#if !locked}
    <div class="grid gap-x-14 gap-y-11 md:grid-cols-2">
      <SideBlock title={m.stats_music_top_artists()}>
        {#if music.topArtists.length > 0}
          <RankBars items={counts(music.topArtists)} />
        {:else}
          <p class="text-dim">{m.stats_music_no_artists()}</p>
        {/if}
      </SideBlock>
      <SideBlock title={m.stats_music_most_relistened()}>
        {#if music.mostRelistened.length > 0}
          <RankBars items={counts(music.mostRelistened)} />
        {:else}
          <p class="text-dim">{m.stats_music_no_relistens()}</p>
        {/if}
      </SideBlock>
      <SideBlock title={m.music_release_type()}>
        {#if types.length > 0}
          <StackedBar segments={types} />
        {:else}
          <p class="text-dim">{m.stats_music_no_albums()}</p>
        {/if}
      </SideBlock>
    </div>
  {/if}
{/if}

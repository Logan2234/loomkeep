<script lang="ts">
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getPodcastStats } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import { listensPerMonth, listensPerYear } from "#lib/stats/listens.js";
  import RankBars from "#lib/stats/RankBars.svelte";
  import { formatHours, hoursParts } from "#lib/ui/format.js";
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
</script>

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
        items={podcasts.topShows.map((show) => ({
          label: show.title,
          value: show.durationMin,
          display:
            show.durationMin > 0
              ? formatHours(show.durationMin)
              : episodes(show.episodes),
        }))} />
    </SideBlock>
  {/if}
{/if}

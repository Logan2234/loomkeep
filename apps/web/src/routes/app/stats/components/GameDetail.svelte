<script lang="ts">
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getGameStats } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import Figure from "#lib/stats/Figure.svelte";
  import FigureGrid from "#lib/stats/FigureGrid.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import { formatHours, formatRating, hoursParts } from "#lib/ui/format.js";
  import { genreLabel } from "#lib/work/genre-label.js";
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
    key: keys.stats.games(),
    fetch: getGameStats,
  }));
  const games = $derived(statsQuery.data);
  const completed = $derived(
    breakdown?.byStatus.find((s) => s.bucket === "DONE")?.count ?? 0,
  );
  const days = $derived(
    games ? Math.round(games.totalPlaytimeMinutes / 1440) : 0,
  );

  const named = <T extends { label: string }>(row: T): T => ({
    ...row,
    label: genreLabel(row.label),
  });
  const counts = (rows: { label: string; count: number }[]) =>
    rows.map(({ label, count }) => ({ label, value: count }));
  const ratings = (rows: { label: string; averageRating: number }[]) =>
    rows.map(({ label, averageRating }) => ({
      label,
      value: averageRating,
      display: formatRating(averageRating),
    }));
</script>

{#snippet rank(
  title: string,
  items: { label: string; value: number; display?: string }[],
  empty: string,
)}
  <SideBlock {title}>
    {#if items.length > 0}
      <RankBars {items} />
    {:else}
      <p class="text-dim">{empty}</p>
    {/if}
  </SideBlock>
{/snippet}

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if games}
  <FigureGrid columns={3}>
    <Figure
      {...hoursParts(games.totalPlaytimeMinutes)}
      label={m.game_playtime()}
      hint={days === 1
        ? m.stats_approx_day({ days })
        : m.stats_approx_days({ days })} />
    <Figure
      value={completed}
      label={m.stats_games_completed()}
      hint={games.avgPlaytimePerCompletedMinutes
        ? m.stats_on_average({
            amount: formatHours(games.avgPlaytimePerCompletedMinutes),
          })
        : null} />
    {@render pile()}
    <Figure
      value={games.neverLaunchedCount}
      label={m.stats_games_never_launched()} />
    <Figure
      value={games.pausedInProgressCount}
      label={m.stats_games_paused()} />
    <Figure value={games.replaysCount} label={m.stats_games_replays()} />
  </FigureGrid>

  {#if !locked}
    <ActivityYear domain="GAMES" />
    {@render rank(
      m.stats_games_top_playtime(),
      games.topGamesByPlaytime.map((game) => ({
        label: game.title,
        value: game.minutes,
        display: formatHours(game.minutes),
      })),
      m.stats_games_no_playtime(),
    )}
    <div class="stats-pair">
      {@render rank(
        m.game_platforms(),
        counts(games.topPlatforms),
        m.common_nothing_yet(),
      )}
      {@render rank(
        m.stats_favorite_genres(),
        counts(games.topGenres.map(named)),
        m.common_nothing_yet(),
      )}
      {@render rank(
        m.stats_games_rating_platform(),
        ratings(games.avgRatingByPlatform),
        m.stats_games_no_ratings(),
      )}
      {@render rank(
        m.stats_rating_genre(),
        ratings(games.avgRatingByGenre.map(named)),
        m.stats_games_no_ratings(),
      )}
    </div>
  {/if}
{/if}

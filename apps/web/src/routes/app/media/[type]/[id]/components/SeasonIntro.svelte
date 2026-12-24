<script lang="ts">
  import type { MediaDetailSeasonDto } from "#lib/api/generated/contracts.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatPercent } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import { airDateLabel, scoreLabel } from "./episode-format";

  // A season in one line, then its episodes as a row of lights. Its poster and
  // its synopsis are one click away rather than always on the page.
  let {
    season,
    title,
    tracked,
    canOpenPosters,
    hasPending,
    finished,
    allWatched,
    marking,
    onPosters,
    onReview,
    onMark,
    onUndo,
  }: {
    season: MediaDetailSeasonDto;
    title: string;
    tracked: boolean;
    /** TMDB only: its poster opens the season's gallery. */
    canOpenPosters: boolean;
    /** Aired episodes are left to mark. */
    hasPending: boolean;
    /** Just crossed into fully watched: its lights turn green one by one. */
    finished: boolean;
    allWatched: boolean;
    marking: boolean;
    onPosters: () => void;
    onReview: () => void;
    onMark: () => void;
    onUndo: () => void;
  } = $props();

  /** Past this, a light per episode is a hair: one bar instead. */
  const MAX_LIGHTS = 60;

  const reduced = prefersReducedMotion();
  const uid = $props.id();
  let open = $state(false);
  const count = $derived(season.episodes.length);
  const watched = $derived(season.episodes.filter((e) => e.seen).length);
  const facts = $derived(
    [
      count === 1
        ? m.media_episode_count_one({ count })
        : m.media_season_episode_count({ count }),
      season.airDate?.slice(0, 4),
      season.voteAverage === null
        ? null
        : m.media_score_tmdb({ score: scoreLabel(season.voteAverage) }),
    ]
      .filter(Boolean)
      .join(", "),
  );
  const hasMore = $derived(
    !!season.overview || !!season.coverUrl || !!season.airDate,
  );
</script>

<section aria-label={title}>
  <div class="flex items-center gap-x-1">
    <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
      <h3 class="font-display min-w-0 text-xl font-bold">{title}</h3>
      <p class="text-dim text-sm">{facts}</p>
      {#if hasMore}
        <button
          type="button"
          class="link-accent inline-flex items-center gap-1 text-sm"
          aria-expanded={open}
          aria-controls="{uid}-about"
          onclick={() => (open = !open)}>
          {m.work_about()}
          <Icon
            name="chevron-down"
            class="h-4 w-4 transition-transform duration-200 {open
              ? 'rotate-180'
              : ''}" />
        </button>
      {/if}
    </div>

    {#if tracked && season.id}
      <button
        type="button"
        class="stage-icon"
        aria-label={m.media_season_review()}
        title={m.media_season_review()}
        onclick={onReview}>
        <Icon
          name="star"
          class="h-5 w-5 {season.myRating !== null
            ? 'text-accent fill-current'
            : ''}" />
        {#if season.myRating !== null}
          <span class="text-fg text-sm font-semibold">
            {scoreLabel(season.myRating)}
          </span>
        {/if}
      </button>
    {/if}
    {#if appConfig.socialEnabled && season.id}
      <CommentsPanel
        targetType="SEASON"
        targetId={season.id}
        {title}
        canParticipate={tracked}
        revealSpoilersByDefault={allWatched}
        stage />
    {/if}
    {#if tracked && season.id}
      {#if hasPending}
        <button
          type="button"
          class="bg-surface-2 hover:bg-border ml-1 inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold transition-[background-color,transform] duration-150 active:scale-[0.96] disabled:opacity-50 md:px-3.5"
          disabled={marking}
          aria-label={m.media_mark_aired_watched()}
          title={m.media_mark_aired_watched()}
          onclick={onMark}>
          <Icon name="check-check" class="h-5 w-5" />
          <span class="max-md:hidden">{m.media_season_all_seen()}</span>
        </button>
      {:else if watched > 0}
        <button
          type="button"
          class="text-success hover:bg-surface-2 ml-1 inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold transition-colors duration-150 md:px-3.5"
          aria-label={`${m.media_season_seen()}, ${m.media_undo_season()}`}
          title={m.media_undo_season()}
          onclick={onUndo}>
          <Icon name="check-check" class="h-5 w-5" />
          <span class="max-md:hidden">{m.media_season_seen()}</span>
        </button>
      {/if}
    {/if}
  </div>

  {#if open}
    <div
      id="{uid}-about"
      class="flex gap-5 pt-4"
      transition:slide={{ duration: reduced ? 0 : 220 }}>
      {#if season.coverUrl}
        <svelte:element
          this={canOpenPosters ? "button" : "span"}
          type={canOpenPosters ? "button" : undefined}
          role={canOpenPosters ? "button" : undefined}
          class="w-23 shrink-0 self-start overflow-hidden rounded-lg {canOpenPosters
            ? 'cursor-zoom-in'
            : ''}"
          aria-label={canOpenPosters ? m.media_season_images() : undefined}
          onclick={canOpenPosters ? onPosters : undefined}>
          <img
            src={season.coverUrl}
            alt=""
            class="w-full object-cover"
            decoding="async" />
        </svelte:element>
      {/if}
      <div class="flex min-w-0 flex-col gap-2">
        {#if season.overview}<p class="text-soft">{season.overview}</p>{/if}
        {#if season.airDate}
          <p class="text-dim text-sm">
            {m.media_season_premiere({ date: airDateLabel(season.airDate) })}
          </p>
        {/if}
        {#if season.reviewAverage !== null}
          <p class="text-dim text-sm">
            {m.media_score_loomkeep({
              score: scoreLabel(season.reviewAverage),
            })}{season.reviewCount
              ? `, ${
                  season.reviewCount === 1
                    ? m.media_review_count_one()
                    : m.media_episode_review_count({
                        count: season.reviewCount,
                      })
                }`
              : ""}
          </p>
        {/if}
      </div>
    </div>
  {/if}

  {#if tracked && count > 0}
    <div
      class="mt-4 flex h-1.5 {count > 30 ? 'gap-px' : 'gap-1'}"
      class:finished
      role="img"
      aria-label={m.work_count_of({ count: watched, total: count })}
      title={formatPercent((watched / count) * 100)}>
      {#if count > MAX_LIGHTS}
        <span class="h-full flex-1 overflow-hidden rounded-full bg-(--rail)">
          <span
            class="block h-full rounded-full transition-[width] duration-500 {allWatched
              ? 'bg-success'
              : 'bg-btn'}"
            style:width="{(watched / count) * 100}%"></span>
        </span>
      {:else}
        {#each season.episodes as episode, i (episode.number)}
          <span
            class="light h-full min-w-0 flex-1 rounded-full {allWatched
              ? 'bg-success'
              : episode.seen
                ? 'bg-btn'
                : 'bg-(--rail)'}"
            style:--i={i / count}></span>
        {/each}
      {/if}
    </div>
    <p class="sr-only" aria-live="polite">
      {finished ? m.media_season_finished() : ""}
    </p>
  {/if}
</section>

<style>
  .light {
    transition: background-color 250ms ease-out;
  }

  .finished .light {
    transition-delay: calc(var(--i) * 700ms);
    animation: light-up 500ms ease-out calc(var(--i) * 700ms);
  }

  @keyframes light-up {
    40% {
      box-shadow: 0 0 12px 2px var(--success);
    }
  }
</style>

<script lang="ts">
  import type { MediaDetailEpisodeDto } from "#lib/api/generated/contracts.js";
  import { getEpisodeMedia } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import SidePanel from "#lib/ui/SidePanel.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import {
    formatDateTime,
    formatRuntime,
    formatRuntimeTimecode,
  } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fade } from "svelte/transition";
  import { airDateLabel, scoreLabel, upcomingLabel } from "./episode-format";
  import EpisodeMediaSlider from "./EpisodeMediaSlider.svelte";
  import { isAired, largeTmdbImage } from "./episodes";
  import EpisodeGallery from "./EpisodeGallery.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import WatchTimeline from "./WatchTimeline.svelte";

  type Neighbour = {
    season: number;
    number: number;
    code: string;
    title: string;
    go: () => void;
  } | null;

  let {
    episode,
    seasonNumber,
    code,
    tracked,
    now,
    tmdbSourceId,
    busy = false,
    previous,
    next,
    onClose,
    onMark,
    onRewatch,
    onUndo,
    onReview,
    onRated,
  }: {
    episode: MediaDetailEpisodeDto;
    seasonNumber: number;
    code: string;
    tracked: boolean;
    now: Date;
    /** A TMDB series' id: its episodes have a live gallery. */
    tmdbSourceId: string | null;
    busy?: boolean;
    previous: Neighbour;
    next: Neighbour;
    onClose: () => void;
    onMark: () => void;
    onRewatch: () => void;
    onUndo: () => void;
    onReview: () => void;
    /** Rated from the panel itself (V2). */
    onRated: () => void;
  } = $props();

  const v2 = isUiV2();

  const reduced = prefersReducedMotion();

  let sheet = $state<{ close: () => void }>();
  const closeSheet = () => sheet?.close();

  // Desktop: ← and → step through the episodes, unless the keys belong to
  // something else — a field being typed in, or a dialog opened on top
  // (the lightbox, a review) that has its own use for them.
  function onKeydown(event: KeyboardEvent) {
    if (layout.compact || event.defaultPrevented) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (
      target?.isContentEditable ||
      target?.closest("input, textarea, select")
    ) {
      return;
    }
    if (document.querySelectorAll('[role="dialog"]').length > 1) return;

    const step = event.key === "ArrowLeft" ? previous : next;
    if (!step) return;
    event.preventDefault();
    step.go();
  }

  const title = $derived(
    episode.title ?? `${m.common_episode()} ${episode.number}`,
  );
  const watched = $derived(episode.seen);
  const upcoming = $derived(
    watched ? null : upcomingLabel(episode.airDate, now),
  );

  // One TMDB call per episode, so only once its panel is open.
  const mediaQuery = createApiQuery(() => ({
    key: keys.media.episodeMedia(
      tmdbSourceId ?? "",
      seasonNumber,
      episode.number,
    ),
    fetch: () => getEpisodeMedia(tmdbSourceId!, seasonNumber, episode.number),
    enabled: !!tmdbSourceId,
    retry: 0,
  }));
  const images = $derived.by(() => {
    const main = episode.stillUrl ? [largeTmdbImage(episode.stillUrl)] : [];
    return [...new Set([...main, ...(mediaQuery.data?.images ?? [])])];
  });
  const imageSource = $derived(
    episode.stillUrl
      ? m.media_episode_image_source({
          source: "TMDB",
        })
      : null,
  );
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet header()}
  <header
    class="border-border flex shrink-0 items-center gap-1 border-b py-2 pr-2 pl-4">
    {#if layout.compact}
      {#if previous}
        <button
          type="button"
          class="btn-icon -ml-2"
          aria-label={m.media_episode_previous()}
          onclick={previous.go}>
          <Icon name="chevron-left" class="h-5 w-5" />
        </button>
      {:else}
        <span class="-ml-2 w-7 shrink-0" aria-hidden="true"></span>
      {/if}
    {/if}
    <h2
      id="episode-panel-title"
      class="min-w-0 flex-1 truncate text-sm font-semibold">
      <span class="timecode text-dim mr-1.5 text-xs">{code}</span>{title}
    </h2>
    {#if layout.compact && next}
      <button
        type="button"
        class="btn-icon"
        aria-label={m.media_episode_next()}
        onclick={next.go}>
        <Icon name="chevron-right" class="h-5 w-5" />
      </button>
    {/if}
    {#if tracked && episode.id}
      <button
        type="button"
        class="btn-icon {episode.myRating !== null ? 'text-accent' : ''}"
        aria-label={m.media_episode_review()}
        title={m.media_episode_review()}
        onclick={onReview}>
        <Icon name="star" class="h-4.5 w-4.5" />
      </button>
    {/if}
    {#if appConfig.socialEnabled && episode.id}
      <CommentsPanel
        targetType="EPISODE"
        targetId={episode.id}
        title={`${code} · ${title}`}
        canParticipate={tracked}
        revealSpoilersByDefault={watched}
        onMovedToMessages={layout.compact ? closeSheet : onClose}
        compact />
    {/if}
    {#if !layout.compact}
      <button
        type="button"
        class="btn-icon"
        aria-label={m.common_close()}
        onclick={onClose}>
        <Icon name="x" class="h-5 w-5" />
      </button>
    {/if}
  </header>
{/snippet}

{#snippet actions()}
  {#if tracked && episode.id && !watched && isAired(episode, now)}
    <!-- The panel's main action: as wide as the panel, easy to hit. -->
    <button
      type="button"
      class="btn btn-primary mt-5 w-full py-3 text-base"
      disabled={busy}
      onclick={onMark}>
      <Icon name="check" class="h-5 w-5" />
      {m.media_mark_watched_short()}
    </button>
  {/if}

  {#if tracked && episode.id && watched}
    <div class="mt-5 flex flex-wrap gap-2">
      <!-- Same reading order as the timeline below: taking one away
                   on the left, adding one on the right. -->
      <button
        type="button"
        class="btn btn-ghost"
        disabled={busy}
        onclick={onUndo}>
        {m.media_undo_watch()}
      </button>
      <button
        type="button"
        class="btn btn-ghost"
        disabled={busy}
        onclick={onRewatch}>
        <Icon name="refresh" class="h-4 w-4" />
        {m.media_rewatch()}
      </button>
    </div>
  {/if}
{/snippet}

{#snippet content()}
  {#key episode.id ?? episode.number}
    <div in:fade={{ duration: reduced ? 0 : 160 }}>
      <EpisodeMediaSlider
        {images}
        videos={mediaQuery.data?.videos ?? []}
        alt={title}
        caption={imageSource}
        overlay={upcoming} />

      <p class="font-display mt-4 text-2xl leading-tight font-bold">
        {title}
      </p>

      {#if layout.compact}{@render actions()}{/if}

      <dl
        class="border-border bg-border mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border">
        <div class="bg-surface px-3 py-2">
          <dt class="timecode text-dim text-micro uppercase">
            {m.media_episode_air_date()}
          </dt>
          <dd class="mt-0.5 text-sm">
            {episode.airDate ? airDateLabel(episode.airDate) : "—"}
          </dd>
        </div>
        <div class="bg-surface px-3 py-2">
          <dt class="timecode text-dim text-micro uppercase">
            {m.media_episode_runtime()}
          </dt>
          <dd class="timecode mt-0.5 text-sm">
            {episode.runtimeMin
              ? formatRuntimeTimecode(episode.runtimeMin)
              : "—"}
          </dd>
        </div>
        <div class="bg-surface px-3 py-2">
          <dt class="timecode text-dim text-micro uppercase">TMDB</dt>
          <dd class="mt-0.5 text-sm">
            {#if episode.voteAverage !== null}
              <span class="timecode text-accent">
                {scoreLabel(episode.voteAverage)}
              </span>
              <span class="text-dim ml-1.5 text-xs">
                {m.media_episode_votes({ count: episode.voteCount ?? 0 })}
              </span>
            {:else}—{/if}
          </dd>
        </div>
        <div class="bg-surface px-3 py-2">
          <dt class="timecode text-dim text-micro uppercase">Loomkeep</dt>
          <dd class="mt-0.5 text-sm">
            {#if episode.reviewAverage !== null}
              <span class="timecode">{scoreLabel(episode.reviewAverage)}</span>
              <span class="text-dim ml-1.5 text-xs">
                {m.media_episode_review_count({
                  count: episode.reviewCount ?? 0,
                })}
              </span>
            {:else}—{/if}
          </dd>
        </div>
      </dl>

      {#if episode.overview}
        <p class="mt-4 leading-relaxed">{episode.overview}</p>
      {:else}
        <p class="text-dim mt-4 text-sm">
          {m.media_episode_no_synopsis()}
        </p>
      {/if}

      {#if !layout.compact}{@render actions()}{/if}

      {#if tracked && episode.id}
        <section class="border-border mt-6 border-t pt-4">
          <h3
            class="timecode text-dim flex items-center justify-between text-[0.7rem] uppercase">
            {m.media_episode_history()}
            {#if episode.watches.length > 1}
              <span>
                {m.media_episode_times({
                  count: episode.watches.length,
                })}
              </span>
            {/if}
          </h3>
          {#if episode.watches.length > 0}
            <div class="mt-3">
              <WatchTimeline watches={episode.watches} />
            </div>
          {:else}
            <p class="text-dim mt-2 text-sm">
              {m.media_episode_not_watched()}
            </p>
          {/if}
        </section>
      {/if}
    </div>
  {/key}
{/snippet}

{#snippet neighbours()}
  <!-- Nothing before the first episode or after the last: the side stays
         empty rather than offering a dead button. -->
  {#each [{ n: previous, prev: true }, { n: next, prev: false }] as nav (nav.prev)}
    {#if nav.n}
      {@const target = nav.n}
      <button
        type="button"
        class="border-border bg-surface hover:bg-surface-2 hover:border-dim/40 min-w-0 flex-1 rounded-xl border px-3 py-2 transition-colors
            {nav.prev ? 'text-left' : 'text-right'}"
        aria-label={layout.compact
          ? undefined
          : nav.prev
            ? m.media_episode_previous()
            : m.media_episode_next()}
        onclick={target.go}>
        <span class="timecode text-dim text-micro block">
          {nav.prev ? `‹ ${target.code}` : `${target.code} ›`}
        </span>
        <span class="block truncate text-sm">{target.title}</span>
      </button>
    {:else}
      <span class="flex-1" aria-hidden="true"></span>
    {/if}
  {/each}
{/snippet}

{#snippet fact(label: string, value: string, more?: string | null)}
  <div>
    <dt class="text-dim text-sm">{label}</dt>
    <dd class="font-bold whitespace-nowrap">
      {value}
      {#if more}<span class="text-dim text-sm font-normal">{more}</span>{/if}
    </dd>
  </div>
{/snippet}

{#snippet stageContent()}
  {#key episode.id ?? episode.number}
    <div in:fade={{ duration: reduced ? 0 : 160 }}>
      <EpisodeGallery
        {images}
        videos={mediaQuery.data?.videos ?? []}
        alt={title}
        credit={episode.stillUrl
          ? m.media_image_credit({ source: "TMDB" })
          : null}
        overlay={upcoming} />

      <div class="px-5 pt-1 pb-6 md:px-6">
        <p class="text-dim text-sm">
          {m.media_episode_place({
            season: seasonNumber,
            episode: episode.number,
          })}
        </p>
        <h2
          id="episode-panel-title"
          class="font-display text-3xl leading-tight font-extrabold tracking-tight">
          {title}
        </h2>

        <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-2.5">
          {#if episode.airDate}
            {@render fact(
              isAired(episode, now)
                ? m.media_episode_aired_on()
                : m.media_episode_airs_on(),
              airDateLabel(episode.airDate),
            )}
          {/if}
          {#if episode.runtimeMin}
            {@render fact(
              m.media_episode_runtime(),
              formatRuntime(episode.runtimeMin),
            )}
          {/if}
          {#if episode.voteAverage !== null}
            {@render fact(
              "TMDB",
              scoreLabel(episode.voteAverage),
              m.media_episode_votes({ count: episode.voteCount ?? 0 }),
            )}
          {/if}
          {#if episode.reviewAverage !== null && episode.reviewCount}
            {@render fact("Loomkeep", scoreLabel(episode.reviewAverage))}
            <div class="self-end">
              <button
                type="button"
                class="link-accent text-sm"
                onclick={onReview}>
                {episode.reviewCount === 1
                  ? m.media_review_count_one()
                  : m.media_episode_review_count({
                      count: episode.reviewCount,
                    })}
              </button>
            </div>
          {/if}
        </dl>

        <p class="mt-4 {episode.overview ? 'text-soft' : 'text-dim'}">
          {episode.overview ?? m.media_episode_no_synopsis()}
        </p>

        <div class="mt-5 flex flex-wrap items-center gap-2">
          {#if tracked && episode.id && watched}
            <span
              class="text-success inline-flex items-center gap-1.5 font-semibold md:mr-2">
              <Icon name="check" class="h-5 w-5" />
              {episode.watches.length > 1
                ? m.work_seen_times({ count: episode.watches.length })
                : m.work_seen_once()}
            </span>
            <button
              type="button"
              class="btn btn-ghost h-11 gap-2 max-md:px-3"
              disabled={busy}
              onclick={onRewatch}>
              <Icon name="refresh" class="h-4.5 w-4.5" />
              {m.media_rewatch()}
            </button>
            <button
              type="button"
              class="stage-icon text-sm font-semibold md:px-3"
              title={m.media_undo_watch()}
              aria-label={m.media_undo_watch()}
              disabled={busy}
              onclick={onUndo}>
              {m.common_undo()}
            </button>
          {:else if tracked && episode.id && isAired(episode, now)}
            <button
              type="button"
              class="btn btn-primary h-11 gap-2 px-5"
              disabled={busy}
              onclick={onMark}>
              <Icon name="check" class="h-5 w-5" />
              {m.media_mark_watched_short()}
            </button>
          {/if}
          {#if appConfig.socialEnabled && episode.id}
            <span class="ml-auto">
              <CommentsPanel
                targetType="EPISODE"
                targetId={episode.id}
                title={`${code} · ${title}`}
                canParticipate={tracked}
                revealSpoilersByDefault={watched}
                onMovedToMessages={layout.compact ? closeSheet : onClose}
                stage />
            </span>
          {/if}
        </div>

        {#if tracked && episode.id && isAired(episode, now)}
          <div class="mt-7">
            <MyRatingBlock
              targetType="EPISODE"
              targetId={episode.id}
              workTitle={title}
              workMeta={m.media_episode_place({
                season: seasonNumber,
                episode: episode.number,
              })}
              workImageUrl={episode.stillUrl}
              showText
              onSaved={onRated} />
          </div>
        {/if}

        {#if episode.watches.length > 0}
          <section class="mt-7">
            <h3 class="font-semibold">{m.media_episode_viewings()}</h3>
            <ol class="mt-1">
              {#each episode.watches as watch, i (watch.id)}
                {@const first = i === episode.watches.length - 1}
                <li
                  class="flex min-h-10 items-center gap-3"
                  transition:fade={{ duration: reduced ? 0 : 180 }}>
                  <span
                    class="h-2 w-2 rounded-full {i === 0 ? 'bg-btn' : 'bg-dim'}"
                    aria-hidden="true"></span>
                  <span class="flex-1">
                    {first
                      ? m.media_episode_watched()
                      : m.media_episode_rewatched()}
                  </span>
                  <span class="text-dim text-sm">
                    {watch.watchedAt
                      ? formatDateTime(watch.watchedAt, {
                          dateStyle: "long",
                          timeStyle: "short",
                        })
                      : m.media_watched_no_date()}
                  </span>
                </li>
              {/each}
            </ol>
          </section>
        {/if}
      </div>
    </div>
  {/key}
{/snippet}

{#snippet stageNeighbours()}
  {#each [{ n: previous, prev: true }, { n: next, prev: false }] as nav (nav.prev)}
    {#if nav.n}
      {@const target = nav.n}
      <button
        type="button"
        class="text-soft hover:text-fg hover:bg-surface-2 flex min-h-11 min-w-0 items-center gap-2 rounded-[10px] px-2 text-sm font-semibold transition-colors {nav.prev
          ? ''
          : 'ml-auto flex-row-reverse text-right'}"
        aria-label={`${
          nav.prev ? m.media_episode_previous() : m.media_episode_next()
        }, ${target.title}`}
        onclick={target.go}>
        <Icon
          name={nav.prev ? "chevron-left" : "chevron-right"}
          class="h-5 w-5 shrink-0" />
        <span class="truncate">
          {target.season === seasonNumber
            ? `${target.number}. ${target.title}`
            : `${m.work_episode_short({
                season: target.season,
                episode: target.number,
              })}, ${target.title}`}
        </span>
      </button>
    {/if}
  {/each}
{/snippet}

{#snippet closeButton(onclick: () => void)}
  <button
    type="button"
    class="stage-button absolute top-4 right-4 z-10 h-10 w-10 justify-center"
    aria-label={m.common_close()}
    {onclick}>
    <Icon name="x" class="h-5 w-5" />
  </button>
{/snippet}

{#if v2 && layout.compact}
  <Drawer bind:this={sheet} onclose={onClose} labelledby="episode-panel-title">
    <!-- The photo runs up under the sheet's handle, redrawn over it. A fixed
         height: moving to another episode must not resize the sheet. -->
    <div
      class="relative -mt-5 flex h-[86dvh] min-h-0 flex-col overflow-hidden rounded-t-3xl">
      <span
        class="absolute top-2.5 left-1/2 z-10 h-1 w-9 -translate-x-1/2 rounded-full bg-white/70 shadow"
        aria-hidden="true"></span>
      {@render closeButton(closeSheet)}
      <div
        data-drawer-scroll
        class="min-h-0 flex-1 touch-pan-y overflow-y-auto">
        {@render stageContent()}
      </div>
      <footer
        class="flex shrink-0 gap-2 px-3 pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        {@render stageNeighbours()}
      </footer>
    </div>
  </Drawer>
{:else if v2}
  <SidePanel
    onclose={onClose}
    labelledby="episode-panel-title"
    panelClass="bg-surface border-l-0 rounded-l-2xl"
    desktopClass="max-w-lg">
    {@render closeButton(onClose)}
    <!-- Only this part scrolls: previous/next stay put below it. -->
    <div class="min-h-0 flex-1 overflow-y-auto">{@render stageContent()}</div>
    <footer class="flex shrink-0 gap-2 px-4 py-3">
      {@render stageNeighbours()}
    </footer>
  </SidePanel>
{:else if layout.compact}
  <Drawer bind:this={sheet} onclose={onClose} labelledby="episode-panel-title">
    <!-- A fixed height: moving to another episode must not resize the sheet. -->
    <div class="flex h-[85dvh] min-h-0 flex-col">
      {@render header()}
      <div
        data-drawer-scroll
        class="min-h-0 flex-1 touch-pan-y overflow-y-auto px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {@render content()}
        <div class="mt-6 flex gap-2">{@render neighbours()}</div>
      </div>
    </div>
  </Drawer>
{:else}
  <SidePanel
    onclose={onClose}
    labelledby="episode-panel-title"
    desktopClass="max-w-lg">
    {@render header()}
    <!-- Only this part scrolls: previous/next stay put below it, whatever
         the synopsis length. -->
    <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5">
      {@render content()}
    </div>
    <footer class="border-border bg-bg flex shrink-0 gap-2 border-t px-4 py-3">
      {@render neighbours()}
    </footer>
  </SidePanel>
{/if}

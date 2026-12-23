<script lang="ts">
  import type { MediaDetailEpisodeDto } from "#lib/api/generated/contracts.js";
  import type { XpGained } from "#lib/gamification/xp-gain.svelte.js";
  import XpGain from "#lib/gamification/XpGain.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRuntime,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { airDateLabel, scoreLabel, upcomingLabel } from "./episode-format";
  import { isAired } from "./episodes";

  // An episode in the V2's list: its picture, what it is, and one big tick.
  let {
    episode,
    seasonNumber,
    code,
    tracked,
    now,
    selected = false,
    highlighted = false,
    justWatched = false,
    gain = null,
    busy = false,
    isNext = false,
    selecting = false,
    checked = false,
    rewatching = false,
    onOpen,
    onMark,
    onRewatch,
    onUndo,
    onUndoAll,
    onToggle,
  }: {
    episode: MediaDetailEpisodeDto;
    seasonNumber: number;
    /** "S02E05". */
    code: string;
    /** In the viewer's library: tracking actions show. */
    tracked: boolean;
    now: Date;
    /** Its details are open. */
    selected?: boolean;
    /** Reached through a link or a jump, lit for a moment. */
    highlighted?: boolean;
    /** Just marked: the tick pops. */
    justWatched?: boolean;
    /** The XP it just earned, floating off the tick. */
    gain?: XpGained | null;
    busy?: boolean;
    /** The next episode to watch: its circle stands out. */
    isNext?: boolean;
    selecting?: boolean;
    checked?: boolean;
    /** The show is being rewatched: earlier viewings are kept out of reach. */
    rewatching?: boolean;
    onOpen: () => void;
    onMark: () => void;
    onRewatch: () => void;
    onUndo: () => void;
    onUndoAll: () => void;
    onToggle: (shiftKey: boolean) => void;
  } = $props();

  const title = $derived(
    episode.title ?? `${m.common_episode()} ${episode.number}`,
  );
  const upcoming = $derived(
    episode.seen ? null : upcomingLabel(episode.airDate, now),
  );
  const selectable = $derived(tracked && !!episode.id && isAired(episode, now));
  const lastWatchedAt = $derived(
    episode.watches[0]?.watchedAt
      ? formatDate(episode.watches[0].watchedAt, DATE_MEDIUM_OPTIONS)
      : null,
  );
  const watchedLabel = $derived(
    !lastWatchedAt
      ? null
      : episode.watchCount > 1
        ? m.media_watched_on_count({
            date: lastWatchedAt,
            count: episode.watchCount,
          })
        : m.media_watched_on({ date: lastWatchedAt }),
  );
  const facts = $derived(
    [
      episode.airDate && airDateLabel(episode.airDate),
      episode.runtimeMin && formatRuntime(episode.runtimeMin),
      episode.voteAverage === null
        ? null
        : m.media_score_tmdb({ score: scoreLabel(episode.voteAverage) }),
      episode.reviewAverage === null || !episode.reviewCount
        ? null
        : m.media_score_loomkeep({ score: scoreLabel(episode.reviewAverage) }),
    ]
      .filter(Boolean)
      .join(", "),
  );
  const hasMine = $derived(
    episode.myRating !== null ||
      (appConfig.socialEnabled && episode.commentCount > 0) ||
      (episode.seen && !!watchedLabel),
  );
</script>

{#snippet checkbox(onImage: boolean)}
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={m.media_select_episode({ code })}
    disabled={!selectable}
    class="relative z-10 grid shrink-0 place-items-center rounded-full border-2 transition-[background-color,border-color,opacity] duration-150 after:absolute after:-inset-2.5 disabled:border-dashed disabled:opacity-40
      {onImage ? 'h-6.5 w-6.5' : 'h-10 w-10'}
      {checked
      ? 'border-btn bg-btn text-btn-fg'
      : onImage
        ? 'border-white/80 bg-black/45'
        : 'border-dim'}"
    onclick={(e) => onToggle(e.shiftKey)}>
    {#if checked}
      <Icon name="check" class={onImage ? "h-3.5 w-3.5" : "h-5 w-5"} />
    {/if}
  </button>
{/snippet}

<li
  id="episode-s{seasonNumber}e{episode.number}"
  data-episode-row={selectable ? episode.id : undefined}
  class="group/row relative -mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-300 md:-mx-3 md:gap-4 md:px-3 {checked
    ? 'bg-accent/10'
    : highlighted
      ? 'bg-accent/15'
      : selected
        ? 'bg-surface-2'
        : 'hover:bg-surface'}">
  <div
    class="bg-surface-2 relative aspect-video w-24 shrink-0 self-start overflow-hidden rounded-lg md:w-31">
    {#if episode.stillUrl}
      <img
        src={episode.stillUrl}
        alt=""
        loading="lazy"
        class="h-full w-full object-cover"
        decoding="async" />
    {:else}
      <span class="text-dim/60 absolute inset-0 grid place-items-center">
        <Icon name="tv" class="h-6 w-6" />
      </span>
    {/if}
    {#if !layout.compact && selectable}
      <span
        class="absolute top-1.5 left-1.5 z-10 transition-opacity duration-150 focus-within:opacity-100 {selecting
          ? ''
          : 'opacity-0 group-hover/row:opacity-100'}">
        {@render checkbox(true)}
      </span>
    {/if}
  </div>

  <div class="min-w-0 flex-1">
    <!-- Stretched over the row: touching anywhere but its actions opens it,
         or ticks it while selecting. -->
    <button
      type="button"
      class="hover:text-accent focus-visible:text-accent line-clamp-2 text-left leading-snug font-semibold transition-colors after:absolute after:inset-0"
      aria-label={selecting ? undefined : m.media_episode_open({ code })}
      aria-hidden={selecting ? "true" : undefined}
      tabindex={selecting ? -1 : undefined}
      disabled={selecting && !selectable}
      onclick={(e) => (selecting ? onToggle(e.shiftKey) : onOpen())}>
      {episode.title ? `${episode.number}. ${title}` : title}
    </button>
    {#if facts}<p class="text-dim text-sm max-md:text-[0.8125rem]">
        {facts}
      </p>{/if}
    {#if episode.overview}
      <p class="text-soft line-clamp-1 text-sm">{episode.overview}</p>
    {/if}
    {#if hasMine}
      <p class="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm">
        {#if episode.myRating !== null}
          <span
            class="text-accent inline-flex items-center gap-1 font-semibold">
            <Icon name="star" class="h-3.5 w-3.5 fill-current" />
            <span class="sr-only">{m.reviews_my_rating()}</span>
            {scoreLabel(episode.myRating)}
          </span>
        {/if}
        {#if appConfig.socialEnabled && episode.commentCount > 0}
          <span class="text-dim inline-flex items-center gap-1">
            <Icon name="message" class="h-3.5 w-3.5" />{episode.commentCount}
          </span>
        {/if}
        {#if episode.seen && watchedLabel}
          <span class="text-dim">{watchedLabel}</span>
        {/if}
      </p>
    {/if}
  </div>

  <!-- Above the row's stretched button; above the next rows too with its menu
       open, each column being a stacking context. -->
  <div
    data-row-actions
    class="relative z-10 grid shrink-0 place-items-center has-[[role=menu]]:z-30">
    {#if selecting && layout.compact}
      {@render checkbox(false)}
    {:else if selecting}
      <!-- On desktop the box sits on the image; nothing else competes. -->
    {:else if tracked && episode.id}
      {#if episode.seen}
        <Dropdown placement="bottom-end">
          {#snippet trigger({ toggle, onkeydown, open })}
            <button
              type="button"
              class="tick bg-btn text-btn-fg relative grid h-10 w-10 place-items-center rounded-full transition-transform duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none"
              class:just={justWatched}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-label={`${m.media_episode_watched()} ${code}`}
              title={watchedLabel ?? m.media_episode_watched()}
              onclick={toggle}
              {onkeydown}>
              <Icon name="check" class="h-5 w-5" />
              <XpGain {gain} />
            </button>
          {/snippet}
          {#snippet children({ close })}
            {#if layout.compact}
              <div
                class="border-border max-w-72 border-b px-3 py-2 [[data-menu-sheet]_&]:max-w-none [[data-menu-sheet]_&]:px-5">
                <p class="truncate text-sm font-semibold">
                  {episode.number}. {title}
                </p>
                {#if watchedLabel}
                  <p class="text-dim mt-0.5 text-xs">{watchedLabel}</p>
                {/if}
              </div>
            {/if}
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              onclick={() => {
                close();
                onRewatch();
              }}>
              <Icon name="refresh" class="h-4 w-4" />
              {m.media_rewatch()}
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              onclick={() => {
                close();
                onUndo();
              }}>
              <Icon name="x" class="h-4 w-4" />
              {m.media_undo_watch()}
            </button>
            {#if episode.watchCount > 1 && !rewatching}
              <button
                type="button"
                role="menuitem"
                class="menu-item menu-item-danger"
                onclick={() => {
                  close();
                  onUndoAll();
                }}>
                <Icon name="trash" class="h-4 w-4" />
                {m.media_undo_all_watches({ count: episode.watchCount })}
              </button>
            {/if}
          {/snippet}
        </Dropdown>
      {:else if upcoming}
        <span
          class="text-dim max-w-18 text-right text-sm leading-tight"
          title={m.media_not_aired()}>
          {upcoming}
        </span>
      {:else if isAired(episode, now)}
        <button
          type="button"
          class="hover:border-btn relative h-10 w-10 rounded-full border-2 transition-[background-color,border-color,transform] duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none {isNext
            ? 'border-btn'
            : 'border-(--field)'}"
          disabled={busy}
          aria-label={m.media_mark_watched_code({ code })}
          title={m.media_mark_watched_short()}
          onclick={onMark}></button>
      {/if}
    {/if}
  </div>
</li>

<style>
  /* Marking an episode is the most repeated action in the app: a small, quick
     reward, never a celebration that would get tiresome. */
  .just {
    animation: tick-pop 420ms cubic-bezier(0.2, 0.9, 0.3, 1);
  }

  .just::before {
    content: "";
    position: absolute;
    inset: 0;
    border: 2px solid var(--btn);
    border-radius: 999px;
    opacity: 0;
    animation: tick-ring 480ms ease-out;
  }

  @keyframes tick-pop {
    0% {
      transform: scale(0.6);
    }
    55% {
      transform: scale(1.14);
    }
  }

  @keyframes tick-ring {
    0% {
      transform: scale(0.8);
      opacity: 0.9;
    }
    100% {
      transform: scale(1.8);
      opacity: 0;
    }
  }
</style>

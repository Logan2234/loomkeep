<script lang="ts">
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { formatRuntime } from "#lib/ui/format.js";
  import { homeGlow } from "#lib/home/glow.svelte.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { posterTint } from "#lib/starter/poster-tint.js";
  import Carousel from "#lib/ui/Carousel.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { popWhen } from "#lib/ui/pop.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { fade } from "svelte/transition";
  import {
    entryPct,
    episodesLeft,
    leftLabel,
    mediaHref,
    typeAndLength,
  } from "./widgets/media";

  // One work in large with its next step, the others as thumbnails that take
  // its place. The display of "À voir" for a home never customised.
  let {
    items,
    size,
    loading,
    busyId,
    label,
    onseen,
    carousel = $bindable(),
  }: {
    items: LibraryEntryDto[];
    size: BoxSize;
    loading: boolean;
    /** The entry whose step is being saved. */
    busyId: string | undefined;
    label: string;
    /** Marks the entry's next episode, or the movie, as watched. */
    onseen: (entry: LibraryEntryDto) => void;
    carousel?: { scrollToStart: () => void };
  } = $props();

  const reduced = prefersReducedMotion();
  let pickedId = $state<string | null>(null);
  // Back to the first one when the picked work leaves the list (a movie seen).
  const work = $derived(items.find((e) => e.id === pickedId) ?? items[0]);
  const next = $derived(work?.progress?.nextEpisode);
  const seenLabel = $derived(
    next
      ? m.work_episode_seen({
          season: next.seasonNumber,
          episode: next.episodeNumber,
        })
      : work?.mediaItem.type === "MOVIE"
        ? m.media_mark_watched_short()
        : null,
  );

  // Everything keeps a fixed height but the large poster, which takes what is
  // left; the thumbnails leave before it gets too small to be the large one.
  const THUMB = { width: 60, height: 90 };
  const THUMBS_HEIGHT = THUMB.height + 28;
  const TOUCH_DOTS = 36;
  const STACKED_BUTTON = 64;
  const MIN_POSTER = 130;
  const touch =
    typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

  const body = $derived(bodyOf(size));
  const stacked = $derived(body.width < 480);
  const room = $derived(body.height - (stacked ? STACKED_BUTTON : 0));
  const thumbs = $derived(THUMBS_HEIGHT + (touch ? TOUCH_DOTS : 0));
  const showThumbs = $derived(items.length > 1 && room - thumbs >= MIN_POSTER);
  const posterHeight = $derived(
    Math.min(
      Math.max(room - (showThumbs ? thumbs : 0), 96),
      (Math.min(body.width * 0.4, 220) * 3) / 2,
    ),
  );

  const cover = $derived(work?.mediaItem.coverUrl);
  $effect(() => {
    const url = cover;
    let stale = false;
    if (url)
      void posterTint(url).then((tint) => {
        if (!stale) homeGlow.tint = tint ?? "var(--accent)";
      });
    else homeGlow.tint = null;
    return () => (stale = true);
  });
  $effect(() => () => (homeGlow.tint = null));
</script>

{#snippet seenButton(entry: LibraryEntryDto, cls: string)}
  {#if seenLabel}
    {@const saving = busyId === entry.id}
    <button
      type="button"
      class="btn gap-2 disabled:opacity-100 {saving
        ? 'btn-ghost text-success'
        : 'btn-primary'} {cls}"
      disabled={saving}
      onclick={() => onseen(entry)}>
      <span use:popWhen={saving} class="shrink-0">
        <Icon name="check" class="h-5 w-5" />
      </span>
      <span class="truncate">{seenLabel}</span>
    </button>
  {/if}
{/snippet}

{#if loading}
  <div class="flex items-center gap-7">
    <div
      class="skeleton shrink-0 rounded-[10px]"
      style:height={`${posterHeight}px`}
      style:width={`${(posterHeight * 2) / 3}px`}>
    </div>
    <div class="min-w-0 flex-1">
      <div class="skeleton h-9 w-2/3 rounded"></div>
      <div class="skeleton mt-4 h-2 w-1/2 rounded"></div>
    </div>
  </div>
{:else if work}
  {@const { mediaItem, progress } = work}
  <div class="flex items-center {stacked ? 'gap-4.5' : 'gap-7'}">
    {#key work.id}
      <a
        href={mediaHref(mediaItem)}
        tabindex="-1"
        aria-hidden="true"
        class="shrink-0 overflow-hidden rounded-[10px]"
        style:height={`${posterHeight}px`}
        style:width={`${(posterHeight * 2) / 3}px`}
        in:fade={{ duration: reduced ? 0 : 250 }}>
        <Poster
          src={mediaItem.coverUrl}
          title={mediaItem.title}
          alt=""
          seasonal />
      </a>
    {/key}
    <div class="min-w-0 flex-1" aria-live="polite">
      <h3>
        <a
          href={mediaHref(mediaItem)}
          class="font-display hover:text-accent font-extrabold tracking-tight text-balance transition-colors {stacked
            ? 'line-clamp-3 text-3xl leading-8'
            : body.height < 250
              ? 'line-clamp-2 text-3xl leading-8'
              : 'line-clamp-2 text-5xl leading-12'}">
          {mediaItem.title}
        </a>
      </h3>
      <p class="text-soft mt-2 text-[1.0625rem] leading-snug">
        {#if next}
          {m.home_episode_long({
            season: next.seasonNumber,
            episode: next.episodeNumber,
          })}
          {#if next.title}
            <span class="line-clamp-1">
              {m.home_episode_named({
                title: next.title,
              })}{#if next.runtimeMin}, {formatRuntime(next.runtimeMin)}{/if}
            </span>
          {/if}
        {:else}
          {typeAndLength(work)}
        {/if}
      </p>
      {#if progress && progress.totalEpisodes > 0}
        <ProgressBar
          value={entryPct(work)}
          label={m.common_selection_summary({
            label: m.common_progress(),
            selection: mediaItem.title,
          })}
          height="h-2"
          class="mt-3 max-w-95" />
        <p class="text-soft mt-1.5 text-[0.90625rem]">
          {next?.runtimeMin
            ? m.home_left_time({
                left: leftLabel(work),
                time: formatRuntime(next.runtimeMin * episodesLeft(work)),
              })
            : leftLabel(work)}
        </p>
      {/if}
      {#if !stacked}
        <div class="mt-5 flex flex-wrap gap-2.5">
          {@render seenButton(work, "")}
          <a href={mediaHref(mediaItem)} class="btn btn-ghost">
            {m.search_link_open()}
          </a>
        </div>
      {/if}
    </div>
  </div>
  {#if stacked}{@render seenButton(work, "mt-4 h-12 w-full")}{/if}

  {#if showThumbs}
    <div class="mt-4">
      <Carousel
        bind:this={carousel}
        {items}
        keyOf={(e) => e.id}
        {label}
        gap="gap-3"
        wrapClass="-mx-1"
        innerClass="p-1"
        snapPad="scroll-pl-1">
        {#snippet card(e)}
          {@const on = e.id === work.id}
          <button
            type="button"
            class="block overflow-hidden rounded-md transition-[box-shadow,opacity] duration-150 {on
              ? 'ring-accent ring-offset-bg ring-2 ring-offset-2'
              : 'opacity-75 hover:opacity-100 focus-visible:opacity-100'}"
            style:width={`${THUMB.width}px`}
            style:height={`${THUMB.height}px`}
            aria-pressed={on}
            aria-label={e.mediaItem.title}
            title={e.mediaItem.title}
            onclick={() => (pickedId = e.id)}>
            <Poster
              src={e.mediaItem.coverUrl}
              title={e.mediaItem.title}
              alt="" />
          </button>
        {/snippet}
      </Carousel>
    </div>
  {/if}
{/if}

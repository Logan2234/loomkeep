<script lang="ts">
  import { episodeCode } from "@loomkeep/shared/rules";
  import type {
    LibraryEntryDto,
    MediaDetailEpisodeDto,
    MediaDetailSeasonDto,
  } from "#lib/api/generated/contracts.js";

  import { getSeasonImages } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { longpress } from "#lib/actions/longpress.js";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { useMyLevel } from "#lib/gamification/my-level.svelte.js";
  import { useXpGain } from "#lib/gamification/xp-gain.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import ReviewsSection from "#lib/reviews/ReviewsSection.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { tapFeedback } from "#lib/native/haptics.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { listenTabSwipe } from "#lib/ui/tab-swipe.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { MediaType, WorkTargetType } from "@loomkeep/shared/enums";
  import { tick, untrack } from "svelte";
  import { fly } from "svelte/transition";
  import { upcomingLabel } from "./episode-format";
  import { createEpisodeSelection } from "./episode-selection.svelte";
  import { createEpisodeWatch } from "./episode-watch.svelte";
  import EpisodeLine from "./EpisodeLine.svelte";
  import EpisodePanel from "./EpisodePanel.svelte";
  import EpisodeRatingsGrid from "./EpisodeRatingsGrid.svelte";
  import EpisodesPageNav from "./EpisodesPageNav.svelte";
  import EpisodeRow from "./EpisodeRow.svelte";
  import {
    announcedEpisode,
    arrivalTabKey,
    episodeTabs,
    isAired,
    largeTmdbImage,
    playlist,
    runProgress,
    tabKeyOf,
    upNextEpisode,
    type EpisodeTab,
  } from "./episodes";
  import GoToEpisode from "./GoToEpisode.svelte";
  import SeasonHeader from "./SeasonHeader.svelte";
  import SeasonTabs from "./SeasonTabs.svelte";
  import SeasonIntro from "./SeasonIntro.svelte";
  import SeasonPicker from "./SeasonPicker.svelte";
  import SelectionBar from "./SelectionBar.svelte";
  import UpNextBar from "./UpNextBar.svelte";

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  let {
    seasons,
    entry,
    mediaType,
    sourceId,
    reload,
    onError,
    upNextShown = true,
    onSeasonFinished,
  }: {
    seasons: MediaDetailSeasonDto[];
    entry: LibraryEntryDto | null;
    mediaType: MediaType;
    /** The route's TMDB id. */
    sourceId: string;
    reload: () => Promise<void>;
    onError: (message: string) => void;
    /** Off while the page's own button for the next episode is on screen. */
    upNextShown?: boolean;
    /** A season was just watched to its end, here. */
    onSeasonFinished?: () => void;
  } = $props();

  const tmdbSourceId = $derived(mediaType !== "MOVIE" ? sourceId : null);

  // "Now" for aired/upcoming checks, kept current while the page stays open.
  let now = $state(new Date());
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(timer);
  });

  const watch = createEpisodeWatch({
    seasons: () => seasons,
    entry: () => entry,
    reload: () => reload(),
    onError: (message) => onError(message),
    onMarked: (episodeId) => popCheck(episodeId),
    onBatch: () => selection.exit(),
  });

  const seasonLabel = (season: MediaDetailSeasonDto) =>
    season.title ?? `${m.common_season()} ${season.number}`;
  const episodeTitle = (episode: MediaDetailEpisodeDto) =>
    episode.title ?? `${m.common_episode()} ${episode.number}`;

  // Only the open tab's rows exist: at most 100 on a cut anime.
  const tabs = $derived(episodeTabs(seasons));
  const sliced = $derived(tabs.some((t) => t.range));
  let activeKey = $state<string | null>(
    untrack(() =>
      arrivalTabKey(episodeTabs(seasons), seasons, !!entry, new Date()),
    ),
  );
  const activeIndex = $derived(tabs.findIndex((t) => t.key === activeKey));
  const activeTab = $derived(tabs[activeIndex] ?? tabs[0] ?? null);
  const current = $derived(
    seasons.find((s) => s.number === activeTab?.seasonNumber) ?? null,
  );
  /** The season a cut show's single card speaks for, above its tabs. */
  const cutSeason = $derived(
    sliced
      ? (seasons.find(
          (s) => s.number === tabs.find((t) => t.range)?.seasonNumber,
        ) ?? null)
      : null,
  );
  // Which way the next page arrives from.
  let direction = $state(1);

  const tabPageLabel = (tab: EpisodeTab) => {
    const season = seasons.find((s) => s.number === tab.seasonNumber);
    return tab.range || !season ? tabTitle(tab) : seasonLabel(season);
  };
  const tabTitle = (tab: EpisodeTab) => {
    if (tab.range) {
      return `${tab.range.from}–${tab.range.to}`;
    }
    const season = seasons.find((s) => s.number === tab.seasonNumber);
    return tab.seasonNumber === 0 && season
      ? seasonLabel(season)
      : `S${tab.seasonNumber}`;
  };

  let tabsEl = $state<HTMLElement>();
  let pagesEl = $state<HTMLElement>();
  let listEl = $state<HTMLElement>();

  /** Changes page; if the list was scrolled under the tabs, they stay on top. */
  function showTab(key: string) {
    const to = tabs.findIndex((t) => t.key === key);
    if (to < 0 || key === activeKey) return;
    direction = to >= activeIndex ? 1 : -1;
    activeKey = key;
    void tick().then(() => {
      if (!tabsEl || !pagesEl) return;
      const overlap =
        tabsEl.getBoundingClientRect().bottom -
        pagesEl.getBoundingClientRect().top;
      if (overlap > 0) window.scrollBy?.(0, -overlap);
    });
  }

  function stepTab(step: -1 | 1) {
    const next = tabs[activeIndex + step];
    if (next) showTab(next.key);
  }

  // The sticky tabs sit under the page's own sticky action bar, whose height
  // changes as it wraps.
  let actionBarHeight = $state(0);
  $effect(() => {
    const bar = document.querySelector<HTMLElement>("[data-action-bar]");
    if (!bar) return;
    const observer = new ResizeObserver(() => {
      actionBarHeight = bar.offsetHeight;
    });
    observer.observe(bar);
    return () => observer.disconnect();
  });

  // Sliding sideways changes page, the page under the finger until released.
  let followingEl = $state<HTMLElement>();
  $effect(() => {
    const pages = pagesEl;
    if (!pages) return;
    return listenTabSwipe(
      pages,
      (step) => {
        if (!selection.dragging) stepTab(step);
      },
      {
        targets: () =>
          followingEl && !selection.dragging ? [followingEl] : [],
        canStep: (step) => !!tabs[activeIndex + step],
      },
    );
  });

  // A season's posters, in a lightbox from its own poster (TMDB only): the
  // one shown first, then the rest once fetched.
  let posterLightbox = $state<number | null>(null);
  const seasonImagesQuery = createApiQuery(() => ({
    key: keys.media.seasonImages(tmdbSourceId ?? "", posterLightbox ?? -1),
    fetch: () => getSeasonImages(tmdbSourceId!, posterLightbox!),
    enabled: !!tmdbSourceId && posterLightbox !== null,
    retry: 0,
  }));
  const posterImages = $derived.by(() => {
    const season = seasons.find((s) => s.number === posterLightbox);
    if (!season?.coverUrl) return [];
    const fileOf = (url: string) => url.slice(url.lastIndexOf("/"));
    const main = largeTmdbImage(season.coverUrl);
    const rest = (seasonImagesQuery.data?.images ?? []).filter(
      (url) => fileOf(url) !== fileOf(main),
    );
    return [main, ...rest].map((src) => ({ src, alt: seasonLabel(season) }));
  });

  let highlightedEpisode = $state<string | null>(null);

  /** Opens the episode's tab and brings its row into view, lit for a moment. */
  function goToEpisode(seasonNumber: number, episodeNumber: number) {
    const key = tabKeyOf(tabs, seasonNumber, episodeNumber);
    if (key) showTab(key);
    const row = `s${seasonNumber}e${episodeNumber}`;
    void tick().then(() => {
      document.getElementById(`episode-${row}`)?.scrollIntoView?.({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
      highlightedEpisode = row;
      setTimeout(() => (highlightedEpisode = null), 2000);
    });
  }

  // `#s2e5`: an episode code in a message links here.
  $effect(() => {
    const target = /^#s(\d+)e(\d+)$/i.exec(window.location.hash);
    if (!target) return;
    untrack(() => goToEpisode(Number(target[1]), Number(target[2])));
  });

  let goToOpen = $state(false);

  // The episode whose side panel is open.
  let openEpisode = $state<{ season: number; episode: number } | null>(null);
  // The ratings grid replaces the list while it's shown.
  let view = $state<"list" | "ratings">("list");
  const hasRatings = $derived(
    seasons.some((s) =>
      s.episodes.some((e) => e.voteAverage !== null || e.myRating !== null),
    ),
  );
  const panel = $derived.by(() => {
    if (!openEpisode) return null;
    const { season: sn, episode: en } = openEpisode;
    const season = seasons.find((s) => s.number === sn);
    const episode = season?.episodes.find((e) => e.number === en);
    if (!season || !episode) return null;
    // Previous/next walk the whole run: past a season's last episode comes
    // the next season's first.
    const run = playlist(seasons, sn);
    const at = run.findIndex((p) => p.season === sn && p.episode === en);
    return { season, episode, before: run[at - 1], after: run[at + 1] };
  });

  /** Opens an episode's panel, the list following it into its season. */
  function openPanel(target: { season: number; episode: number }) {
    openEpisode = target;
    const key = tabKeyOf(tabs, target.season, target.episode);
    if (key) showTab(key);
  }

  const queryClient = useQueryClient();

  /** A comment posted from its details has to reach the row's counter. */
  function closePanel() {
    const id = panel?.episode.id;
    const shown = panel?.episode.commentCount;
    openEpisode = null;
    if (!id) return;
    const count = queryClient.getQueryData<{ count: number }>(
      keys.comments.count("EPISODE", id),
    );
    if (count && count.count !== shown) void reload();
  }

  // A season's or episode's own review opens in a modal, never inline.
  let reviewTarget = $state<{
    type: WorkTargetType;
    id: string;
    label: string;
  } | null>(null);

  function closeReview() {
    reviewTarget = null;
    // Its rating feeds the counts and averages shown here.
    void reload();
  }

  const seasonWatchedCount = (season: MediaDetailSeasonDto) =>
    season.episodes.filter((e) => e.seen).length;
  const seasonWatched = (season: MediaDetailSeasonDto) =>
    season.episodes.length > 0 && season.episodes.every((ep) => ep.seen);

  // Which season just crossed into "fully watched", cleared on its own. Keyed
  // by number rather than a boolean so re-finishing another season while the
  // first is still showing swaps the message instead of stacking.
  const FINISHED_MS = 2600;
  let justFinished = $state<number | null>(null);
  let watchedBefore = new Map<number, boolean>();
  $effect(() => {
    for (const season of seasons) {
      const done = seasonWatched(season);
      const was = watchedBefore.get(season.number);
      watchedBefore.set(season.number, done);
      if (was === false && done) {
        justFinished = season.number;
        onSeasonFinished?.();
      }
    }
  });
  $effect(() => {
    if (justFinished === null) return;
    const timer = setTimeout(() => (justFinished = null), FINISHED_MS);
    return () => clearTimeout(timer);
  });

  const progress = $derived(runProgress(seasons, now));
  const progressLabel = $derived(
    progress.watched === 0
      ? m.media_episodes_not_started()
      : progress.watched >= progress.aired
        ? m.media_episodes_up_to_date()
        : m.media_episodes_progress(progress),
  );

  // Ticks land when an episode is marked — gated on "the episode that was
  // just marked" so a page load doesn't pop every tick already there.
  // Long enough for the row's reward animation (EpisodeRow) to play out.
  const CHECK_POP_MS = 600;
  let justWatchedId = $state<string | null>(null);
  // What marking it earned floats off its tick, a little after the tick pops.
  let lastMarkedId = $state<string | null>(null);
  const level = useMyLevel();
  const gain = useXpGain(() => level.xp);

  function popCheck(episodeId: string) {
    justWatchedId = episodeId;
    lastMarkedId = episodeId;
    tapFeedback();
    if (v2) {
      void queryClient.invalidateQueries({
        queryKey: keys.gamification.progression(),
      });
    }
    setTimeout(() => {
      if (justWatchedId === episodeId) justWatchedId = null;
    }, CHECK_POP_MS);
  }

  const nextUp = $derived(entry ? upNextEpisode(seasons, entry, now) : null);
  const announced = $derived(
    entry && !nextUp ? announcedEpisode(seasons, now) : null,
  );
  const barEpisode = $derived(nextUp ?? announced);

  /** The episode to mark next, for the page's own button. */
  export function upNext() {
    if (!nextUp?.episode.id) return null;
    const { seasonNumber, episode } = nextUp;
    const id = nextUp.episode.id;
    return {
      seasonNumber,
      episode,
      busy: watch.busy(id),
      mark: () => watch.mark(id),
    };
  }

  let selectionBarEl = $state<HTMLElement>();
  const selection = createEpisodeSelection({
    seasons: () => seasons,
    tabs: () => tabs,
    activeTab: () => activeTab,
    now: () => now,
    list: () => listEl,
    edges: () => ({
      top: tabsEl?.getBoundingClientRect().bottom ?? 0,
      bottom: selectionBarEl?.getBoundingClientRect().top ?? window.innerHeight,
    }),
  });

  function onWindowKeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && selection.active && !e.defaultPrevented) {
      selection.exit();
    }
  }

  const sheetOpen = $derived(
    !!openEpisode ||
      !!watch.catchup ||
      !!reviewTarget ||
      goToOpen ||
      posterLightbox !== null,
  );

  // The bars sit over the page's end: everything leaves them room (main's
  // padding, the toast above them).
  let floatingHeight = $state(0);

  // On a wide screen the V2's bar floats over the list and leaves with it: at
  // the end of the season it would settle there as one more block.
  let endEl = $state<HTMLElement>();
  let endInView = $state(false);
  const atEnd = $derived(endInView && !layout.compact);
  $effect(() => {
    if (!endEl || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      endInView = entry.isIntersecting || entry.boundingClientRect.top < 0;
    });
    observer.observe(endEl);
    return () => observer.disconnect();
  });
  $effect(() => {
    if (!layout.compact || floatingHeight === 0) return;
    const root = document.documentElement.style;
    root.setProperty("--floating-bar-space", `${floatingHeight + 16}px`);
    return () => root.removeProperty("--floating-bar-space");
  });

  function reviewEpisode(
    season: MediaDetailSeasonDto,
    episode: MediaDetailEpisodeDto,
  ) {
    if (!episode.id) return;
    reviewTarget = {
      type: "EPISODE",
      id: episode.id,
      label: episodeCode(season.number, episode.number),
    };
  }

  function neighbour(target: { season: number; episode: number } | undefined) {
    if (!target) return null;
    const episode = seasons
      .find((s) => s.number === target.season)
      ?.episodes.find((e) => e.number === target.episode);
    if (!episode) return null;
    return {
      season: target.season,
      number: target.episode,
      code: episodeCode(target.season, target.episode),
      title: episodeTitle(episode),
      go: () => openPanel(target),
    };
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#snippet viewSwitch()}
  <SegmentedControl
    options={[
      { value: "list", label: m.media_episodes_view_list() },
      { value: "ratings", label: m.media_episodes_view_ratings() },
    ]}
    value={view}
    label={m.media_episodes_view()}
    onChange={(next) => (view = next)} />
{/snippet}

{#if v2}
  <h2 class="sr-only">{m.media_episodes()}</h2>
  {#if hasRatings && (layout.compact || view === "ratings")}
    <div class="mb-3 flex justify-end max-md:justify-start">
      {@render viewSwitch()}
    </div>
  {/if}
{:else}
  <h2
    class="font-display mt-10 mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xl font-bold">
    {m.media_episodes()}
    {#if entry}
      <span class="text-dim font-sans text-sm font-medium">
        {progressLabel}
      </span>
    {/if}
    {#if hasRatings}
      <span
        class="border-border ml-auto inline-flex self-center overflow-hidden rounded-lg border font-sans text-sm font-semibold"
        role="group"
        aria-label={m.media_episodes_view()}>
        {#each [["list", m.media_episodes_view_list()], ["ratings", m.media_episodes_view_ratings()]] as const as [key, label] (key)}
          <button
            type="button"
            aria-pressed={view === key}
            title={key === "ratings"
              ? m.media_episode_ratings_title()
              : undefined}
            onclick={() => (view = key)}
            class="px-3 py-1 transition-colors duration-150 {view === key
              ? 'bg-fg text-bg'
              : 'hover:bg-surface-2'}">
            {label}
          </button>
        {/each}
      </span>
    {/if}
  </h2>
{/if}

{#if view === "ratings"}
  <div in:fly={{ y: reduced ? 0 : 8, duration: reduced ? 0 : 200 }}>
    <EpisodeRatingsGrid {seasons} onOpen={openPanel} />
  </div>
{/if}

{#snippet seasonCard(season: MediaDetailSeasonDto)}
  {@const seasonId = season.id}
  {#if v2}
    <SeasonIntro
      {season}
      title={seasonLabel(season)}
      tracked={!!entry}
      canOpenPosters={!!tmdbSourceId}
      hasPending={season.episodes.some(
        (e) => e.id && !e.seen && isAired(e, now),
      )}
      finished={justFinished === season.number}
      allWatched={seasonWatched(season)}
      marking={watch.markingSeason(seasonId)}
      onPosters={() => (posterLightbox = season.number)}
      onReview={() =>
        seasonId &&
        (reviewTarget = {
          type: "SEASON",
          id: seasonId,
          label: seasonLabel(season),
        })}
      onMark={() => seasonId && watch.markSeason(seasonId)}
      onUndo={() => seasonId && watch.unmarkSeason(seasonId)} />
  {:else}
    <SeasonHeader
      {season}
      title={seasonLabel(season)}
      tracked={!!entry}
      canOpenPosters={!!tmdbSourceId}
      watchedCount={seasonWatchedCount(season)}
      hasPending={season.episodes.some(
        (e) => e.id && !e.seen && isAired(e, now),
      )}
      finished={justFinished === season.number}
      allWatched={seasonWatched(season)}
      marking={watch.markingSeason(seasonId)}
      onPosters={() => (posterLightbox = season.number)}
      onReview={() =>
        seasonId &&
        (reviewTarget = {
          type: "SEASON",
          id: seasonId,
          label: seasonLabel(season),
        })}
      onMark={() => seasonId && watch.markSeason(seasonId)}
      onUndo={() => seasonId && watch.unmarkSeason(seasonId)} />
  {/if}
{/snippet}

{#if cutSeason}
  <div class="mb-3">{@render seasonCard(cutSeason)}</div>
{/if}

<!-- Scopes what sticks: the tabs and the bar leave with the list. -->
<div hidden={view !== "list"}>
  <div
    bind:this={tabsEl}
    class="bg-bg sticky z-15 -mx-1 px-1 py-1.5"
    style="top: calc(env(safe-area-inset-top) + {actionBarHeight}px)">
    {#if v2}
      <div class="flex items-center gap-4">
        <div class="min-w-0 flex-1">
          <SeasonPicker
            {tabs}
            active={activeTab?.key ?? null}
            tracked={!!entry}
            selected={selection.picked}
            title={tabPageLabel}
            shortTitle={tabTitle}
            onSelect={showTab}
            onGoTo={sliced ? () => (goToOpen = true) : undefined} />
        </div>
        {#if hasRatings && !layout.compact}{@render viewSwitch()}{/if}
      </div>
    {:else}
      <SeasonTabs
        {tabs}
        active={activeTab?.key ?? null}
        tracked={!!entry}
        selected={selection.picked}
        title={tabTitle}
        onSelect={showTab}
        onGoTo={sliced ? () => (goToOpen = true) : undefined} />
    {/if}
  </div>

  {#if activeTab}
    {@const tab = activeTab}
    {@const before = tabs[activeIndex - 1]}
    {@const after = tabs[activeIndex + 1]}
    <div
      bind:this={pagesEl}
      class="touch-pan-y pt-2"
      role="tabpanel"
      aria-label={tabTitle(tab)}>
      <div bind:this={followingEl}>
        {#key tab.key}
          <div
            in:fly={{
              x: reduced ? 0 : direction * 28,
              duration: reduced ? 0 : 200,
            }}>
            {#if tab.range}
              <p class="mb-2 flex items-baseline justify-between gap-3 px-1">
                <span class="text-sm font-semibold">
                  {m.media_episodes_range({
                    from: formatNumber(tab.range.from),
                    to: formatNumber(tab.range.to),
                  })}
                </span>
                {#if entry}
                  <span class="timecode text-dim text-xs">
                    {m.media_watched_of({
                      watched: tab.episodes.filter((e) => e.seen).length,
                      total: tab.episodes.length,
                    })}
                  </span>
                {/if}
              </p>
            {:else if current}
              <div class="v2:mt-3 mb-3">{@render seasonCard(current)}</div>
            {/if}

            <ul
              bind:this={listEl}
              class={v2 ? "mb-6 flex flex-col" : "card mb-4 overflow-hidden"}
              use:longpress={{
                enabled: !!entry,
                // The action column holds a menu, whose backdrop covers the page.
                pick: (target) =>
                  target.closest("[data-row-actions]")
                    ? null
                    : target.closest<HTMLElement>("[data-episode-row]"),
                onLongPress: selection.startDrag,
              }}>
              {#each tab.episodes as episode (episode.number)}
                {@const episodeId = episode.id}
                {@const seasonNumber = tab.seasonNumber}
                {@const code = episodeCode(seasonNumber, episode.number)}
                {@const Row = v2 ? EpisodeLine : EpisodeRow}
                <Row
                  {episode}
                  {seasonNumber}
                  {code}
                  rewatching={!!entry?.rewatching}
                  tracked={!!entry}
                  {now}
                  selected={openEpisode?.season === seasonNumber &&
                    openEpisode.episode === episode.number}
                  highlighted={highlightedEpisode ===
                    `s${seasonNumber}e${episode.number}`}
                  justWatched={!!episodeId && justWatchedId === episodeId}
                  {...v2 && lastMarkedId === episodeId
                    ? { gain: gain.current }
                    : {}}
                  busy={!!episodeId && watch.busy(episodeId)}
                  isNext={nextUp?.seasonNumber === seasonNumber &&
                    nextUp.episode.number === episode.number}
                  selecting={selection.active}
                  checked={!!episodeId && selection.picked.has(episodeId)}
                  onOpen={() =>
                    openEpisode?.season === seasonNumber &&
                    openEpisode.episode === episode.number
                      ? closePanel()
                      : openPanel({
                          season: seasonNumber,
                          episode: episode.number,
                        })}
                  onMark={() =>
                    episodeId &&
                    watch.requestMark(seasonNumber, episode.number, episodeId)}
                  onRewatch={() => episodeId && watch.mark(episodeId)}
                  onUndo={() => episodeId && watch.unmark(episodeId)}
                  onUndoAll={() =>
                    episodeId &&
                    watch.batch({
                      action: "unwatch",
                      ids: [episodeId],
                      single: { code, count: episode.watchCount },
                    })}
                  onToggle={(shiftKey) =>
                    episodeId && selection.toggle(episodeId, shiftKey)} />
              {/each}
            </ul>

            <EpisodesPageNav
              before={before && {
                label: tabPageLabel(before),
                go: () => showTab(before.key),
              }}
              after={after && {
                label: tabPageLabel(after),
                go: () => showTab(after.key),
              }} />
          </div>
        {/key}
      </div>
    </div>
  {/if}

  {#if v2}<div bind:this={endEl}></div>{/if}
  {#if !sheetOpen && (selection.active || (barEpisode && upNextShown && !atEnd))}
    <div
      bind:clientHeight={floatingHeight}
      class={layout.compact
        ? "fixed inset-x-2 bottom-[calc(var(--bottom-bar-space)+0.5rem)] z-30"
        : v2 && !selection.active
          ? "sticky bottom-4 z-20 mx-auto flex h-0 w-full max-w-120 flex-col justify-end"
          : "sticky bottom-4 z-20 mx-auto mt-4 w-full max-w-120"}
      transition:fly={{ y: reduced ? 0 : 12, duration: reduced ? 0 : 200 }}>
      {#if selection.active}
        <div bind:this={selectionBarEl}>
          <SelectionBar
            count={selection.picked.size}
            span={selection.label}
            actions={selection.actions}
            busy={watch.batchBusy}
            onAction={(action, ids) => watch.batch({ action, ids })}
            onExit={selection.exit} />
        </div>
      {:else if barEpisode}
        {@const { seasonNumber, episode } = barEpisode}
        {@const code = episodeCode(seasonNumber, episode.number)}
        <UpNextBar
          {episode}
          {code}
          countdown={nextUp
            ? null
            : (upcomingLabel(episode.airDate, now) ?? m.media_not_aired())}
          busy={!!episode.id && watch.busy(episode.id)}
          onGo={() => goToEpisode(seasonNumber, episode.number)}
          onMark={() => episode.id && watch.mark(episode.id)} />
      {/if}
    </div>
  {/if}
</div>

{#if panel}
  {@const { season, episode, before, after } = panel}
  <EpisodePanel
    {episode}
    seasonNumber={season.number}
    code={episodeCode(season.number, episode.number)}
    tracked={!!entry}
    {now}
    {tmdbSourceId}
    busy={!!episode.id && watch.busy(episode.id)}
    previous={neighbour(before)}
    next={neighbour(after)}
    onClose={closePanel}
    onMark={() => {
      if (!episode.id) return;
      // Straight through: move on to the next one, as when watching.
      const done = watch.requestMark(season.number, episode.number, episode.id);
      if (done && after) openPanel(after);
    }}
    onRewatch={() => episode.id && watch.mark(episode.id)}
    onUndo={() => episode.id && watch.unmark(episode.id)}
    onReview={() => reviewEpisode(season, episode)}
    onRated={() => void reload()} />
{/if}

{#if goToOpen && sliced}
  <GoToEpisode
    tabs={tabs.filter((t) => t.range)}
    {now}
    title={tabTitle}
    onGo={(episodeNumber) => {
      goToOpen = false;
      if (cutSeason) goToEpisode(cutSeason.number, episodeNumber);
    }}
    onClose={() => (goToOpen = false)} />
{/if}

{#if posterLightbox !== null && posterImages.length > 0}
  <Lightbox images={posterImages} onClose={() => (posterLightbox = null)} />
{/if}

{#if watch.catchup}
  <ConfirmationModal
    title={m.media_catch_up_title()}
    message={m.media_catch_up_message({ count: watch.catchup.count })}
    confirmLabel={m.media_catch_up_confirm()}
    cancelLabel={m.media_catch_up_cancel()}
    busy={watch.catchupBusy}
    onConfirm={watch.confirmCatchup}
    onCancel={watch.declineCatchup} />
{/if}

{#if watch.rewatchPrompt}
  <ConfirmationModal
    title={m.media_rewatch_prompt_title()}
    message={m.media_rewatch_prompt_message()}
    confirmLabel={m.media_rewatch_prompt_confirm()}
    cancelLabel={watch.rewatchPrompt.count === 1
      ? m.media_rewatch_prompt_cancel_one()
      : m.media_rewatch_prompt_cancel()}
    busy={watch.rewatchBusy}
    onConfirm={watch.startRewatch}
    onCancel={watch.dismissRewatch} />
{/if}

{#if reviewTarget}
  <Modal
    title={m.media_review_title({ target: reviewTarget.label })}
    onclose={closeReview}>
    {#if v2 && reviewTarget.type === "SEASON" && entry}
      <div class="mb-6">
        <MyRatingBlock
          targetType="SEASON"
          targetId={reviewTarget.id}
          workTitle={reviewTarget.label} />
      </div>
    {/if}
    <ReviewsSection
      targetType={reviewTarget.type}
      targetId={reviewTarget.id}
      workTitle={reviewTarget.label}
      compact />
  </Modal>
{/if}

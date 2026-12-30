<script lang="ts">
  import type {
    PodcastDetailDto,
    PodcastEntryDto,
    PodcastEpisodeDto,
  } from "#lib/api/generated/contracts.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import {
    listPodcastEpisodes,
    setPodcastFavoriteEpisode,
  } from "#lib/api/podcasts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import { DAY_MS } from "#lib/ui/date.js";
  import {
    formatDate,
    formatNumber,
    MONTH_YEAR_OPTIONS,
  } from "#lib/ui/format.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { EpisodeListenBatchAction } from "@loomkeep/shared/contracts";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import { tick } from "svelte";
  import { fly } from "svelte/transition";
  import type { EpisodeListening } from "./episode-listening.svelte";
  import PodcastEpisodeRow from "./PodcastEpisodeRow.svelte";

  // A show's episodes, a month at a time.
  let {
    detail,
    source,
    entry,
    listening,
    ready,
  }: {
    detail: PodcastDetailDto;
    /** As the page's own query names it. */
    source: string;
    entry: PodcastEntryDto | null;
    listening: EpisodeListening;
    /** Off while the first visit reads the show from its source: once is enough. */
    ready: boolean;
  } = $props();

  const reduced = prefersReducedMotion();
  const SHOWN_MS = 2000;
  const FRESH_MS = 7 * DAY_MS;

  let order = $state<"asc" | "desc">("desc");
  let unheard = $state(false);
  let favorite = $state(false);
  let selecting = $state(false);
  const picked = new SvelteSet<string>();

  const query = createPagedQuery(() => ({
    key: keys.podcasts.episodes(source, detail.sourceId, {
      order,
      unheard,
      favorite,
    }),
    fetch: (page) =>
      listPodcastEpisodes(source, detail.sourceId, {
        order,
        unheard,
        favorite,
        page,
      }),
    keepPreviousData: true,
    enabled: ready,
  }));
  const episodes = $derived(query.data);
  const first = $derived(query.pages[0]);

  const touched = $derived(
    invalidate.libraryEntry(keys.podcasts.detail(source, detail.sourceId)),
  );

  // Shown as clicked at once; the server's answer takes over on the refetch.
  const starredNow = new SvelteMap<string, boolean>();
  const starMut = createApiMutation(() => ({
    mutate: (args: { episodeId: string; starred: boolean }) =>
      setPodcastFavoriteEpisode(args.episodeId, args.starred),
    onError: (_err: unknown, args: { episodeId: string }) =>
      starredNow.delete(args.episodeId),
    invalidates: touched,
    errorToast: true,
  }));
  const isStarred = (episode: PodcastEpisodeDto) =>
    starredNow.get(episode.id) ?? episode.favorite;

  function toggleStar(episode: PodcastEpisodeDto) {
    const starred = !isStarred(episode);
    starredNow.set(episode.id, starred);
    starMut.mutate({ episodeId: episode.id, starred });
  }

  function toggle(id: string) {
    if (!picked.delete(id)) picked.add(id);
  }

  function actOnPicked(action: EpisodeListenBatchAction) {
    listening.act(action, [...picked]);
    stopSelecting();
  }

  function stopSelecting() {
    selecting = false;
    picked.clear();
  }

  // An episode asked for from the wave: the list, back to its plain order,
  // loads up to it, then shows it.
  let sought = $state<string | null>(null);
  let shown = $state<string | null>(null);

  export function reveal(episodeId: string) {
    order = "desc";
    unheard = false;
    favorite = false;
    sought = episodeId;
  }

  $effect(() => {
    if (!sought || query.fetching) return;
    if (episodes.some((episode) => episode.id === sought)) {
      const id = sought;
      sought = null;
      shown = id;
      void tick().then(() =>
        document.getElementById(`episode-${id}`)?.scrollIntoView({
          block: "center",
          behavior: reduced ? "auto" : "smooth",
        }),
      );
      setTimeout(() => {
        if (shown === id) shown = null;
      }, SHOWN_MS);
    } else if (query.hasNextPage) {
      query.fetchNextPage();
    } else {
      sought = null;
    }
  });

  const months = $derived([
    ...Map.groupBy(episodes, (episode) =>
      formatDate(episode.publishedAt, MONTH_YEAR_OPTIONS),
    ),
  ]);
  const now = new Date();
  const isFresh = (episode: PodcastEpisodeDto) =>
    now.getTime() - new Date(episode.publishedAt).getTime() < FRESH_MS;
</script>

{#snippet row(episode: PodcastEpisodeDto)}
  <PodcastEpisodeRow
    {episode}
    tracked={!!entry}
    language={detail.language}
    busy={listening.busy}
    {selecting}
    checked={picked.has(episode.id)}
    starred={isStarred(episode)}
    heard={listening.isHeard(episode.id, episode.listenCount > 0)}
    just={listening.justHeard === episode.id}
    gain={listening.gainOf(episode.id)}
    fresh={!!entry && isFresh(episode)}
    shown={shown === episode.id}
    onToggleStar={() => toggleStar(episode)}
    onListen={() => listening.act("listen", [episode.id])}
    onRelisten={() => listening.act("relisten", [episode.id])}
    onUnlisten={() => listening.act("unlisten", [episode.id])}
    onListenThrough={() => listening.through(episode.id)}
    onToggle={() => toggle(episode.id)} />
{/snippet}

<SideBlock
  title={entry ? m.media_episodes() : m.podcast_episodes_latest()}
  note={first && formatNumber(first.total)}>
  {#if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if query.loading}
    <p class="text-dim text-sm" role="status">{m.common_loading()}</p>
  {:else}
    {#if entry}
      <div class="mb-1 flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="answer min-h-11"
          aria-pressed={unheard}
          onclick={() => (unheard = !unheard)}>
          {m.podcast_episodes_unheard()}
        </button>
        <button
          type="button"
          class="answer min-h-11"
          aria-pressed={favorite}
          onclick={() => (favorite = !favorite)}>
          {m.common_favorites()}
        </button>
        <div class="ml-auto flex items-center gap-2">
          <span class="text-dim text-sm">
            <Combobox
              inline
              label={m.common_sort_by()}
              options={[
                { value: "desc", label: m.creator_order_newest() },
                { value: "asc", label: m.creator_order_oldest() },
              ]}
              values={[order]}
              onChange={([next]) =>
                (order = next === "asc" ? "asc" : "desc")} />
          </span>
          {#if episodes.length > 1}
            {@const label = selecting
              ? m.reviews_selection_done()
              : m.library_select_start()}
            <button
              type="button"
              class="btn-icon h-10 w-10 shrink-0 {selecting
                ? 'bg-surface-2 text-fg'
                : ''}"
              aria-pressed={selecting}
              aria-label={label}
              title={label}
              onclick={() =>
                selecting ? stopSelecting() : (selecting = true)}>
              <Icon name="circle-check" class="h-5 w-5" />
            </button>
          {/if}
        </div>
      </div>
    {:else}
      <p class="text-dim text-sm">{m.podcast_episodes_add_hint()}</p>
    {/if}

    {#if selecting}
      <div
        class="bg-surface-2 sticky top-18 z-10 my-2 flex flex-wrap items-center gap-2 rounded-2xl p-2 pl-3.5 shadow-xl"
        transition:fly={{ y: reduced ? 0 : -8, duration: reduced ? 0 : 200 }}>
        <p class="mr-auto text-sm font-semibold" aria-live="polite">
          {picked.size === 1
            ? m.media_selection_count_one()
            : m.media_selection_count({ count: picked.size })}
        </p>
        <button
          type="button"
          class="btn-icon text-dim hover:text-fg lg:order-last"
          aria-label={m.common_cancel()}
          onclick={stopSelecting}>
          <Icon name="x" class="h-4.5 w-4.5" />
        </button>
        <div class="flex gap-2 max-lg:basis-full max-lg:*:flex-1">
          <button
            type="button"
            class="btn btn-primary"
            disabled={listening.busy || picked.size === 0}
            onclick={() => actOnPicked("listen")}>
            <Icon name="check" class="h-4 w-4 shrink-0" />
            {m.podcast_episode_heard()}
          </button>
          <button
            type="button"
            class="btn hover:bg-(--surface-2-hover)"
            disabled={listening.busy || picked.size === 0}
            onclick={() => actOnPicked("unlisten")}>
            {m.podcast_episode_unheard()}
          </button>
        </div>
      </div>
    {/if}

    {#if episodes.length === 0}
      <p class="text-dim mt-3 text-sm">
        {favorite
          ? m.podcast_episodes_no_favorite()
          : unheard
            ? m.podcast_episodes_all_heard()
            : m.podcast_episodes_empty()}
      </p>
    {:else}
      {#each months as [month, group] (month)}
        <section class="mt-5" aria-label={month}>
          <h3
            class="font-display text-soft mb-1 font-bold first-letter:uppercase">
            {month}
          </h3>
          <ul>
            {#each group as episode (episode.id)}
              {@render row(episode)}
            {/each}
          </ul>
        </section>
      {/each}
    {/if}

    {#if query.hasNextPage}
      <LoadMoreButton {query} class="btn btn-ghost mt-3" />
    {/if}
    {#if first?.hasOlderEpisodes}
      <p class="text-dim mt-3 text-sm">{m.podcast_episodes_older_missing()}</p>
    {/if}
  {/if}
</SideBlock>

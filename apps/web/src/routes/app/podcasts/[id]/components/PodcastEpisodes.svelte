<script lang="ts">
  import AlertBell from "#lib/ui/AlertBell.svelte";
  import type {
    EpisodeListensDto,
    PodcastDetailDto,
    PodcastEntryDto,
    PodcastEpisodeDto,
    UndoEpisodeListensDto,
  } from "#lib/api/generated/contracts.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import {
    batchEpisodeListens,
    listenThrough,
    listPodcastEpisodes,
    setPodcastFavoriteEpisode,
    undoEpisodeListens,
    updatePodcastEntry,
  } from "#lib/api/podcasts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { EpisodeListenBatchAction } from "@loomkeep/shared/contracts";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";
  import { episodeFacts } from "./episode-label";
  import PodcastEpisodeRow from "./PodcastEpisodeRow.svelte";

  // A show's episodes, in both interfaces: what to hear next, then the list.
  let {
    detail,
    source,
    entry,
  }: {
    detail: PodcastDetailDto;
    /** As the page's own query names it. */
    source: string;
    entry: PodcastEntryDto | null;
  } = $props();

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
  }));
  const episodes = $derived(query.data);
  const first = $derived(query.pages[0]);
  const next = $derived(entry ? (first?.next ?? null) : null);

  const touched = $derived(
    invalidate.libraryEntry(keys.podcasts.detail(source, detail.sourceId)),
  );

  const undoMut = createApiMutation(() => ({
    mutate: async ({
      startedEntry,
      ...body
    }: UndoEpisodeListensDto & { startedEntry?: string }) => {
      await undoEpisodeListens(body);
      if (startedEntry) {
        await updatePodcastEntry(startedEntry, {
          status: "TO_LISTEN",
          startedAt: null,
        });
      }
    },
    invalidates: touched,
    errorToast: true,
  }));

  function offerUndo(result: EpisodeListensDto) {
    const { createdIds, removed, started } = result;
    // Several listens of one episode are taken away together.
    const count =
      createdIds.length || new Set(removed.map((l) => l.episodeId)).size;
    if (count === 0) return;

    const marked = createdIds.length > 0;
    const message =
      count === 1
        ? marked
          ? m.podcast_listens_marked_one()
          : m.podcast_listens_removed_one()
        : marked
          ? m.podcast_listens_marked_many({ count })
          : m.podcast_listens_removed_many({ count });
    toast.action(
      message,
      {
        label: m.common_undo(),
        onSelect: () =>
          undoMut.mutate({
            deleteListenIds: createdIds,
            restore: removed,
            startedEntry: started ? entry?.id : undefined,
          }),
      },
      "success",
    );
  }

  const listenMut = createApiMutation(() => ({
    mutate: (body: {
      action: EpisodeListenBatchAction;
      episodeIds: string[];
    }) => batchEpisodeListens(body),
    onSuccess: (result) => {
      stopSelecting();
      offerUndo(result);
    },
    invalidates: touched,
    errorToast: true,
  }));

  const throughMut = createApiMutation(() => ({
    mutate: (episodeId: string) => listenThrough(episodeId),
    onSuccess: offerUndo,
    invalidates: touched,
    errorToast: true,
  }));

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

  const alertsMut = createApiMutation(() => ({
    mutate: (episodeAlertsEnabled: boolean) =>
      updatePodcastEntry(entry!.id, { episodeAlertsEnabled }),
    invalidates: touched,
    errorToast: true,
  }));
  // The bell only feeds the release summary: without one, it would do nothing.
  const digestOff = $derived(releaseDigestOff());

  const busy = $derived(listenMut.loading || throughMut.loading);

  const act = (action: EpisodeListenBatchAction, episodeIds: string[]) =>
    listenMut.mutate({ action, episodeIds });

  function toggle(id: string) {
    if (!picked.delete(id)) picked.add(id);
  }

  function stopSelecting() {
    selecting = false;
    picked.clear();
  }

  const waiting = $derived(entry?.episodesToListen ?? 0);
  const note = $derived.by(() => {
    if (!entry || !first) return null;
    if (waiting === 1) return m.podcast_to_listen_one({ count: 1 });
    if (waiting > 1) return m.podcast_to_listen_many({ count: waiting });
    return entry.status === "LISTENING" && !next
      ? m.podcast_episodes_caught_up()
      : formatNumber(first.total);
  });
</script>

{#snippet row(episode: PodcastEpisodeDto)}
  <PodcastEpisodeRow
    {episode}
    tracked={!!entry}
    language={detail.language}
    {busy}
    {selecting}
    checked={picked.has(episode.id)}
    starred={isStarred(episode)}
    onToggleStar={() => toggleStar(episode)}
    onListen={() => act("listen", [episode.id])}
    onRelisten={() => act("relisten", [episode.id])}
    onUnlisten={() => act("unlisten", [episode.id])}
    onListenThrough={() => throughMut.mutate(episode.id)}
    onToggle={() => toggle(episode.id)} />
{/snippet}

{#snippet bellButton(entry: PodcastEntryDto)}
  {@const on = entry.episodeAlertsEnabled}
  <button
    type="button"
    class="btn btn-ghost"
    aria-pressed={on}
    title={digestOff ? undefined : m.podcast_alerts_hint()}
    disabled={digestOff || alertsMut.loading}
    onclick={() => alertsMut.mutate(!on)}>
    <AlertBell {on} />
    {on ? m.work_alerts_on() : m.work_notify_me()}
  </button>
{/snippet}

{#snippet bell()}
  {#if entry && digestOff}
    <Tooltip text={m.release_alerts_channels_off()}>
      {@render bellButton(entry)}
    </Tooltip>
  {:else if entry}
    {@render bellButton(entry)}
  {/if}
{/snippet}

<SideBlock
  title={entry ? m.media_episodes() : m.podcast_episodes_latest()}
  {note}
  action={bell}>
  {#if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if query.loading}
    <p class="text-dim text-sm" role="status">{m.common_loading()}</p>
  {:else}
    {#if next}
      <div
        class="bg-surface-2 mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl p-4">
        <div class="min-w-0 flex-1 basis-56">
          <p class="text-dim text-sm">{m.media_episode_next()}</p>
          <p
            class="font-semibold break-words"
            lang={detail.language ?? undefined}>
            {next.title}
          </p>
          <p class="text-dim text-sm">{episodeFacts(next)}</p>
        </div>
        <button
          type="button"
          class="btn btn-primary"
          disabled={busy}
          onclick={() => act("listen", [next.id])}>
          <Icon name="check" class="h-4 w-4" />
          {m.podcast_episode_mark()}
        </button>
      </div>
    {/if}

    {#if entry}
      <div class="mb-1 flex flex-wrap items-center gap-2">
        <SegmentedControl
          label={m.media_episodes()}
          options={[
            { value: "desc", label: m.creator_order_newest() },
            { value: "asc", label: m.creator_order_oldest() },
          ]}
          value={order}
          onChange={(value) => (order = value)} />
        <button
          type="button"
          class="btn {unheard ? 'btn-primary' : 'btn-ghost'}"
          aria-pressed={unheard}
          onclick={() => (unheard = !unheard)}>
          {m.podcast_episodes_unheard()}
        </button>
        <button
          type="button"
          class="btn {favorite ? 'btn-primary' : 'btn-ghost'}"
          aria-pressed={favorite}
          onclick={() => (favorite = !favorite)}>
          {m.common_favorites()}
        </button>
        {#if episodes.length > 1 && !selecting}
          <button
            type="button"
            class="btn btn-ghost"
            onclick={() => (selecting = true)}>
            {m.common_select()}
          </button>
        {/if}
      </div>
    {:else}
      <p class="text-dim text-sm">{m.podcast_episodes_add_hint()}</p>
    {/if}

    {#if selecting}
      <div
        class="bg-surface border-border sticky top-16 z-10 my-2 flex flex-wrap items-center gap-2 rounded-xl border p-3">
        <p class="mr-auto text-sm font-semibold" aria-live="polite">
          {picked.size === 1
            ? m.media_selection_count_one()
            : m.media_selection_count({ count: picked.size })}
        </p>
        <button
          type="button"
          class="btn btn-primary"
          disabled={busy || picked.size === 0}
          onclick={() => act("listen", [...picked])}>
          {m.podcast_episode_mark()}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={busy || picked.size === 0}
          onclick={() => act("unlisten", [...picked])}>
          {m.podcast_episode_unlisten()}
        </button>
        <button type="button" class="btn btn-ghost" onclick={stopSelecting}>
          {m.common_cancel()}
        </button>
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
      <ul>
        {#each episodes as episode (episode.id)}
          {@render row(episode)}
        {/each}
      </ul>
    {/if}

    {#if query.hasNextPage}
      <LoadMoreButton {query} class="btn btn-ghost mt-3" />
    {/if}
    {#if first?.hasOlderEpisodes}
      <p class="text-dim mt-3 text-sm">{m.podcast_episodes_older_missing()}</p>
    {/if}
  {/if}
</SideBlock>

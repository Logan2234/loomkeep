<script lang="ts">
  import type {
    HomeWidgetBody,
    LibraryEntryDto,
  } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";

  import {
    listLibrary,
    updateLibraryEntry,
    watchEpisode,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { tapFeedback } from "#lib/native/haptics.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { tick } from "svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import FeaturedWork from "../FeaturedWork.svelte";
  import CoverShelf from "../CoverShelf.svelte";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { entryPct, epCode, mediaHref, stepNamed, stepShort } from "./media";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.toWatch;
  const queryClient = useQueryClient();

  // Nothing picked means every type; the shows or the movies aren't even
  // fetched once left out.
  const types = $derived(widget.config?.mediaTypes ?? []);
  const shows = (type: LibraryEntryDto["mediaItem"]["type"]) =>
    types.length === 0 || types.includes(type);
  const wantsShows = $derived(shows("SERIES") || shows("ANIME"));
  const wantsMovies = $derived(shows("MOVIE"));

  const watchingQuery = createApiQuery(() => ({
    key: keys.library.watching(),
    fetch: () =>
      listLibrary({ statuses: ["WATCHING"], types: ["SERIES", "ANIME"] }).then(
        (r) => r.items,
      ),
    enabled: !!auth.user && wantsShows,
  }));
  const plannedMoviesQuery = createApiQuery(() => ({
    key: keys.library.plannedMovies(),
    fetch: () =>
      listLibrary({ statuses: ["PLANNED"], types: ["MOVIE"] }).then((r) =>
        // A film still to come can't be watched yet.
        r.items.filter((e) => !e.mediaItem.upcoming),
      ),
    enabled: !!auth.user && wantsMovies,
  }));

  // Most recently touched first, the in-progress shows and the movies to see
  // interleaved.
  const LIMIT = 20;
  const updatedTime = (entry: LibraryEntryDto) =>
    new Date(entry.lastWatchedAt || entry.updatedAt).getTime();
  const toWatch = $derived(
    [...(watchingQuery.data ?? []), ...(plannedMoviesQuery.data ?? [])]
      .filter((e) => shows(e.mediaItem.type))
      .sort((a, b) => updatedTime(b) - updatedTime(a))
      .slice(0, LIMIT),
  );

  let carousel = $state<{ scrollToStart: () => void }>();

  /**
   * One-click resume: marks the next unwatched episode watched, then refetches
   * just the watching list — the entry moves to the front, so the strip
   * scrolls back to keep it in view.
   */
  const resumeMut = createApiMutation(() => ({
    mutate: async (entry: LibraryEntryDto) => {
      await watchEpisode(entry.progress!.nextEpisode!.episodeId);
      await queryClient.refetchQueries({ queryKey: keys.library.watching() });
      await tick();
      carousel?.scrollToStart();
    },
    invalidates: invalidate.all(
      invalidate.library(),
      invalidate.earnings(auth.user?.username ?? ""),
    ),
    onSuccess: tapFeedback,
    errorToast: true,
  }));
  function resume(entry: LibraryEntryDto) {
    if (entry.progress?.nextEpisode) resumeMut.mutate(entry);
  }

  const movieSeenMut = createApiMutation(() => ({
    mutate: (entry: LibraryEntryDto) =>
      updateLibraryEntry(entry.id, { status: "COMPLETED" }),
    invalidates: invalidate.all(
      invalidate.library(),
      invalidate.earnings(auth.user?.username ?? ""),
    ),
    onSuccess: tapFeedback,
    errorToast: true,
  }));
  function markMovieSeen(entry: LibraryEntryDto) {
    movieSeenMut.mutate(entry);
  }

  const loading = $derived(
    (wantsShows && watchingQuery.loading) ||
      (wantsMovies && plannedMoviesQuery.loading),
  );
  const v2 = isUiV2();
  const progressLabel = (selection: string) =>
    m.common_selection_summary({ label: m.common_progress(), selection });
  const featured = $derived(v2 && widget.config?.display === "featured");
</script>

<WidgetShell
  icon={def.icon}
  title={def.title()}
  href="/app/media"
  linkLabel={m.common_see_more()}>
  {#if featured && (loading || toWatch.length > 0)}
    <FeaturedWork
      bind:carousel
      items={toWatch}
      {size}
      {loading}
      busyId={resumeMut.loading
        ? resumeMut.variables?.id
        : movieSeenMut.loading
          ? movieSeenMut.variables?.id
          : undefined}
      label={m.home_featured_pick()}
      onseen={(e) =>
        e.mediaItem.type === "MOVIE" ? markMovieSeen(e) : resume(e)} />
  {:else if v2}
    <CoverShelf
      display={widget.config?.display}
      label={def.title()}
      bind:carousel
      items={toWatch}
      keyOf={(e) => e.id}
      itemOf={(e) => {
        const next = e.progress?.nextEpisode;
        const { title, type, coverUrl } = e.mediaItem;
        return {
          href: mediaHref(e.mediaItem),
          title,
          imageUrl: coverUrl,
          detail: stepNamed(e),
          rowDetail: stepShort(e),
          progress: e.progress
            ? { value: entryPct(e), label: progressLabel(title) }
            : undefined,
          action: next
            ? {
                icon: "check",
                label: m.home_resume_label({ code: epCode(next), title }),
                busy: resumeMut.loading && resumeMut.variables?.id === e.id,
                onclick: () => resume(e),
              }
            : type === "MOVIE"
              ? {
                  icon: "check",
                  label: m.home_seen_label({ title }),
                  busy:
                    movieSeenMut.loading && movieSeenMut.variables?.id === e.id,
                  onclick: () => markMovieSeen(e),
                }
              : undefined,
        };
      }}
      {size}
      {loading}
      emptyArt="tv"
      empty={m.home_nothing_to_watch()} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={def.title()}
      bind:carousel
      items={toWatch}
      keyOf={(e) => e.id}
      info={(e) => ({
        href: mediaHref(e.mediaItem),
        title: e.mediaItem.title,
        imageUrl: e.mediaItem.coverUrl,
        subtitle: e.progress?.nextEpisode
          ? epCode(e.progress.nextEpisode)
          : undefined,
      })}
      {size}
      metaHeight={8}
      {loading}
      emptyArt="tv"
      empty={m.home_nothing_to_watch()}>
      {#snippet meta(e)}
        {#if e.progress}
          <ProgressBar
            value={entryPct(e)}
            label={m.common_selection_summary({
              label: m.common_progress(),
              selection: e.mediaItem.title,
            })}
            height="h-1"
            class="mt-1"
            title="{e.progress.watchedEpisodes} / {e.progress.totalEpisodes}" />
        {/if}
      {/snippet}
      {#snippet action(e, variant)}
        {@const next = e.progress?.nextEpisode}
        {#if next}
          <button
            type="button"
            class="btn btn-primary btn-sm {variant === 'strip'
              ? 'h-6 w-full'
              : 'shrink-0'}"
            disabled={resumeMut.loading && resumeMut.variables?.id === e.id}
            onclick={() => resume(e)}>
            ▶ {epCode(next)}
          </button>
        {:else if e.mediaItem.type === "MOVIE"}
          <button
            type="button"
            class="btn btn-primary btn-sm {variant === 'strip'
              ? 'h-6 w-full'
              : 'shrink-0'}"
            disabled={movieSeenMut.loading &&
              movieSeenMut.variables?.id === e.id}
            onclick={() => markMovieSeen(e)}>
            {m.home_mark_seen()}
          </button>
        {/if}
      {/snippet}
    </PosterRail>
  {/if}
</WidgetShell>

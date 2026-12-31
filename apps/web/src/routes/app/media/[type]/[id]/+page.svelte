<script lang="ts">
  import { buildGallery, galleryIndex } from "#lib/ui/gallery.js";

  import { localDateInput } from "#lib/ui/date.js";
  import { page } from "$app/state";
  import {
    addLibraryReplay,
    ApiError,
    deleteLibraryEntry,
    deleteLibraryReplay,
    getMediaDetail,
    getMediaExtras,
    updateLibraryEntry,
    upsertLibraryEntry,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import PageError from "#lib/ui/PageError.svelte";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";
  import { mediaWork } from "#lib/chat/work-search.js";
  import { landing } from "#lib/share/shared-poster.svelte.js";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { mediaCompletionEstimate } from "#lib/media/media-completion-estimate.js";
  import { tapFeedback } from "#lib/native/haptics.js";
  import { m } from "#lib/paraglide/messages.js";
  import { type MediaType } from "@loomkeep/shared/enums";
  import { isAnimeUnaired, isMovieUpcoming } from "@loomkeep/shared/rules";

  import { useQueryClient } from "@tanstack/svelte-query";
  import MediaPage from "./components/MediaPage.svelte";
  import { viewingSeasons } from "./components/episodes";

  // Brand-ish colors per rating source (no official logos — those are
  // trademarked). Literal classes so Tailwind picks them up.

  const queryClient = useQueryClient();

  // EpisodesSection reports its own action failures through this — the
  // query's own `error` covers only the initial load.

  // Poster + backdrop + extras' backdrop gallery (TMDB only), deduped, for the
  // lightbox carousel.
  const galleryImages = $derived.by(() =>
    detail
      ? buildGallery(detail.title, [
          { src: detail.coverUrl || null },
          { src: detail.backdropUrl || null },
          ...(extras?.images ?? []).map((src) => ({ src })),
        ])
      : [],
  );

  let lightboxOpen = $state(false);
  let lightboxIndex = $state(0);

  function openLightbox(url: string | null) {
    if (!url) return;
    lightboxIndex = galleryIndex(galleryImages, url, trailerOffset);
    lightboxOpen = true;
  }

  function openTrailer() {
    lightboxIndex = 0;
    lightboxOpen = true;
  }

  const type = $derived((page.params.type ?? "").toUpperCase() as MediaType);
  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.media.detail(type, id));

  // Adult-content-blocked titles return 403 with no body worth resolving
  // generically — a distinct local message instead of the query's own error.
  let adultBlocked = $state(false);

  const mediaQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: () => getMediaDetail(type, id),
    enabled: !!type && !!id,
    onError: (err) => {
      adultBlocked = err instanceof ApiError && err.status === 403;
    },
  }));
  $effect(() => {
    if (mediaQuery.data) adultBlocked = false;
  });
  const detail = $derived(mediaQuery.data);
  let sharing = $state(false);
  const error = $derived(
    adultBlocked ? m.media_adult_restricted() : mediaQuery.error,
  );

  async function reload(): Promise<void> {
    await queryClient.refetchQueries({ queryKey: detailKey });
  }

  const entryTracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertLibraryEntry({
        source: d.source,
        sourceId: d.sourceId,
        type: d.type,
        status: "PLANNED",
      }),
    update: (id, changes: Parameters<typeof updateLibraryEntry>[1]) =>
      updateLibraryEntry(id, changes),
    remove: (id) => deleteLibraryEntry(id),
    addReplay: (id, finishedAt) => addLibraryReplay(id, finishedAt),
    removeReplay: (replayId) => deleteLibraryReplay(replayId),
  });
  const { addMut, patchMut, addReplayMut, removeReplayMut } = entryTracking;

  const saving = $derived(
    addMut.loading ||
      patchMut.loading ||
      addReplayMut.loading ||
      removeReplayMut.loading,
  );

  // Live extras (where to watch, cast, similar). Loaded once per media (keyed on
  // the route), independent of watch-state reloads. Best-effort: errors are
  // swallowed so a provider hiccup never breaks the page.
  const extrasQuery = createApiQuery(() => ({
    key: keys.media.extras("tmdb", id, auth.user?.watchRegion ?? null),
    fetch: () =>
      getMediaExtras("tmdb", id, type, auth.user?.watchRegion ?? undefined),
    enabled: !!type && !!id,
  }));
  const extras = $derived(extrasQuery.data);

  // The trailer, when there is one, always sits at slide 0 in the lightbox —
  // images are offset by one to make room for it.
  const trailerOffset = $derived(extras?.trailerVideoId ? 1 : 0);

  // The tracking mutations hide an entry while its removal can be undone.
  const entry = $derived.by(() => entryTracking.shown(detail?.entry));
  const replays = $derived(
    entry ? entryTracking.shownReplays(entry.replays) : [],
  );
  const isMovie = $derived(detail?.type === "MOVIE");
  let today = $state(localDateInput());
  $effect(() => {
    const timer = setInterval(() => (today = localDateInput()), 60_000);
    return () => clearInterval(timer);
  });
  // Not out yet: an unreleased film or an announced anime. Either can be
  // followed, but shows "À venir" and offers no review or "Mon suivi" panel.
  const upcoming = $derived(
    (isMovie &&
      !!detail?.movieRelease &&
      isMovieUpcoming(detail.movieRelease, today)) ||
      (detail?.type === "ANIME" && isAnimeUnaired(detail.airingStatus)),
  );
  const estimatedCompletionDate = $derived(
    detail &&
      !isMovie &&
      (entry?.status === "WATCHING" || entry?.status === "REWATCHING")
      ? mediaCompletionEstimate(
          { ...detail, seasons: viewingSeasons(detail.seasons, entry) },
          auth.user?.timezone ?? "UTC",
        )
      : null,
  );

  // Specials (season 0) are excluded from progress; show them last so the
  // regular run leads.
  const orderedSeasons = $derived(
    detail
      ? [...detail.seasons].sort((a, b) => {
          if (a.number === 0) return 1;
          if (b.number === 0) return -1;
          return a.number - b.number;
        })
      : [],
  );

  // Its own mutation rather than patchMut, for the confirmation toast — the
  // "…" menu has closed by then, so nothing else shows the change took.
  const episodeAlertsMut = createApiMutation(() => ({
    mutate: (muted: boolean) =>
      updateLibraryEntry(entry!.id, { episodeAlertsMuted: muted }),
    invalidates: invalidate.shown(detailKey),
    successToast: (_, muted) =>
      muted
        ? m.media_episode_alerts_muted_toast({ title: detail?.title ?? "" })
        : m.media_episode_alerts_unmuted_toast({ title: detail?.title ?? "" }),
    errorToast: true,
  }));
  const movieAlertsMut = createApiMutation(() => ({
    mutate: (enabled: boolean) =>
      updateLibraryEntry(entry!.id, { movieReleaseAlertsEnabled: enabled }),
    invalidates: invalidate.releaseReminder(detailKey),
    successToast: (_, enabled) =>
      enabled
        ? m.media_movie_reminder_enabled_toast()
        : m.media_movie_reminder_disabled_toast(),
    errorToast: true,
  }));
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <PageError message={error} stale={!!detail} icon="tv" backHref="/app/media" />
{/if}

{#if detail && !landing.held}
  <MediaPage
    {detail}
    extras={extras ?? undefined}
    entry={entry && {
      ...entry,
      replays,
      timesSeen: entry.timesSeen - (entry.replays.length - replays.length),
    }}
    {upcoming}
    estimatedEnd={estimatedCompletionDate}
    saving={saving || movieAlertsMut.loading}
    seasons={orderedSeasons}
    onAdd={() => addMut.mutate()}
    onPatch={(changes) => {
      if (changes.status === "COMPLETED") tapFeedback();
      patchMut.mutate(changes as Parameters<typeof updateLibraryEntry>[1]);
    }}
    onRemove={entryTracking.remove}
    onAddReplay={() => {
      tapFeedback();
      addReplayMut.mutate(undefined);
    }}
    onAddPastReplay={(finishedAt) => addReplayMut.mutate(finishedAt)}
    onRemoveReplay={entryTracking.removeReplay}
    onToggleMovieAlerts={() =>
      movieAlertsMut.mutate(!entry?.movieReleaseAlertsEnabled)}
    onToggleEpisodeAlerts={() =>
      episodeAlertsMut.mutate(!entry?.episodeAlertsMuted)}
    onShare={() => (sharing = true)}
    onTrailer={extras?.trailerVideoId ? openTrailer : undefined}
    onEnlargeCover={() => openLightbox(detail?.coverUrl ?? null)}
    {reload} />
{:else if !error}
  <DetailHeroSkeleton backHref="/app/media" backLabel={m.common_Media()} />
{/if}

{#if detail}
  {#if sharing}
    <ShareWorkModal
      backdropUrl={detail.backdropUrl || null}
      work={mediaWork(detail)}
      sendable={!detail.isAdult}
      onclose={() => (sharing = false)} />
  {/if}

  {#if lightboxOpen}
    <Lightbox
      images={galleryImages}
      video={extras?.trailerVideoId
        ? { videoId: extras.trailerVideoId, alt: m.media_trailer() }
        : null}
      bind:index={lightboxIndex}
      onClose={() => (lightboxOpen = false)} />
  {/if}
{/if}

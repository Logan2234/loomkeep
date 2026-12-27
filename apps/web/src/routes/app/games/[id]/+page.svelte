<script lang="ts">
  import { buildGallery, galleryIndex } from "#lib/ui/gallery.js";

  import {
    ApiError,
    deleteGameEntry,
    getGameDetail,
    getGameSaga,
    getStoredGameDetail,
    updateGameEntry,
    upsertGameEntry,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import PageError from "#lib/ui/PageError.svelte";
  import { landing } from "#lib/share/shared-poster.svelte.js";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { page } from "$app/state";

  import { gameWork } from "#lib/chat/work-search.js";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";

  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import GamePage from "./components/GamePage.svelte";

  // IGDB is the only game source today; the web route carries just the id.
  const SOURCE = "igdb";

  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.games.detail(SOURCE, id));

  // Adult-content-blocked games return 403 with no body worth resolving
  // generically — a distinct local message instead of the query's own error.
  let adultBlocked = $state(false);

  const gameQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: () => getGameDetail(SOURCE, id),
    enabled: !!id,
    onError: (err) => {
      adultBlocked = err instanceof ApiError && err.status === 403;
    },
  }));
  $effect(() => {
    if (gameQuery.data) adultBlocked = false;
  });
  // A game the instance already stores shows at once, from that row, while
  // the full detail from IGDB completes it.
  const storedQuery = createApiQuery(() => ({
    key: keys.games.stored(SOURCE, id),
    fetch: () => getStoredGameDetail(SOURCE, id),
    enabled: !!id,
  }));
  const detail = $derived(gameQuery.data ?? storedQuery.data ?? undefined);
  // 18+ titles never become a card: the friend may not allow them.
  const work = $derived(detail ? gameWork(detail) : null);
  let sharing = $state(false);
  const error = $derived(
    adultBlocked ? m.game_adult_restricted() : gameQuery.error,
  );

  const entryTracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertGameEntry({
        source: d.source,
        sourceId: d.sourceId,
        status: "BACKLOG",
      }),
    update: (id, changes: Parameters<typeof updateGameEntry>[1]) =>
      updateGameEntry(id, changes),
    remove: (id) => deleteGameEntry(id),
  });

  // The tracking mutations hide an entry while its removal can be undone.
  const entry = $derived.by(() => entryTracking.shown(detail?.entry));

  // Read here rather than in the saga block: the franchise carousel leaves
  // out the series' games, which the block already lists.
  const sagaKey = $derived(keys.games.saga(id, entry !== null));
  const sagaQuery = createApiQuery(() => ({
    key: sagaKey,
    fetch: () => getGameSaga(id).then((r) => r.saga),
    enabled: !!id,
    keepPreviousData: true,
  }));
  // Games the page already shows in a block of their own.
  const shownIds = $derived(
    new Set([
      ...(sagaQuery.data?.members.map((x) => x.sourceId) ?? []),
      ...(detail?.otherVersions.map((x) => x.sourceId) ?? []),
    ]),
  );

  // Cover + backdrop + screenshots, deduped, for the lightbox carousel.
  const galleryImages = $derived(
    detail
      ? buildGallery(detail.title, [
          { src: detail.coverUrl || null },
          { src: detail.backdropUrl || null },
          ...detail.screenshots.map((src) => ({ src })),
        ])
      : [],
  );

  let lightboxOpen = $state(false);
  let lightboxIndex = $state(0);

  // Images are offset by one slide when a trailer is shown, since the
  // trailer always sits at index 0 in the lightbox.
  const trailerOffset = $derived(detail?.trailerVideoId ? 1 : 0);

  function openLightbox(url: string | null) {
    if (!url) return;
    lightboxIndex = galleryIndex(galleryImages, url, trailerOffset);
    lightboxOpen = true;
  }

  function openTrailer() {
    lightboxIndex = 0;
    lightboxOpen = true;
  }

  const { addMut, patchMut } = entryTracking;

  const releaseAlertsMut = createApiMutation(() => ({
    mutate: (enabled: boolean) =>
      updateGameEntry(entry!.id, { releaseAlertsEnabled: enabled }),
    invalidates: invalidate.releaseReminder(detailKey),
    successToast: (_, enabled) =>
      enabled
        ? m.game_release_reminder_enabled_toast()
        : m.media_movie_reminder_disabled_toast(),
    errorToast: true,
  }));

  const saving = $derived(
    addMut.loading || patchMut.loading || releaseAlertsMut.loading,
  );
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <PageError
    message={error}
    stale={!!detail}
    icon="gamepad"
    backHref="/app/games" />
{/if}

{#if detail && !landing.held}
  <GamePage
    {detail}
    {detailKey}
    {entry}
    saga={sagaQuery.data ?? null}
    {sagaKey}
    {shownIds}
    {saving}
    onAdd={() => addMut.mutate()}
    onPatch={(changes) => patchMut.mutate(changes)}
    onRemove={entryTracking.remove}
    onToggleAlerts={() => releaseAlertsMut.mutate(!entry?.releaseAlertsEnabled)}
    onShare={() => (sharing = true)}
    onTrailer={detail.trailerVideoId ? openTrailer : undefined}
    onEnlargeCover={() => openLightbox(detail.coverUrl ?? null)} />
{:else if !error}
  <DetailHeroSkeleton backHref="/app/games" backLabel={m.common_Games()} />
{/if}

{#if detail}
  {#if sharing && work}
    <ShareWorkModal
      backdropUrl={detail.backdropUrl || null}
      {work}
      sendable={!detail?.isAdult}
      onclose={() => (sharing = false)} />
  {/if}

  {#if lightboxOpen}
    <Lightbox
      images={galleryImages}
      video={detail.trailerVideoId
        ? { videoId: detail.trailerVideoId, alt: m.media_trailer() }
        : null}
      bind:index={lightboxIndex}
      onClose={() => (lightboxOpen = false)} />
  {/if}
{/if}

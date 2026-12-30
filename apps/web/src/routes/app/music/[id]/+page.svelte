<script lang="ts">
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { buildGallery, galleryIndex } from "#lib/ui/gallery.js";

  import { SvelteMap } from "svelte/reactivity";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";

  import {
    addMusicRelisten,
    deleteMusicEntry,
    deleteMusicRelisten,
    getMusicDetail,
    getMusicDiscography,
    getMusicExtras,
    getMusicTrackCredits,
    getMusicWikipedia,
    getStoredMusicDetail,
    removeMusicFirstListen,
    setMusicFavoriteTrack,
    updateMusicEntry,
    upsertMusicEntry,
  } from "#lib/api/client.js";
  import { resolveApiError } from "#lib/api/errors.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import MusicDiscographySection from "./components/MusicDiscographySection.svelte";
  import MusicPage from "./components/MusicPage.svelte";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import PageError from "#lib/ui/PageError.svelte";
  import { landing } from "#lib/share/shared-poster.svelte.js";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { useQueryClient } from "@tanstack/svelte-query";

  import { musicWork } from "#lib/chat/work-search.js";
  import { createListenRemovals } from "#lib/music/listen-removals.svelte.js";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";

  import {
    ownershipSourceLabel,
    scannedDiscFormat,
  } from "#lib/constants/ownership-sources.js";
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import { m } from "#lib/paraglide/messages.js";

  // MusicBrainz is the only music source today; the web route carries just the id.
  const SOURCE = "musicbrainz";

  let lightboxOpen = $state(false);
  let lightboxIndex = $state(0);

  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.music.detail(SOURCE, id));

  const musicQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: () => getMusicDetail(SOURCE, id),
    enabled: !!id,
  }));
  // An album the instance already stores shows at once, from that row, while
  // the full detail from MusicBrainz completes it.
  const storedQuery = createApiQuery(() => ({
    key: keys.music.stored(SOURCE, id),
    fetch: () => getStoredMusicDetail(SOURCE, id),
    enabled: !!id,
  }));
  const detail = $derived(musicQuery.data ?? storedQuery.data ?? undefined);
  // Below the fold, asked once the page is on screen: it never delays it.
  const extrasQuery = createApiQuery(() => ({
    key: keys.music.extras(SOURCE, id),
    fetch: () => getMusicExtras(SOURCE, id),
    enabled: !!id && !!musicQuery.data,
  }));
  const extraCoverImages = $derived(extrasQuery.data?.extraCoverImages ?? []);
  const discographyKey = $derived(keys.library.musicDiscography(SOURCE, id));
  const discographyQuery = createApiQuery(() => ({
    key: discographyKey,
    fetch: () => getMusicDiscography(SOURCE, id),
    enabled: !!id && !!musicQuery.data,
  }));
  const wikipediaQuery = createApiQuery(() => ({
    key: keys.music.wikipedia(SOURCE, id, getLocale()),
    fetch: () => getMusicWikipedia(SOURCE, id),
    enabled: !!id && !!musicQuery.data,
  }));
  const wikipedia = $derived(wikipediaQuery.data ?? null);
  const trackCreditsQuery = createApiQuery(() => ({
    key: keys.music.trackCredits(SOURCE, id),
    fetch: () => getMusicTrackCredits(SOURCE, id),
    enabled: !!id && (musicQuery.data?.tracks.length ?? 0) > 0,
  }));
  const creditsByRecording = $derived(
    new Map(
      (trackCreditsQuery.data ?? []).map((t) => [t.recordingId, t.credits]),
    ),
  );
  const work = $derived(detail ? musicWork(detail) : null);
  let sharing = $state(false);
  const error = $derived(musicQuery.error);

  const queryClient = useQueryClient();
  // Any other change to the album waits for the listens being removed.
  const listenRemovals = createListenRemovals({
    removeRelisten: deleteMusicRelisten,
    removeFirstListen: removeMusicFirstListen,
    refresh: () =>
      Promise.all(
        invalidate
          .libraryEntry(detailKey)
          .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
    onError: (err) => toast.error(resolveApiError(err)),
  });

  const entryTracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertMusicEntry({
        source: d.source,
        sourceId: d.sourceId,
        status: "TO_LISTEN",
      }),
    update: async (id, changes: Parameters<typeof updateMusicEntry>[1]) => {
      await listenRemovals.settle();
      return updateMusicEntry(id, changes);
    },
    remove: async (id) => {
      await listenRemovals.settle();
      return deleteMusicEntry(id);
    },
    addReplay: async (id) => {
      await listenRemovals.settle();
      return addMusicRelisten(id);
    },
  });

  // The tracking mutations hide an entry while its removal can be undone.
  const trackedEntry = $derived.by(() => entryTracking.shown(detail?.entry));
  // Shown as the server will leave it once the listens being removed are.
  const entry = $derived(
    trackedEntry ? listenRemovals.apply(trackedEntry) : null,
  );

  // Arrived from a scanned disc (MUS-70): offer to add it as owned, in its
  // format, unless the library already says how it's owned.
  const scannedFormat = $derived(
    scannedDiscFormat(page.url.searchParams.get("format")),
  );
  const scanOffer = $derived(
    page.url.searchParams.has("scanned") &&
      !!detail &&
      (!entry || entry.ownershipStatus === "NONE"),
  );
  const ownMut = createApiMutation(() => ({
    // One write either way, after any listen removal still pending, as every
    // other change to the album waits for.
    mutate: async () => {
      // An album being removed is claimed back, or added anew once gone.
      const kept = await entryTracking.keep();
      await listenRemovals.settle();
      const owned = {
        ownershipStatus: "PHYSICAL" as const,
        ownershipSource: scannedFormat,
      };
      return kept && entry
        ? updateMusicEntry(entry.id, owned)
        : upsertMusicEntry({
            source: "MUSICBRAINZ",
            sourceId: id,
            status: "TO_LISTEN",
            ...owned,
          });
    },
    invalidates: invalidate.libraryEntry(detailKey),
    onSuccess: () =>
      void goto(page.url.pathname, { replace: true, reset: false }),
    errorToast: true,
  }));

  // The services the user listens on first, each group in display order.
  const listenLinks = $derived.by(() => {
    const mine = new Set(auth.user?.listenServices ?? []);
    const links = (detail?.listenLinks ?? []).map((l) => ({
      service: l.service,
      url: l.url,
    }));
    return [
      ...links.filter((l) => mine.has(l.service)),
      ...links.filter((l) => !mine.has(l.service)),
    ];
  });

  // Front cover + any archived extras (back, booklet…), for one lightbox gallery.
  const galleryImages = $derived(
    detail
      ? buildGallery(
          detail.title,
          [
            { src: detail.coverUrl || null },
            ...extraCoverImages.map((image) => ({
              src: image.url,
              alt: `${detail.title} — ${image.type}`,
            })),
          ],
          false,
        )
      : [],
  );

  function openLightbox(url: string | null) {
    if (!url) return;
    lightboxIndex = galleryIndex(galleryImages, url);
    lightboxOpen = true;
  }

  const { addMut, patchMut, addReplayMut } = entryTracking;

  const releaseAlertsMut = createApiMutation(() => ({
    mutate: (enabled: boolean) =>
      updateMusicEntry(entry!.id, { releaseAlertsEnabled: enabled }),
    invalidates: invalidate.releaseReminder(detailKey),
    successToast: (_, enabled) =>
      enabled
        ? m.music_release_reminder_enabled_toast()
        : m.media_movie_reminder_disabled_toast(),
    errorToast: true,
  }));

  const saving = $derived(
    addMut.loading ||
      patchMut.loading ||
      addReplayMut.loading ||
      ownMut.loading ||
      listenRemovals.busy,
  );

  // Shown as clicked at once; the server's list takes over on the refetch.
  const starredNow = new SvelteMap<string, boolean>();
  const starMut = createApiMutation(() => ({
    mutate: (args: { recordingId: string; title: string; starred: boolean }) =>
      setMusicFavoriteTrack(
        entry!.id,
        args.recordingId,
        args.title,
        args.starred,
      ),
    onError: (_err: unknown, args: { recordingId: string }) =>
      starredNow.delete(args.recordingId),
    invalidates: invalidate.libraryEntry(detailKey),
    errorToast: true,
  }));
  function isStarred(recordingId: string): boolean {
    return (
      starredNow.get(recordingId) ??
      entry?.favoriteTrackIds.includes(recordingId) ??
      false
    );
  }
  function toggleStar(recordingId: string, title: string) {
    const starred = !isStarred(recordingId);
    starredNow.set(recordingId, starred);
    starMut.mutate({ recordingId, title, starred });
  }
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
    icon="music"
    backHref="/app/music" />
{/if}

{#if detail && !landing.held}
  <MusicPage
    {detail}
    {entry}
    {saving}
    {listenLinks}
    {wikipedia}
    {extraCoverImages}
    {creditsByRecording}
    {isStarred}
    onToggleStar={toggleStar}
    onAdd={() => addMut.mutate()}
    onPatch={(changes) => patchMut.mutate(changes)}
    onRemove={entryTracking.remove}
    onRelisten={() => addReplayMut.mutate(undefined)}
    onRemoveRelisten={(relistenId) =>
      trackedEntry && listenRemovals.removeRelisten(trackedEntry, relistenId)}
    onRemoveFirstListen={() =>
      trackedEntry && listenRemovals.removeFirstListen(trackedEntry)}
    onToggleAlerts={() => releaseAlertsMut.mutate(!entry?.releaseAlertsEnabled)}
    onShare={() => (sharing = true)}
    onEnlarge={openLightbox}
    scanned={scanOffer
      ? {
          format: scannedFormat && ownershipSourceLabel(scannedFormat),
          onAdd: () => ownMut.mutate(),
        }
      : null}>
    {#snippet discography()}
      {#if discographyQuery.data}
        <MusicDiscographySection
          discography={discographyQuery.data}
          {discographyKey}
          sourceId={id}
          entryStatus={entry?.status ?? null} />
      {/if}
    {/snippet}
  </MusicPage>
{:else if !error}
  <DetailHeroSkeleton
    backHref="/app/music"
    backLabel={m.common_Music()}
    cover
    square />
{/if}

{#if detail}
  {#if sharing && work}
    <ShareWorkModal {work} sendable={true} onclose={() => (sharing = false)} />
  {/if}

  {#if lightboxOpen && galleryImages.length > 0}
    <Lightbox
      images={galleryImages}
      bind:index={lightboxIndex}
      onClose={() => (lightboxOpen = false)} />
  {/if}
{/if}

<script lang="ts">
  import type { MusicEntryDto } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { buildGallery, galleryIndex } from "#lib/ui/gallery.js";
  import { scale, slide } from "svelte/transition";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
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
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import NoteField from "#lib/library/NoteField.svelte";
  import OwnershipField from "#lib/library/OwnershipField.svelte";
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import WorkFriendsStrip from "#lib/social/WorkFriendsStrip.svelte";
  import WorkSocialSection from "#lib/social/WorkSocialSection.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import DetailsCard from "#lib/work/DetailsCard.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import ServiceLinks from "#lib/work/ServiceLinks.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { useQueryClient } from "@tanstack/svelte-query";

  import { musicWork } from "#lib/chat/work-search.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import StatusCorrectionModal from "#lib/library/StatusCorrectionModal.svelte";
  import { getStatusCorrections } from "#lib/library/status-corrections.js";
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import MusicListens from "#lib/music/MusicListens.svelte";
  import TrackCredits from "#lib/music/TrackCredits.svelte";
  import { createListenRemovals } from "#lib/music/listen-removals.svelte.js";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";
  import WorkActionBar from "#lib/work/WorkActionBar.svelte";
  import WorkHero from "#lib/work/WorkHero.svelte";
  import WorkTrackingFold from "#lib/work/WorkTrackingFold.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";

  import {
    MUSIC_OWNERSHIP_SOURCES,
    MUSIC_OWNERSHIP_STATUS_OPTIONS,
    ownershipSourceLabel,
    scannedDiscFormat,
  } from "#lib/constants/ownership-sources.js";
  import {
    MUSIC_STATUS_SEG_ACTIVE as SEG_ACTIVE,
    MUSIC_STATUS_DESC as STATUS_DESC,
    MUSIC_STATUS_META as STATUS_META,
    MUSIC_STATUS_ORDER as STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { MONTH_YEAR_OPTIONS, formatDate, joinMeta } from "#lib/ui/format.js";

  // MusicBrainz is the only music source today; the web route carries just the id.
  const SOURCE = "musicbrainz";

  let compact = $state(false);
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
  // By recording: several tracks can stay open to compare them.
  const openCredits = new SvelteSet<string>();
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
  const reviewMeta = $derived(
    detail ? joinMeta(detail.artists.join(", "), detail.year) : "",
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

  // Precise release date, respecting the source's actual precision — a
  // year-only date must not be shown as if it were "1 janvier".
  const releaseDateLabel = $derived.by(() => {
    if (!detail?.releaseDate) return null;
    if (detail.releaseDatePrecision === "day") {
      return formatDate(detail.releaseDate);
    }
    if (detail.releaseDatePrecision === "month") {
      return formatDate(detail.releaseDate, MONTH_YEAR_OPTIONS);
    }
    return null;
  });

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

  const hasMeta = $derived(
    !!detail &&
      (detail.externalLinks.length > 0 ||
        detail.listenLinks.length > 0 ||
        !!detail.label ||
        !!detail.catalogNumber),
  );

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

  function formatTrackDuration(ms: number): string {
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  function formatTotalDuration(ms: number): string {
    const totalMinutes = Math.round(ms / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
  }

  const { addMut, patchMut, addReplayMut } = entryTracking;

  // Like a game still to come (MUS-34): a reminder in place of the listens.
  const upcoming = $derived(!!detail?.upcoming);
  // With no release summary on, the reminder would change nothing.
  const digestOff = $derived(releaseDigestOff());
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

  const reduced = prefersReducedMotion();
  let statusEditorOpen = $state(false);
  const statusCorrections = $derived(
    entry ? getStatusCorrections(STATUS_ORDER, entry.status) : [],
  );
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <div class="mx-auto max-w-4xl px-5 py-6 md:px-8">
    <Banner variant="error">{error}</Banner>
    <a href="/app/music" onclick={goBack} class="btn btn-ghost mt-4">
      ← {m.common_Music()}
    </a>
  </div>
{/if}

{#if detail}
  <WorkHero
    title={detail.title}
    backdropUrl={null}
    coverUrl={detail.coverUrl || null}
    square
    backHref="/app/music"
    backLabel={m.common_Music()}
    onEnlargeCover={() => openLightbox(detail?.coverUrl ?? null)}
    onCompactChange={(value) => (compact = value)}>
    {#snippet pills()}
      <span
        class="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">
        {detail.albumType ? albumTypeLabel(detail.albumType) : m.music_album()}
      </span>
      {#if upcoming}
        <span
          class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
          <Icon name="calendar" class="h-3.5 w-3.5" />{m.media_upcoming()}
        </span>
      {:else if entry}
        <TrackingStatusBadge domain="MUSIC" status={entry.status} onImage />
      {/if}
    {/snippet}
    {#if detail.artistRefs.length > 0}
      <p class="font-display mt-1.5 font-semibold text-white/90">
        <CreatorNames refs={detail.artistRefs} />
      </p>
    {:else if detail.artists.length > 0}
      <p class="font-display mt-1.5 font-semibold text-white/90">
        {detail.artists.join(", ")}
      </p>
    {/if}
    {#if detail.disambiguation}
      <p class="mt-0.5 text-sm text-white/70 italic">
        {detail.disambiguation}
      </p>
    {/if}
    <p class="timecode mt-1.5 text-sm text-white/80">
      {#if releaseDateLabel}
        {releaseDateLabel}
      {:else if detail.year}
        {detail.year}
      {/if}
      {#if detail.genres.length > 0}
        {#if releaseDateLabel || detail.year}·{/if}
        {detail.genres.slice(0, 3).join(", ")}
      {/if}
    </p>
    {#if entry && !upcoming}
      <div class="mt-2.5 flex flex-wrap gap-1.5">
        <MyRatingBadge
          targetType="MUSIC"
          targetId={entry.album.id}
          workTitle={detail.title}
          workMeta={reviewMeta}
          workImageUrl={detail.coverUrl}
          overlay />
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <FriendsRatingChip
            targetType="MUSIC"
            targetId={detail.commentTargetId}
            overlay />
        {/if}
      </div>
    {/if}
  </WorkHero>

  <WorkActionBar
    tracked={!!entry}
    status={entry ? STATUS_META[entry.status].label : undefined}
    statusTone={entry?.status === "DROPPED"
      ? "danger"
      : entry?.status === "LISTENED"
        ? "success"
        : "accent"}
    {compact}
    title={detail.title}
    {saving}
    favorite={entry?.favorite}
    listTarget={entry ? { type: "MUSIC", id: entry.album.id } : undefined}
    actions={!entry || upcoming
      ? []
      : [
          ...(statusCorrections.length > 0
            ? [
                {
                  label: m.tracking_correct_status(),
                  icon: "edit" as const,
                  onSelect: () => (statusEditorOpen = true),
                },
              ]
            : []),
        ]}
    onAdd={() => addMut.mutate()}
    onToggleFavorite={() =>
      entry && patchMut.mutate({ favorite: !entry.favorite })}
    onShare={() => (sharing = true)}
    onRemove={entryTracking.remove}>
    {#snippet socialActions()}
      {#if appConfig.socialEnabled && detail.commentTargetId}
        <CommentsPanel
          targetType="MUSIC"
          targetId={detail.commentTargetId}
          title={detail.title}
          canParticipate={!!entry}
          compact />
      {/if}
    {/snippet}
  </WorkActionBar>

  {#if scanOffer}
    <div class="mx-auto max-w-5xl px-5 pt-4 md:px-8">
      <div
        class="card flex flex-wrap items-center justify-between gap-3 p-4"
        role="region"
        aria-label={m.music_scanned_title()}>
        <div>
          <p class="font-semibold">{m.music_scanned_title()}</p>
          <p class="text-dim text-sm">
            {scannedFormat
              ? m.music_scanned_detail({
                  format: ownershipSourceLabel(scannedFormat),
                })
              : m.music_scanned_detail_plain()}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          disabled={saving}
          onclick={() => ownMut.mutate()}>
          {m.music_scanned_add()}
        </button>
      </div>
    </div>
  {/if}

  <!-- Desktop: the work's details in a column beside the page, as before;
       a phone gets them right after "My tracking". -->
  <div
    class="mx-auto max-w-5xl px-5 pb-6 md:grid md:grid-cols-[minmax(0,1fr)_17rem] md:items-start md:gap-x-10 md:px-8 md:pb-10">
    <div class="min-w-0">
      {#if appConfig.socialEnabled && detail.commentTargetId}
        <WorkFriendsStrip
          domain="MUSIC"
          targetType="MUSIC"
          targetId={detail.commentTargetId}
          revision={entry?.status ?? ""} />
      {/if}

      {#if entry && upcoming}
        <div class="mt-6 max-w-xl">
          {@render releaseReminder(entry)}
        </div>
      {:else if entry}
        <div class="mt-6 max-w-xl">
          <MusicListens
            {entry}
            {saving}
            onListened={() => patchMut.mutate({ status: "LISTENED" })}
            onListening={() => patchMut.mutate({ status: "LISTENING" })}
            onRelisten={() => addReplayMut.mutate()}
            onRemoveRelisten={(relistenId) =>
              trackedEntry &&
              listenRemovals.removeRelisten(trackedEntry, relistenId)}
            onRemoveFirstListen={() =>
              trackedEntry && listenRemovals.removeFirstListen(trackedEntry)} />
        </div>
      {/if}

      {#if wikipedia}
        <div class="mt-6 max-w-2xl" lang={wikipedia.lang}>
          <ClampedText
            text={wikipedia.text}
            lines={layout.compact ? 3 : 6}
            class="text-dim" />
          <p class="text-dim mt-2 text-xs">
            <a
              href={wikipedia.url}
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
              {m.music_wikipedia_article()}
            </a>
            ·
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer license"
              class="underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
              CC BY-SA 4.0
            </a>
          </p>
        </div>
      {/if}

      {#if detail.tracks.length > 0}
        <div class="mt-8">
          <div class="mb-3 flex items-baseline justify-between">
            <h2 class="font-display text-lg font-bold">{m.music_tracks()}</h2>
            {#if detail.totalDurationMs !== null}
              <span class="timecode text-xs">
                {formatTotalDuration(detail.totalDurationMs)}
              </span>
            {/if}
          </div>
          <ol class="card divide-border divide-y">
            {#each detail.tracks as track (track.position)}
              {@const credits = track.recordingId
                ? creditsByRecording.get(track.recordingId)
                : undefined}
              {@const creditsOpen =
                !!track.recordingId && openCredits.has(track.recordingId)}
              <li class="text-sm">
                <div class="flex items-center gap-3 px-4 py-2.5">
                  <span class="timecode text-dim w-6 shrink-0 text-right">
                    {track.position}
                  </span>
                  <span class="min-w-0 flex-1 truncate">{track.title}</span>
                  {#if track.durationMs !== null}
                    <span class="timecode shrink-0 text-xs">
                      {formatTrackDuration(track.durationMs)}
                    </span>
                  {/if}
                  {#if entry && track.recordingId}
                    {@const recordingId = track.recordingId}
                    {@const starred = isStarred(recordingId)}
                    <button
                      type="button"
                      class="btn-icon -my-1 shrink-0 transition-colors {starred
                        ? 'text-accent'
                        : 'text-dim hover:text-fg'}"
                      aria-pressed={starred}
                      aria-label={m.music_star_track({ title: track.title })}
                      onclick={() => toggleStar(recordingId, track.title)}>
                      {#key starred}
                        <span
                          class="grid place-items-center"
                          in:scale={{
                            duration: reduced ? 0 : 200,
                            start: 0.5,
                          }}>
                          <Icon
                            name="star"
                            class="h-4 w-4 {starred ? 'fill-accent' : ''}" />
                        </span>
                      {/key}
                    </button>
                  {/if}
                  {#if credits && track.recordingId}
                    {@const recordingId = track.recordingId}
                    <button
                      type="button"
                      class="btn-icon -my-1 shrink-0 transition-colors {creditsOpen
                        ? 'text-accent'
                        : 'text-dim hover:text-fg'}"
                      aria-expanded={creditsOpen}
                      aria-label={m.music_track_credits({ title: track.title })}
                      onclick={() =>
                        openCredits.has(recordingId)
                          ? openCredits.delete(recordingId)
                          : openCredits.add(recordingId)}>
                      <Icon
                        name="chevron-down"
                        class="h-4 w-4 transition-transform {creditsOpen
                          ? 'rotate-180'
                          : ''}" />
                    </button>
                  {/if}
                </div>
                {#if credits && creditsOpen}
                  <div
                    class="pr-4 pb-4 pl-4 sm:pl-13"
                    transition:slide={{ duration: reduced ? 0 : 200 }}>
                    <TrackCredits {credits} />
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
        </div>
      {/if}

      {#if entry}
        <WorkTrackingFold summary={m.media_tracking_summary()}>
          <OwnershipField
            status={entry.ownershipStatus}
            source={entry.ownershipSource}
            statusOptions={MUSIC_OWNERSHIP_STATUS_OPTIONS}
            sourceOptionsByStatus={MUSIC_OWNERSHIP_SOURCES}
            loan={entry}
            onLoanChange={(patch) => patchMut.mutate(patch)}
            onChange={(status, source) =>
              patchMut.mutate({
                ownershipStatus: status as typeof entry.ownershipStatus,
                ownershipSource: source,
              })} />
          <NoteField
            value={entry.notes}
            placeholder={m.music_note_placeholder()}
            onChange={(v) => patchMut.mutate({ notes: v })} />
        </WorkTrackingFold>
      {/if}

      {#if hasMeta}
        <div class="mt-8 md:hidden">
          {@render detailsPanel()}
        </div>
      {/if}

      {#if extraCoverImages.length > 0}
        <div class="mt-8">
          <h2 class="font-display mb-3 text-lg font-bold">
            {m.music_artwork()}
          </h2>
          <div class="flex flex-wrap gap-3">
            {#each extraCoverImages as img (img.url)}
              <button
                type="button"
                class="border-border hover:border-accent w-20 shrink-0 overflow-hidden rounded-lg border shadow-sm transition-colors"
                aria-label={m.music_enlarge_artwork({ type: img.type })}
                onclick={() => openLightbox(img.url)}>
                <Poster
                  src={img.url}
                  title={`${detail.title} — ${img.type}`}
                  alt=""
                  square />
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if discographyQuery.data}
        <MusicDiscographySection
          discography={discographyQuery.data}
          {discographyKey}
          sourceId={id}
          entryStatus={entry?.status ?? null} />
      {/if}

      <WorkSocialSection
        targetType="MUSIC"
        reviewTargetId={entry && !upcoming ? entry.album.id : null}
        commentTargetId={detail.commentTargetId}
        title={detail.title}
        meta={reviewMeta}
        imageUrl={detail.coverUrl}
        canParticipate={!!entry}
        finished={entry?.status === "LISTENED"} />
    </div>
    {#if hasMeta}
      <aside class="hidden md:sticky md:top-20 md:mt-6 md:block">
        {@render detailsPanel()}
      </aside>
    {/if}
  </div>

  {#snippet bellButton(entry: MusicEntryDto)}
    <button
      type="button"
      class="grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-50 {entry.releaseAlertsEnabled
        ? 'bg-accent text-accent-fg'
        : 'border-border text-dim hover:text-fg border'}"
      disabled={saving || releaseAlertsMut.loading || digestOff}
      aria-pressed={entry.releaseAlertsEnabled}
      aria-label={entry.releaseAlertsEnabled
        ? m.media_movie_reminder_cancel()
        : m.media_movie_reminder_enable()}
      title={digestOff
        ? undefined
        : entry.releaseAlertsEnabled
          ? m.media_movie_reminder_cancel()
          : m.media_movie_reminder_enable()}
      onclick={() => releaseAlertsMut.mutate(!entry.releaseAlertsEnabled)}>
      {#key entry.releaseAlertsEnabled}
        <span
          class="grid place-items-center"
          in:scale={{ duration: reduced ? 0 : 200, start: 0.5 }}>
          <Icon
            name={entry.releaseAlertsEnabled ? "bell" : "bell-off"}
            class="h-5 w-5" />
        </span>
      {/key}
    </button>
  {/snippet}

  {#snippet releaseReminder(entry: MusicEntryDto)}
    <div class="flex flex-col gap-3">
      <div class="flex items-center gap-3">
        {#if digestOff}
          <Tooltip
            text={m.release_alerts_channels_off()}
            class="inline-flex shrink-0">
            {@render bellButton(entry)}
          </Tooltip>
        {:else}
          {@render bellButton(entry)}
        {/if}
        <div class="min-w-0 text-sm">
          <p class={digestOff ? "text-dim" : ""}>
            {entry.releaseAlertsEnabled
              ? m.media_movie_reminder_active()
              : m.media_movie_reminder_enable()}
          </p>
          <!-- Dated to a year only: no day to go off on until MusicBrainz narrows it. -->
          {#if entry.releaseAlertsEnabled && detail?.releaseDatePrecision === "year"}
            <p class="text-dim text-xs">
              {m.game_release_reminder_vague_hint()}
            </p>
          {/if}
        </div>
      </div>
      <p class="text-dim text-xs">{m.music_upcoming_tracking_hint()}</p>
    </div>
  {/snippet}

  {#snippet detailsPanel()}
    <DetailsCard>
      {#if detail && detail.label}
        <div>
          <dt class="timecode text-xs">{m.music_label()}</dt>
          <dd class="mt-0.5 text-sm">{detail.label}</dd>
        </div>
      {/if}
      {#if detail && detail.catalogNumber}
        <div>
          <dt class="timecode text-xs">{m.music_catalog_number()}</dt>
          <dd class="mt-0.5 text-sm">{detail.catalogNumber}</dd>
        </div>
      {/if}
      {#if listenLinks.length > 0}
        <div>
          <dt class="timecode text-xs">
            {m.music_listen_on()}
          </dt>
          <dd class="mt-1.5"><ServiceLinks links={listenLinks} /></dd>
        </div>
      {/if}
      {#if detail && detail.externalLinks.length > 0}
        <div>
          <dt class="timecode text-xs">{m.common_links()}</dt>
          <dd class="mt-1.5 flex flex-wrap gap-2">
            {#each detail.externalLinks as link (link.url)}
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                class="border-border text-dim hover:border-accent hover:text-accent rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors">
                {link.label} ↗
              </a>
            {/each}
          </dd>
        </div>
      {/if}
    </DetailsCard>
  {/snippet}

  {#if sharing && work}
    <ShareWorkModal {work} sendable={true} onclose={() => (sharing = false)} />
  {/if}

  {#if statusEditorOpen && entry}
    <StatusCorrectionModal
      onclose={() => (statusEditorOpen = false)}
      statuses={statusCorrections}
      current={entry.status}
      disabled={saving}
      meta={STATUS_META}
      desc={STATUS_DESC}
      activeClass={SEG_ACTIVE}
      onSelect={(status) => {
        statusEditorOpen = false;
        patchMut.mutate({ status });
      }} />
  {/if}

  {#if lightboxOpen && galleryImages.length > 0}
    <Lightbox
      images={galleryImages}
      bind:index={lightboxIndex}
      onClose={() => (lightboxOpen = false)} />
  {/if}
{:else if !error}
  <DetailHeroSkeleton />
{/if}

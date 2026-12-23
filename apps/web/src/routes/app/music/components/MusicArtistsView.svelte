<script lang="ts">
  import type {
    LibraryArtistDto,
    MusicDiscographyAlbumDto,
  } from "#lib/api/generated/contracts.js";
  import { getLibraryArtists, upsertMusicEntry } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { creatorHref } from "#lib/creators/creator-href.js";
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ArtistTile from "./ArtistTile.svelte";
  import type { Snippet } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  // The music library by artist (MUS-32), on the sagas view's model: how far
  // the listener is through each artist's studio albums.
  let { modeSwitch }: { modeSwitch: Snippet } = $props();

  // A long discography draws one bar rather than a segment per album.
  const MAX_SEGMENTS = 24;
  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
  // On a phone the V2's search hides behind a magnifier, as in the other views.
  let searchOpen = $state(false);
  const ms = (duration: number) => (reduced ? 0 : duration);

  const artistsKey = keys.library.musicArtists();
  const artistsQuery = createApiQuery(() => ({
    key: artistsKey,
    fetch: () => getLibraryArtists(),
  }));

  // "beyonce" finds Beyoncé, "malmo" Malmø: the letters NFD can't split
  // (ø, ł, ß…) are spelled out by hand. Only Latin accents go: a kana's
  // voicing mark or an Indic vowel sign makes another name.
  const UNSPLIT: Record<string, string> = {
    ø: "o",
    ł: "l",
    đ: "d",
    ð: "d",
    þ: "th",
    æ: "ae",
    œ: "oe",
    ß: "ss",
    ı: "i",
  };
  const fold = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[øłđðþæœßı]/g, (c) => UNSPLIT[c])
      .trim();

  let query = $state("");
  let searchInput = $state<HTMLInputElement | null>(null);

  // The "/" the field advertises, as in the albums' and the sagas' views.
  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [role=dialog]")) return;
    if (e.key === "/" && !layout.compact && searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  }
  const artists = $derived(
    (artistsQuery.data?.artists ?? []).filter((artist) =>
      fold(artist.name).includes(fold(query)),
    ),
  );
  const inProgress = $derived(
    artists.filter((a) => a.studio && a.studio.listened < a.studio.total),
  );
  const upToDate = $derived(
    artists.filter(
      (a) =>
        a.studio && a.studio.total > 0 && a.studio.listened === a.studio.total,
    ),
  );
  const others = $derived(
    artists.filter((a) => !a.studio || a.studio.total === 0),
  );
  const total = $derived(artistsQuery.data?.artists.length ?? 0);

  const addMut = createApiMutation(() => ({
    mutate: (album: MusicDiscographyAlbumDto) =>
      upsertMusicEntry({
        source: "MUSICBRAINZ",
        sourceId: album.sourceId,
        status: "TO_LISTEN",
      }),
    invalidates: invalidate.libraryEntry(artistsKey),
    errorToast: true,
  }));
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet bar(artist: LibraryArtistDto)}
  {@const studio = artist.studio!}
  {#if studio.total <= MAX_SEGMENTS}
    <div class="flex max-w-xl gap-0.5" aria-hidden="true">
      {#each { length: studio.total } as _, i (i)}
        <span
          class="h-2 flex-1 rounded-sm {i < studio.listened
            ? 'bg-success'
            : i === studio.listened && studio.listening
              ? 'bg-accent'
              : 'bg-surface-2'}"></span>
      {/each}
    </div>
  {:else}
    <div class="bg-surface-2 h-2 max-w-xl rounded-sm" aria-hidden="true">
      <div
        class="bg-success h-2 rounded-sm"
        style:width={`${(studio.listened / studio.total) * 100}%`}>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet row(artist: LibraryArtistDto)}
  {@const studio = artist.studio!}
  {@const href = creatorHref({ source: "musicbrainz", id: artist.id })}
  <div
    role="listitem"
    class="group hover:bg-surface-2/60 relative grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 px-4 py-4 transition-colors sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:gap-5 sm:px-5">
    <div class="relative h-14" aria-hidden="true">
      {#each artist.coverUrls as cover, i (i)}
        <div
          class="absolute top-0 w-12 shadow-lg"
          style:left={`${i * 0.9}rem`}
          style:z-index={10 - i}>
          <Poster
            src={cover}
            title={artist.name}
            alt=""
            caption={false}
            square />
        </div>
      {/each}
    </div>
    <div class="flex min-w-0 flex-col gap-2">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <!-- Stretched over the row: the row leads to the artist's page. -->
        <a
          {href}
          class="font-display focus-visible:after:outline-accent truncate text-lg font-bold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2">
          {artist.name}
        </a>
        <span class="timecode text-dim text-xs">
          {m.music_artists_in_library({ count: artist.inLibrary })}
        </span>
      </p>
      {@render bar(artist)}
      {#if studio.listening}
        <p class="text-dim truncate text-sm">
          {m.music_artists_listening({ title: studio.listening.title })}
          {#if studio.listening.year}
            <span class="timecode text-xs">· {studio.listening.year}</span>
          {/if}
        </p>
      {:else if studio.next}
        <p class="text-dim truncate text-sm">
          {m.media_sagas_next({ title: studio.next.title })}
          {#if studio.next.year}
            <span class="timecode text-xs">· {studio.next.year}</span>
          {/if}
        </p>
      {/if}
    </div>
    <div
      class="relative z-10 col-span-2 flex items-center justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end">
      <span
        class="font-mono text-xl font-bold tabular-nums {studio.listened ===
        studio.total
          ? 'text-success'
          : ''}">
        {studio.listened}<span class="text-dim">/{studio.total}</span>
      </span>
      {#if studio.listening}
        <TrackingStatusBadge domain="MUSIC" status="LISTENING" />
      {:else if studio.next?.status}
        <TrackingStatusBadge domain="MUSIC" status={studio.next.status} />
      {:else if studio.next}
        {@const next = studio.next}
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          aria-label={m.music_discography_add_label({ title: next.title })}
          disabled={addMut.loading &&
            addMut.variables?.sourceId === next.sourceId}
          onclick={() => addMut.mutate(next)}>
          <Icon name="plus" class="h-3.5 w-3.5" />
          {m.music_status_to_listen()}
        </button>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet tiles(label: string, list: LibraryArtistDto[])}
  <ul
    aria-label={label}
    class="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:gap-x-6 lg:grid-cols-6">
    {#each list as artist (artist.id)}
      <ArtistTile
        {artist}
        adding={addMut.loading &&
          addMut.variables?.sourceId === artist.studio?.next?.sourceId}
        onAdd={(album) => addMut.mutate(album)} />
    {/each}
  </ul>
{/snippet}

{#snippet searchField()}
  <LibrarySearchField
    bind:input={searchInput}
    value={query}
    oninput={(value) => (query = value)} />
{/snippet}

{#snippet pageActionsV2()}
  {#if layout.compact}
    <button
      type="button"
      class="btn-icon h-11 w-11 {searchOpen ? 'text-accent' : ''}"
      aria-label={m.library_filter_placeholder()}
      aria-pressed={searchOpen}
      onclick={() => {
        searchOpen = !searchOpen;
        query = "";
      }}>
      <Icon name="search" class="h-5.5 w-5.5" />
    </button>
  {:else}
    <!-- Clear of the floating bell until the margins are wide enough. -->
    <div class="-mt-1.5 flex min-w-44 flex-1 justify-end max-2xl:mr-10">
      {@render searchField()}
    </div>
  {/if}
{/snippet}

{#snippet section(heading: string, hint: string, list: LibraryArtistDto[])}
  {#if list.length > 0}
    <section
      class="flex flex-col gap-3"
      in:fly={{ y: 10, duration: ms(260), easing: cubicOut }}>
      <div class="flex items-baseline gap-3">
        <h2 class="font-display text-xl font-bold whitespace-nowrap">
          {heading}
        </h2>
        <span class="timecode hidden text-xs sm:inline">{hint}</span>
      </div>
      {#if v2}
        {@render tiles(heading, list)}
      {:else}
        <div
          role="list"
          aria-label={heading}
          class="card divide-border divide-y">
          {#each list as artist (artist.id)}
            {@render row(artist)}
          {/each}
        </div>
      {/if}
    </section>
  {/if}
{/snippet}

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon="music"
    title={m.common_Music()}
    subtitle={artistsQuery.data
      ? total === 1
        ? m.music_artists_count_one({ count: total })
        : m.music_artists_count_many({ count: total })
      : undefined}
    beside={v2 ? modeSwitch : undefined}
    actions={v2 ? pageActionsV2 : modeSwitch}
    class="mb-4 md:mb-6" />

  {#if artistsQuery.error}
    <Banner variant="error">{artistsQuery.error}</Banner>
  {:else if !artistsQuery.data}
    <div class="card h-40 animate-pulse" aria-hidden="true"></div>
  {:else if total === 0}
    <EmptyState padding="py-12">
      <p>{m.music_artists_empty()}</p>
    </EmptyState>
  {:else}
    {#if !v2 || (layout.compact && searchOpen)}
      <div class="mb-5 flex max-w-sm">{@render searchField()}</div>
    {/if}
    {#if !artistsQuery.data.catalog}
      <p class="text-dim mb-5 text-sm">{m.music_artists_no_catalog()}</p>
    {/if}
    <div class="flex flex-col gap-8">
      {@render section(
        m.media_sagas_in_progress(),
        m.music_artists_in_progress_hint(),
        inProgress,
      )}
      {@render section(
        m.music_artists_up_to_date(),
        m.music_artists_up_to_date_hint(),
        upToDate,
      )}
      {#if others.length > 0}
        <section class="flex flex-col gap-3">
          <div class="flex items-baseline gap-3">
            <h2 class="font-display text-xl font-bold whitespace-nowrap">
              {m.music_artists_others()}
            </h2>
            {#if artistsQuery.data.catalog}
              <span class="timecode hidden text-xs sm:inline">
                {m.music_artists_others_hint()}
              </span>
            {/if}
          </div>
          {#if v2}
            {@render tiles(m.music_artists_others(), others)}
          {:else}
            <ul class="flex flex-wrap gap-2">
              {#each others as artist (artist.id)}
                <li>
                  <a
                    href={creatorHref({ source: "musicbrainz", id: artist.id })}
                    class="chip">
                    {artist.name}
                    <span class="text-dim">· {artist.inLibrary}</span>
                  </a>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
      {#if inProgress.length + upToDate.length + others.length === 0}
        <EmptyState padding="py-12">
          <p>{m.creator_no_match()}</p>
        </EmptyState>
      {/if}
    </div>
  {/if}
</div>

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
  import { m } from "#lib/paraglide/messages.js";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import ArtistTile from "./ArtistTile.svelte";
  import type { Snippet } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  // The music library by artist (MUS-32), on the sagas view's model: how far
  // the listener is through each artist's studio albums.
  let { modeSwitch }: { modeSwitch: Snippet } = $props();

  const reduced = prefersReducedMotion();

  // On a phone the search hides behind a magnifier, as in the other views.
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

{#snippet pageActions()}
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

      {@render tiles(heading, list)}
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
    beside={modeSwitch}
    actions={pageActions}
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
    {#if layout.compact && searchOpen}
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

          {@render tiles(m.music_artists_others(), others)}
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

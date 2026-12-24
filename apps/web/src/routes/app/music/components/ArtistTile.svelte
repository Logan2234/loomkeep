<script lang="ts">
  // An artist in the V2's grid: a round picture, since it stands for a person
  // and not a record, ringed by how much of the discography was heard.
  import type {
    LibraryArtistDto,
    MusicDiscographyAlbumDto,
  } from "#lib/api/generated/contracts.js";
  import { creatorHref } from "#lib/creators/creator-href.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";

  let {
    artist,
    adding,
    onAdd,
  }: {
    artist: LibraryArtistDto;
    adding: boolean;
    onAdd: (album: MusicDiscographyAlbumDto) => void;
  } = $props();

  // Unknown without the local catalog, and empty for a guest or a compiler.
  const studio = $derived(
    artist.studio && artist.studio.total > 0 ? artist.studio : null,
  );
  const next = $derived(studio?.next ?? null);
  const share = $derived(studio ? studio.listened / studio.total : 0);
  const albums = $derived(
    studio
      ? studio.listened > 1
        ? m.music_artist_progress_many({
            listened: studio.listened,
            total: studio.total,
          })
        : m.music_artist_progress_one({
            listened: studio.listened,
            total: studio.total,
          })
      : artist.inLibrary === 1
        ? m.music_library_count_one({ count: artist.inLibrary })
        : m.music_library_count_many({ count: artist.inLibrary }),
  );
</script>

<li class="group relative flex min-w-0 flex-col items-center text-center">
  <div class="relative w-full max-w-36">
    <div class="overflow-hidden rounded-full p-1.75">
      <div class="overflow-hidden rounded-full">
        <Poster
          src={artist.coverUrls[0]}
          title={artist.name}
          alt=""
          caption={false}
          square
          class="transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />
      </div>
    </div>
    {#if studio}
      <svg
        viewBox="0 0 100 100"
        class="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        fill="none"
        stroke-width="2.5"
        stroke-linecap="round"
        aria-hidden="true">
        <circle cx="50" cy="50" r="48.5" class="stroke-surface-2" />
        {#if share > 0}
          <circle
            cx="50"
            cy="50"
            r="48.5"
            pathLength="100"
            stroke-dasharray="{share * 100} 100"
            class={share === 1 ? "stroke-success" : "stroke-btn"} />
        {/if}
      </svg>
    {/if}
  </div>
  <!-- Stretched over the tile: it leads to the artist's page. -->
  <a
    href={creatorHref({ source: "musicbrainz", id: artist.id })}
    class="focus-visible:after:outline-accent mt-2.5 line-clamp-2 max-w-full text-sm leading-snug font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4">
    {artist.name}
  </a>
  <p class="text-dim max-w-full truncate text-xs">{albums}</p>
  {#if studio?.listening}
    <p class="text-dim max-w-full truncate text-xs">
      {m.music_artists_listening({ title: studio.listening.title })}
    </p>
  {:else if next}
    <p class="text-dim max-w-full truncate text-xs">
      {m.media_sagas_next({ title: next.title })}
    </p>
  {/if}
  {#if next && !next.status && !studio?.listening}
    <button
      type="button"
      class="btn btn-ghost relative z-10 mt-2 min-h-8 px-3 text-xs"
      aria-label={m.music_discography_add_label({ title: next.title })}
      disabled={adding}
      onclick={() => onAdd(next)}>
      <Icon name="plus" class="h-3.5 w-3.5" />
      {m.music_status_to_listen()}
    </button>
  {/if}
</li>

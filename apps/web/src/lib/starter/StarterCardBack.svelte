<script lang="ts">
  import { getBookDetail } from "#lib/api/books.js";
  import { getMediaDetail } from "#lib/api/catalog.js";
  import { getGameDetail } from "#lib/api/games.js";
  import { getMusicDetail } from "#lib/api/music.js";
  import { getPodcastDetail } from "#lib/api/podcasts.js";
  import type { StarterCardDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatRuntimeTimecode } from "#lib/ui/format.js";
  import type { MediaType } from "@loomkeep/shared/enums";
  import { kindLabel } from "./starter-deck";

  let { work }: { work: StarterCardDto } = $props();

  // Slow enough to read along: about a line every two seconds.
  const ROLL_MS_PER_PX = 85;
  let hidden = $state(0);

  function measure(box: HTMLElement) {
    const update = () => {
      const text = box.firstElementChild as HTMLElement | null;
      hidden = Math.max(0, (text?.offsetHeight ?? 0) - box.clientHeight);
    };
    const observer = new ResizeObserver(update);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return { destroy: () => observer.disconnect() };
  }

  // The detail pages' own queries: flipping warms the work's page.
  const game = createApiQuery(() => ({
    key: keys.games.detail("igdb", work.sourceId),
    fetch: () => getGameDetail("igdb", work.sourceId),
    enabled: work.kind === "GAME",
  }));
  const book = createApiQuery(() => ({
    key: keys.books.detail("open_library", work.sourceId),
    fetch: () => getBookDetail("open_library", work.sourceId),
    enabled: work.kind === "BOOK",
  }));
  const album = createApiQuery(() => ({
    key: keys.music.detail("musicbrainz", work.sourceId),
    fetch: () => getMusicDetail("musicbrainz", work.sourceId),
    enabled: work.kind === "ALBUM",
  }));
  const podcast = createApiQuery(() => ({
    key: keys.podcasts.detail("podcast_index", work.sourceId),
    fetch: () => getPodcastDetail("podcast_index", work.sourceId),
    enabled: work.kind === "PODCAST",
  }));
  const isMedia = $derived(
    work.kind === "MOVIE" || work.kind === "SERIES" || work.kind === "ANIME",
  );
  const media = createApiQuery(() => ({
    key: keys.media.detail(work.kind, work.sourceId),
    fetch: () => getMediaDetail(work.kind as MediaType, work.sourceId),
    enabled: isMedia,
  }));

  const query = $derived(
    work.kind === "GAME"
      ? game
      : work.kind === "BOOK"
        ? book
        : work.kind === "ALBUM"
          ? album
          : work.kind === "PODCAST"
            ? podcast
            : media,
  );
  const back = $derived.by(() => {
    if (game.data && work.kind === "GAME") {
      return {
        overview: game.data.overview,
        genres: game.data.genres,
        extra: game.data.developers[0] ?? null,
      };
    }
    if (book.data && work.kind === "BOOK") {
      return {
        overview: book.data.overview,
        genres: book.data.genres,
        extra: book.data.pageCount
          ? m.starter_pages({ count: book.data.pageCount })
          : null,
      };
    }
    // An album has no synopsis: its track list reads in its place.
    if (album.data && work.kind === "ALBUM") {
      return {
        overview: album.data.tracks.map((track) => track.title).join(" · "),
        genres: album.data.genres,
        extra: album.data.tracks.length
          ? m.starter_tracks({ count: album.data.tracks.length })
          : null,
      };
    }
    if (podcast.data && work.kind === "PODCAST") {
      return {
        overview: podcast.data.overview,
        genres: podcast.data.genres,
        extra: null,
      };
    }
    if (media.data && isMedia) {
      return {
        overview: media.data.overview,
        genres: media.data.genres,
        extra: media.data.runtimeMin
          ? formatRuntimeTimecode(media.data.runtimeMin)
          : null,
      };
    }
    return null;
  });
</script>

<div class="back flex h-full flex-col gap-2.5 p-4 text-left sm:p-5">
  <div>
    <span class="text-dim text-sm font-normal tracking-normal normal-case">
      {kindLabel(work.kind)}
      {#if work.year}· {work.year}{/if}
      {#if back?.extra}· {back.extra}{/if}
    </span>
    <p class="font-display mt-1 text-lg leading-tight font-extrabold">
      {work.title}
    </p>
    {#if work.creator}
      <p class="text-dim text-sm">{work.creator}</p>
    {/if}
  </div>

  {#if back}
    {#if back.genres.length}
      <div class="flex flex-wrap gap-1.5">
        {#each back.genres.slice(0, 3) as genre (genre)}
          <span
            class="bg-surface-2 rounded-[7px] px-2 py-0.5 text-[0.8125rem] whitespace-nowrap">
            {genre}
          </span>
        {/each}
      </div>
    {/if}
    <!-- As much of the synopsis as the card holds, fading out at its foot;
         under the mouse, the rest rolls up like a teleprompter. -->
    <div
      class="overview text-dim min-h-0 flex-1 overflow-hidden text-sm leading-relaxed"
      class:cut={hidden > 0}
      style:--hidden={`${hidden}px`}
      style:--roll={`${Math.round(hidden * ROLL_MS_PER_PX)}ms`}
      use:measure>
      <p>{back.overview || m.starter_no_overview()}</p>
    </div>
  {:else if query.error}
    <p class="text-dim text-sm">{m.starter_no_overview()}</p>
  {:else}
    <div class="flex flex-col gap-2" aria-busy="true">
      {#each [100, 92, 96, 70] as width, i (i)}
        <span
          class="bg-surface-2 h-3 animate-pulse rounded"
          style:width={`${width}%`}></span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .overview.cut {
    mask-image: linear-gradient(#000 75%, transparent);
  }

  .overview p {
    transition: translate 400ms ease-out;
  }

  /* A beat to start reading, then the hidden part rolls into view. */
  .back:hover .overview.cut p {
    translate: 0 calc(var(--hidden) * -1 - 1.5rem);
    transition: translate var(--roll) linear 800ms;
  }

  .back:hover .overview.cut {
    mask-image: linear-gradient(transparent, #000 12%, #000 82%, transparent);
  }

  @media (prefers-reduced-motion: reduce) {
    .back:hover .overview.cut p {
      translate: none;
    }
  }
</style>

<script lang="ts">
  import { getBookDetail } from "#lib/api/books.js";
  import { getMediaDetail } from "#lib/api/catalog.js";
  import { getGameDetail } from "#lib/api/games.js";
  import type { StarterCardDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatRuntimeTimecode } from "#lib/ui/format.js";
  import type { MediaType } from "@loomkeep/shared/enums";
  import { kindLabel } from "./starter-deck";

  let { work }: { work: StarterCardDto } = $props();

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
  const media = createApiQuery(() => ({
    key: keys.media.detail(work.kind, work.sourceId),
    fetch: () => getMediaDetail(work.kind as MediaType, work.sourceId),
    enabled: work.kind !== "GAME" && work.kind !== "BOOK",
  }));

  const query = $derived(
    work.kind === "GAME" ? game : work.kind === "BOOK" ? book : media,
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
    if (media.data && work.kind !== "GAME" && work.kind !== "BOOK") {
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

<div class="flex h-full flex-col gap-2.5 p-4 text-left sm:p-5">
  <div>
    <span class="text-dim text-[0.65rem] font-bold tracking-wider uppercase">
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
            class="bg-surface-2 rounded-full px-2 py-0.5 text-[0.7rem] whitespace-nowrap">
            {genre}
          </span>
        {/each}
      </div>
    {/if}
    <!-- As much of the synopsis as the card holds, fading out at its foot. -->
    <p
      class="text-dim min-h-0 flex-1 overflow-hidden mask-b-from-75% text-sm leading-relaxed">
      {back.overview || m.starter_no_overview()}
    </p>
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

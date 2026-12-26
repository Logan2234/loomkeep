<script lang="ts" module>
  /** What a V1 card says of a result, beyond its tile. */
  export interface SearchCardText {
    /** Under the title: "Frank Herbert · 1965". */
    line: string;
    /** Below it, in amber: what the search matched. */
    notes?: string[];
    /** On the cover's corner: an EP, a single… */
    badge?: string | null;
  }
</script>

<script lang="ts">
  import { longpress } from "#lib/actions/longpress.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import { fly } from "svelte/transition";
  import type { ResultTile } from "./ResultTiles.svelte";
  import SearchSelectMark from "./SearchSelectMark.svelte";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "./search-selection.svelte.js";

  // V1: a domain's results as cards.
  let {
    works,
    cardOf,
    onadd,
    square = false,
    enterMs = 0,
    textGap = "gap-2",
  }: {
    works: ResultTile[];
    cardOf: (index: number) => SearchCardText;
    onadd: (index: number) => void;
    square?: boolean;
    /** How long a card takes to rise in; none by default. */
    enterMs?: number;
    textGap?: "gap-1.5" | "gap-2";
  } = $props();

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();
</script>

<div use:longpress={pressToSelect(selection)}>
  <PosterGrid>
    {#each works as work, i (work.href)}
      {@const { href } = work}
      {@const { line, notes = [], badge } = cardOf(i)}
      <div
        in:fly|global={{ y: 8, duration: enterMs }}
        data-search-work={href}
        data-tracked={work.status ? "" : undefined}
        class="card relative flex flex-col transition-[transform,border-color,opacity] duration-150 {selection?.has(
          href,
        )
          ? 'ring-accent ring-3'
          : ''} {selection?.active && work.status
          ? 'opacity-40'
          : 'group hover:border-accent hover:-translate-y-0.5'}">
        <a
          {href}
          use:selectableWork={{ selection, href, tracked: !!work.status }}
          class="absolute inset-0 z-1"
          aria-label={work.title}></a>
        <Poster
          src={work.coverUrl}
          title={work.title}
          alt=""
          adult={work.adult}
          {square} />
        {#if badge}
          <span
            class="absolute top-2 left-2 rounded-full bg-black/60 px-1.5 py-0.5 text-[0.6rem] font-bold text-white">
            {badge}
          </span>
        {/if}
        <div class="flex flex-1 flex-col p-3 {textGap}">
          <span class="font-display text-sm leading-tight font-semibold">
            {work.title}
          </span>
          <span class="timecode text-xs">{line}</span>
          {#each notes as note, n (n)}
            <span class="text-accent text-xs leading-snug font-semibold">
              {note}
            </span>
          {/each}
        </div>
        {#if work.status}
          <span
            role="img"
            title={m.search_result_already_added()}
            aria-label={m.search_result_already_added()}
            class="bg-accent text-accent-fg absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full shadow">
            <Icon name="check" class="h-4 w-4" />
          </span>
        {:else if selection?.active}
          <SearchSelectMark on={selection.has(href)} />
        {:else}
          <button
            type="button"
            onclick={() => onadd(i)}
            title={m.search_result_add()}
            aria-label={m.search_result_add()}
            class="bg-surface/80 absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full opacity-100 backdrop-blur-sm transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
            <Icon name="plus" class="h-4 w-4" />
          </button>
        {/if}
      </div>
    {/each}
  </PosterGrid>
</div>

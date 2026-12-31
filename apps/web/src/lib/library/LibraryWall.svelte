<script lang="ts" generics="T">
  // The wall mode of LibraryBrowser: posters only, many per row. The title
  // and status show on hover or focus; a hairline at the bottom carries the
  // progress, so nothing but the artwork takes room.
  import {
    coverLabel,
    isRewatched,
    type LibraryItemView,
    type LibraryPosterSize,
    type LibrarySelection,
  } from "#lib/library/library-view.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cardBar, cardLine } from "#lib/library/card-line.js";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import Poster from "../work/Poster.svelte";
  import PosterGlow from "../work/PosterGlow.svelte";
  import SelectionTick from "./SelectionTick.svelte";
  import TimesSeen from "./TimesSeen.svelte";
  import WaitingBadge from "./WaitingBadge.svelte";

  let {
    items,
    keyOf,
    itemView,
    selection,
    size,
    narrow = false,
  }: {
    items: T[];
    keyOf: (entry: T) => string;
    itemView: (entry: T) => LibraryItemView;
    selection: LibrarySelection<T>;
    /** The choice; without one, the current interface's posters. */
    size?: LibraryPosterSize;
    /** Beside an open filters panel. */
    narrow?: boolean;
  } = $props();

  const reduced = prefersReducedMotion();

  // A phone starts on small posters, a wide screen on large ones: both keep
  // the wall's usual columns.
  const COLUMNS: Record<LibraryPosterSize, string> = {
    large: "grid-cols-3 sm:grid-cols-6 lg:grid-cols-8",
    small: "grid-cols-4 sm:grid-cols-8 lg:grid-cols-10",
  };
  const NARROW: Record<LibraryPosterSize, string> = {
    large: "grid-cols-6",
    small: "grid-cols-8",
  };
  const columns = $derived(
    size
      ? (narrow ? NARROW : COLUMNS)[size]
      : "grid-cols-4 sm:grid-cols-6 lg:grid-cols-8",
  );
</script>

<div class="grid gap-3 {columns}">
  {#each items as entry (keyOf(entry))}
    {@const item = itemView(entry)}
    {@const bar = cardBar(item)}
    {@const on = selection.active && selection.has(entry)}
    <a
      href={item.href}
      class="group relative isolate block rounded-lg focus-visible:outline-none"
      aria-label={coverLabel(item)}
      role={selection.active ? "button" : undefined}
      aria-pressed={selection.active ? on : undefined}
      data-library-item={keyOf(entry)}
      onclick={(e) => {
        if (!selection.active) return;
        e.preventDefault();
        selection.toggle(entry, e.shiftKey);
      }}
      animate:flip={{ duration: reduced ? 0 : 250 }}
      in:fade|global={{ duration: reduced ? 0 : 150 }}
      out:fade={{ duration: reduced ? 0 : 100 }}>
      {#if !selection.active}<PosterGlow src={item.imageUrl} />{/if}
      <!-- Its own element: the anchor's transform belongs to animate:flip. -->
      <div
        class="group-focus-visible:ring-accent group-focus-visible:ring-offset-bg pickable-cover relative overflow-hidden rounded-lg transition-[transform,box-shadow] duration-200 group-focus-visible:ring-2 group-focus-visible:ring-offset-2 {on
          ? 'picked-cover'
          : ''} ease-[cubic-bezier(.34,1.56,.64,1)] group-active:scale-[0.95] group-active:duration-75 group-active:ease-out">
        <div
          class="transition-transform duration-300 group-hover:scale-[1.04] group-focus-visible:scale-[1.04]">
          <Poster
            src={item.imageUrl}
            title={item.title}
            alt=""
            square={item.squareImage} />
        </div>
        <div
          class="absolute inset-0 flex flex-col justify-end gap-0.5 bg-linear-to-b from-transparent from-30% to-black/85 p-2 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span
            class="font-display line-clamp-2 text-xs leading-tight font-bold">
            {item.title}
          </span>
          <span class="text-micro line-clamp-2 font-mono opacity-85">
            {cardLine(item).text}
          </span>
        </div>
        {#if item.waiting}
          <WaitingBadge count={item.waiting} class="top-1.5 left-1.5" />
        {/if}
        {#if selection.active}
          <SelectionTick {on} class="absolute top-2 right-2 h-6 w-6" />
        {:else if isRewatched(item)}
          <!-- No title to stand by here: the star joins the count. -->
          <span
            class="text-micro absolute top-1.5 right-1.5 flex h-6 items-center gap-1 rounded-full bg-black/70 px-1.5 text-white">
            {#if item.favorite}
              <Icon name="star" class="text-btn h-3.5 w-3.5 fill-current" />
            {/if}
            <TimesSeen count={item.timesSeen} />
          </span>
        {:else if item.favorite}
          <span
            class="text-accent absolute top-1.5 right-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,.6)]">
            <Icon name="star" class="fill-accent h-3.5 w-3.5" />
          </span>
        {/if}
        {#if bar}
          <div class="absolute inset-x-0 bottom-0 h-0.75 bg-black/45">
            <div
              class="h-full transition-[width] duration-500 {bar.stopped
                ? 'bg-dim'
                : 'bg-accent'}"
              style="width: {bar.percent}%">
            </div>
          </div>
        {/if}
      </div>
    </a>
  {/each}
</div>

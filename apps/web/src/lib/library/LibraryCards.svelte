<script lang="ts" generics="T">
  import { arrive } from "#lib/ui/entrances.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import type { Snippet } from "svelte";
  import { flip } from "svelte/animate";
  import { fade, scale } from "svelte/transition";
  import type {
    LibraryItemView,
    LibraryPosterSize,
    LibrarySelection,
  } from "./library-view";
  import LibraryCard from "./LibraryCard.svelte";

  // A library's entries as posters: the V2's own cards, or the ones the V1's
  // page hands over.
  let {
    items,
    keyOf,
    itemView,
    selection,
    size,
    narrow,
    card,
    onToggleFavorite,
  }: {
    items: T[];
    keyOf: (entry: T) => string;
    itemView: (entry: T) => LibraryItemView;
    selection: LibrarySelection<T>;
    size: LibraryPosterSize;
    /** The filters are open beside the works. */
    narrow: boolean;
    card: Snippet<[T, (next: boolean) => void]>;
    onToggleFavorite: (entry: T, next: boolean) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
</script>

<PosterGrid {size} {narrow}>
  {#each items as entry (keyOf(entry))}
    {@const on = selection.has(entry)}
    <!-- V1: the V2's card rings its poster alone. -->
    <div
      class={v2
        ? ""
        : "has-focus-visible:ring-accent has-focus-visible:ring-offset-bg relative rounded-lg transition-shadow has-focus-visible:ring-2 has-focus-visible:ring-offset-2"}
      data-library-item={keyOf(entry)}
      animate:flip={{ duration: reduced ? 0 : 250 }}
      in:arrive|global
      out:fade={{ duration: reduced ? 0 : 100 }}>
      {#if v2}
        <LibraryCard
          item={itemView(entry)}
          onToggleFavorite={(next) => onToggleFavorite(entry, next)}
          selecting={selection.active}
          selected={on}
          onSelect={(range) => selection.toggle(entry, range)} />
      {:else}
        {@render card(entry, (next) => onToggleFavorite(entry, next))}
      {/if}
      {#if selection.active && !v2}
        <button
          type="button"
          class="absolute inset-0 z-20 rounded-lg transition-[background-color,box-shadow] duration-150 active:bg-black/10 {on
            ? 'bg-accent/10 ring-accent ring-2'
            : ''}"
          aria-pressed={on}
          aria-label={itemView(entry).title}
          in:fade={{ duration: reduced ? 0 : 120 }}
          onclick={(e) => selection.toggle(entry, e.shiftKey)}>
          <span
            class="absolute top-2 left-2 grid h-6 w-6 place-items-center rounded-lg border-2 transition-colors {on
              ? 'border-accent bg-accent text-accent-fg'
              : 'border-white bg-black/40'}">
            {#if on}
              <span
                in:scale={{
                  duration: reduced ? 0 : 160,
                  start: 0.4,
                }}>
                <Icon name="check" class="h-3.5 w-3.5" />
              </span>
            {/if}
          </span>
        </button>
      {/if}
    </div>
  {/each}
</PosterGrid>

<script lang="ts" generics="T">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import type {
    LibraryItemView,
    LibraryPosterSize,
    LibrarySelection,
  } from "./library-view";
  import LibraryCard from "./LibraryCard.svelte";

  // A library's entries as posters.
  let {
    items,
    keyOf,
    itemView,
    selection,
    size,
    narrow,
    onToggleFavorite,
  }: {
    items: T[];
    keyOf: (entry: T) => string;
    itemView: (entry: T) => LibraryItemView;
    selection: LibrarySelection<T>;
    size: LibraryPosterSize;
    /** The filters are open beside the works. */
    narrow: boolean;
    onToggleFavorite: (entry: T, next: boolean) => void;
  } = $props();

  const reduced = prefersReducedMotion();
</script>

<PosterGrid {size} {narrow}>
  {#each items as entry (keyOf(entry))}
    {@const on = selection.has(entry)}

    <div
      data-library-item={keyOf(entry)}
      animate:flip={{ duration: reduced ? 0 : 250 }}
      in:fade|global={{ duration: reduced ? 0 : 150 }}
      out:fade={{ duration: reduced ? 0 : 100 }}>
      <LibraryCard
        item={itemView(entry)}
        onToggleFavorite={(next) => onToggleFavorite(entry, next)}
        selecting={selection.active}
        selected={on}
        onSelect={(range) => selection.toggle(entry, range)} />
    </div>
  {/each}
</PosterGrid>

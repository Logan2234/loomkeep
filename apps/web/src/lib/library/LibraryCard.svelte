<script lang="ts">
  // A V2 library entry as a poster: its progress under it, then the title and
  // one line that says the most useful thing about it (see card-line.ts). A
  // pointer toggles the favorite from the poster, a finger through the
  // long-press sheet. While selecting, the whole card picks the entry.
  import { cardBar, cardLine } from "#lib/library/card-line.js";
  import type { LibraryItemView } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatRating } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { scale } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import Poster from "../work/Poster.svelte";
  import PosterGlow from "../work/PosterGlow.svelte";
  import SelectionTick from "./SelectionTick.svelte";

  let {
    item,
    onToggleFavorite,
    selecting = false,
    selected = false,
    onSelect,
  }: {
    item: LibraryItemView;
    onToggleFavorite: (next: boolean) => void;
    selecting?: boolean;
    selected?: boolean;
    /** `range` (Shift) also picks everything since the last one. */
    onSelect: (range: boolean) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const line = $derived(cardLine(item));
  const bar = $derived(cardBar(item));
</script>

<div class="group relative isolate min-w-0">
  <a
    href={item.href}
    aria-label={item.title}
    role={selecting ? "button" : undefined}
    aria-pressed={selecting ? selected : undefined}
    class="block focus-visible:outline-none"
    onclick={(e) => {
      if (!selecting) return;
      e.preventDefault();
      onSelect(e.shiftKey);
    }}>
    <div
      class="relative transition-transform duration-200 ease-out group-active:scale-[0.98] motion-reduce:transition-none">
      {#if !selecting}<PosterGlow src={item.imageUrl} />{/if}
      <div
        class="group-has-focus-visible:ring-accent ring-offset-bg overflow-hidden rounded-[10px] ring-offset-3 transition-shadow duration-150 group-has-focus-visible:ring-2 {selected
          ? 'ring-btn ring-3'
          : ''}">
        <Poster
          src={item.imageUrl}
          title={item.title}
          alt=""
          square={item.squareImage} />
      </div>
      {#if item.badge}
        <span
          class="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
          {item.badge}
        </span>
      {/if}
      {#if selecting}
        <SelectionTick on={selected} class="absolute top-2 right-2 h-7 w-7" />
      {:else if item.favorite}
        <span
          class="text-btn absolute top-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 md:hidden">
          <Icon name="star" class="h-4 w-4 fill-current" />
        </span>
      {/if}
    </div>
    <!-- The bar keeps its room when there is none, so titles line up. -->
    <span
      class="mt-2 block h-1 overflow-hidden rounded-full {bar
        ? 'bg-surface-2'
        : ''}">
      {#if bar}
        <span
          class="block h-full rounded-full transition-[width] duration-500 {bar.stopped
            ? 'bg-dim'
            : 'bg-btn'}"
          style="width: {bar.percent}%"></span>
      {/if}
    </span>
    <span class="mt-1.5 block truncate text-sm leading-snug font-semibold">
      {item.title}
    </span>
    <span class="text-dim flex items-center gap-1 text-xs leading-snug">
      {#if line.icon}<Icon
          name={line.icon}
          class="h-3.5 w-3.5 shrink-0 max-sm:hidden" />{/if}
      <span class="truncate">{line.text}</span>
      {#if line.rating !== undefined}
        <span class="shrink-0">· ★ {formatRating(line.rating)}</span>
      {/if}
    </span>
  </a>

  {#if !selecting}
    <button
      type="button"
      onclick={() => onToggleFavorite(!item.favorite)}
      title={item.favorite
        ? m.common_favorite_remove()
        : m.common_favorite_add()}
      aria-label={item.favorite
        ? m.common_favorite_remove()
        : m.common_favorite_add()}
      aria-pressed={item.favorite}
      class="absolute top-2 right-2 hidden h-8 w-8 place-items-center rounded-full bg-black/70 transition-[opacity,transform] duration-150 group-hover:opacity-100 focus-visible:opacity-100 active:scale-90 md:grid {item.favorite
        ? 'text-btn'
        : 'text-white opacity-0'}">
      {#key item.favorite}
        <span in:scale|global={{ duration: reduced ? 0 : 200, start: 0.5 }}>
          <Icon
            name="star"
            class="h-4 w-4 {item.favorite ? 'fill-current' : ''}" />
        </span>
      {/key}
    </button>
  {/if}
</div>

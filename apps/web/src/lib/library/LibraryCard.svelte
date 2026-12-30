<script lang="ts">
  // A library entry as a poster: its progress under it, then the title and
  // one line that says the most useful thing about it (see card-line.ts).
  // While selecting, the whole card picks the entry.
  import { cardBar, cardLine } from "#lib/library/card-line.js";
  import {
    coverLabel,
    isRewatched,
    type LibraryItemView,
  } from "#lib/library/library-view.js";
  import { formatRating } from "#lib/ui/format.js";
  import Icon from "../ui/Icon.svelte";
  import Poster from "../work/Poster.svelte";
  import CoverFrame from "../work/CoverFrame.svelte";
  import SelectionTick from "./SelectionTick.svelte";
  import TimesSeen from "./TimesSeen.svelte";
  import WaitingBadge from "./WaitingBadge.svelte";

  let {
    item,
    selecting = false,
    selected = false,
    onSelect,
  }: {
    item: LibraryItemView;
    selecting?: boolean;
    selected?: boolean;
    /** `range` (Shift) also picks everything since the last one. */
    onSelect: (range: boolean) => void;
  } = $props();

  const line = $derived(cardLine(item));
  const bar = $derived(cardBar(item));
</script>

<div class="group relative isolate min-w-0">
  <a
    href={item.href}
    aria-label={coverLabel(item)}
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
      <CoverFrame
        src={item.imageUrl}
        glow={!selecting}
        class="group-has-focus-visible:ring-accent ring-offset-bg pickable-cover rounded-[10px] ring-offset-3 group-has-focus-visible:ring-2 {selected
          ? 'picked-cover'
          : ''}">
        <Poster
          src={item.imageUrl}
          title={item.title}
          alt=""
          square={item.squareImage} />
      </CoverFrame>
      {#if item.badge}
        <span
          class="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
          {item.badge}
        </span>
      {/if}
      {#if item.waiting}
        <WaitingBadge count={item.waiting} class="top-2 left-2" />
      {/if}
      {#if selecting}
        <SelectionTick on={selected} class="absolute top-2 right-2 h-7 w-7" />
      {:else if isRewatched(item)}
        <TimesSeen
          count={item.timesSeen}
          class="absolute top-2 right-2 h-7 rounded-full bg-black/70 px-2 text-xs text-white" />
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
    <span
      class="mt-1.5 flex items-center gap-1 text-sm leading-snug font-semibold">
      {#if item.favorite}
        <Icon
          name="star"
          class="text-accent h-3.5 w-3.5 shrink-0 fill-current" />
      {/if}
      <span class="truncate">{item.title}</span>
    </span>
    <span class="text-dim flex items-center gap-1 text-xs leading-snug">
      {#if line.icon}<Icon
          name={line.icon}
          class="h-3.5 w-3.5 shrink-0 max-sm:hidden" />{/if}
      <span class="truncate {item.waiting ? 'text-fg font-semibold' : ''}">
        {line.text}
      </span>
      {#if line.rating !== undefined}
        <span class="shrink-0">· ★ {formatRating(line.rating)}</span>
      {/if}
    </span>
  </a>
</div>

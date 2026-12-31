<script lang="ts" generics="T">
  // The compact mode: titles alone, on as many columns as fit, each with
  // where it stands at the end of its line.
  import { cardLine } from "#lib/library/card-line.js";
  import {
    isRewatched,
    type LibraryItemView,
    type LibrarySelection,
  } from "#lib/library/library-view.js";
  import { formatRating } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import SelectionTick from "./SelectionTick.svelte";
  import TimesSeen from "./TimesSeen.svelte";

  let {
    items,
    keyOf,
    itemView,
    selection,
  }: {
    items: T[];
    keyOf: (entry: T) => string;
    itemView: (entry: T) => LibraryItemView;
    selection: LibrarySelection<T>;
  } = $props();

  const reduced = prefersReducedMotion();
</script>

<ul
  class="-mx-2.5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-x-3">
  {#each items as entry (keyOf(entry))}
    {@const item = itemView(entry)}
    {@const line = cardLine(item)}
    {@const on = selection.active && selection.has(entry)}
    <li
      class="min-w-0"
      data-library-item={keyOf(entry)}
      animate:flip={{ duration: reduced ? 0 : 250 }}
      in:fade|global={{ duration: reduced ? 0 : 150 }}
      out:fade={{ duration: reduced ? 0 : 100 }}>
      <a
        href={item.href}
        role={selection.active ? "button" : undefined}
        aria-pressed={selection.active ? on : undefined}
        class="hover:bg-hover flex min-h-11 items-center gap-2 rounded-[10px] px-2.5 text-sm transition-colors {on
          ? 'bg-surface-2'
          : ''}"
        onclick={(e) => {
          if (!selection.active) return;
          e.preventDefault();
          selection.toggle(entry, e.shiftKey);
        }}>
        {#if selection.active}
          <SelectionTick {on} class="h-5 w-5 shrink-0" />
        {/if}
        <span class="truncate font-semibold">{item.title}</span>
        {#if item.favorite}
          <Icon
            name="star"
            class="text-accent h-3.5 w-3.5 shrink-0 fill-current" />
          <span class="sr-only">{m.common_favorite()}</span>
        {/if}
        {#if isRewatched(item)}
          <TimesSeen count={item.timesSeen} class="text-soft text-xs" />
        {/if}
        <span
          class="text-dim ml-auto flex max-w-1/2 shrink-0 items-center gap-1 pl-2">
          {#if line.icon}
            <Icon name={line.icon} class="h-3.5 w-3.5 shrink-0" />
          {/if}
          <span class="truncate {item.waiting ? 'text-fg font-semibold' : ''}">
            {line.text}
          </span>
          {#if line.rating !== undefined}
            <span class="shrink-0">· ★ {formatRating(line.rating)}</span>
          {/if}
        </span>
      </a>
    </li>
  {/each}
</ul>

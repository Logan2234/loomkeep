<script lang="ts">
  import { fly, scale } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { arrive } from "#lib/ui/entrances.js";
  import {
    selectableWork,
    type SearchSelection,
  } from "#lib/search/search-selection.svelte.js";
  import SelectionTick from "#lib/library/SelectionTick.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";
  import CoverFrame from "./CoverFrame.svelte";
  import Poster from "./Poster.svelte";
  import StatusLine from "./StatusLine.svelte";
  import type { WorkStatus } from "./work-status";

  // A work of the catalogue on a V2 page: its cover without a frame, where the
  // viewer stands in words, and a button to add it when they don't have it.
  let {
    href,
    title,
    coverUrl,
    status = null,
    meta = "",
    eyebrow,
    note,
    square = false,
    adult = false,
    adding = false,
    selection,
    onAdd,
    badge,
    class: cls = "",
  }: {
    href: string;
    title: string;
    coverUrl: string | null;
    status?: WorkStatus | null;
    /** After the status: "Film · 2021". */
    meta?: string;
    /** Above the title, in amber: the day it starts. */
    eyebrow?: string;
    /** A line of its own: the part played, what the search matched. */
    note?: string | null;
    square?: boolean;
    adult?: boolean;
    adding?: boolean;
    /** The search's selection mode, where there is one. */
    selection?: SearchSelection;
    onAdd?: () => void;
    /** On the cover's top left corner. */
    badge?: Snippet;
    class?: string;
  } = $props();

  const ms = (duration: number) => (prefersReducedMotion() ? 0 : duration);
  const picked = $derived(!!selection?.has(href));

  // Added to the library, the cover hops.
  let cover = $state<HTMLElement | null>(null);
  // svelte-ignore state_referenced_locally
  let tracked = !!status;
  $effect(() => {
    if (status && !tracked && !prefersReducedMotion()) {
      cover?.animate?.(
        [
          { translate: "0 0" },
          { translate: "0 -9px", scale: 1.03, offset: 0.35 },
          { translate: "0 2px", offset: 0.7 },
          { translate: "0 0" },
        ],
        { duration: 420, easing: "ease-out" },
      );
    }
    tracked = !!status;
  });
</script>

<div
  data-search-work={selection ? href : undefined}
  data-tracked={status ? "" : undefined}
  class="group relative isolate min-w-0 transition-opacity duration-150 {selection?.active &&
  status
    ? 'opacity-40'
    : ''} {cls}"
  in:arrive|global>
  <div class="relative" bind:this={cover}>
    <CoverFrame
      src={coverUrl}
      class="pickable-cover rounded-xl {picked ? 'picked-cover' : ''}">
      <Poster src={coverUrl} {title} alt="" {square} />
    </CoverFrame>
    {#if badge}
      <span class="absolute top-2 left-2">{@render badge()}</span>
    {:else if adult}
      <span
        class="bg-danger text-bg absolute top-2 left-2 rounded-full px-1.5 text-xs font-extrabold">
        18+
      </span>
    {/if}
  </div>
  {#if eyebrow}
    <p class="text-accent mt-2 truncate text-sm font-semibold">{eyebrow}</p>
  {/if}
  <p
    class="line-clamp-2 text-sm leading-snug font-semibold {eyebrow
      ? 'mt-0.5'
      : 'mt-2'}">
    <!-- Stretched over the tile, so the tile is the link. -->
    <a
      {href}
      use:selectableWork={{ selection, href, tracked: !!status }}
      class="focus-visible:after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2">
      {title}
    </a>
  </p>
  {#if status || meta}
    <p class="text-dim truncate text-sm">
      {#if status}
        <span class="block truncate" in:fly={{ y: 8, duration: ms(240) }}>
          <StatusLine {status} text={meta} />
        </span>
      {:else}
        <StatusLine {status} text={meta} />
      {/if}
    </p>
  {/if}
  {#if note}<p class="text-dim truncate text-sm" title={note}>{note}</p>{/if}

  {#if status}
    <!-- Nothing to add. -->
  {:else if selection?.active}
    <SelectionTick
      on={picked}
      class="pointer-events-none absolute top-2 right-2 h-7 w-7" />
  {:else if onAdd}
    <button
      type="button"
      class="absolute top-2 right-2 grid h-9 w-9 place-items-center rounded-[10px] bg-[#15171d]/92 text-[#f1efe9] transition-[background-color,transform] duration-150 after:absolute after:-inset-1 hover:bg-[#2a2d37] active:scale-95 disabled:opacity-50"
      aria-label={m.chat_work_add({ title })}
      title={m.search_result_add()}
      disabled={adding}
      out:scale={{ start: 0, duration: ms(180) }}
      onclick={onAdd}>
      <Icon name="plus" class="h-4.5 w-4.5" />
    </button>
  {/if}
</div>

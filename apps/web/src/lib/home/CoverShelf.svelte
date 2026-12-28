<script lang="ts" module>
  import type { IconName } from "#lib/types/icon-name.js";

  /** What a shelf shows of a work, the same whatever its size. */
  export interface ShelfItem {
    href: string | null;
    title: string;
    imageUrl: string | null;
    /** Where it stands, or what is left: under its title. */
    detail?: string;
    /** Said instead of `detail` in rows, which have room for one thing more. */
    rowDetail?: string;
    progress?: { value: number; label: string };
    /** On the cover, or at the end of a row. */
    badge?: string;
    /** `badge` in a row, when it has to be shorter. */
    rowBadge?: string;
    /** An album among posters. */
    square?: boolean;
    /** Its one button, on the cover or at the end of the row. */
    action?: {
      icon: IconName;
      label: string;
      /** Pressed, being saved: shown as done already. */
      busy: boolean;
      onclick: () => void;
    };
  }
</script>

<script lang="ts" generics="T">
  // The body of the widgets that show works: covers side by side when
  // there is room, rows when the widget is narrow or short. Both say the same
  // things; a widget only maps its works to ShelfItem.
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import Carousel from "#lib/ui/Carousel.svelte";
  import type { EmptyArtName } from "#lib/ui/EmptyArt.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { popWhen } from "#lib/ui/pop.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import type { HomeWidgetDisplay } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";

  let {
    items,
    keyOf,
    itemOf,
    size,
    loading,
    empty,
    emptyArt = "projector",
    display,
    label,
    square = false,
    stripMinWidth = 240,
    carousel = $bindable(),
    customCard,
    headroom = 0,
    lead,
    behind,
  }: {
    items: T[];
    keyOf: (item: T) => string;
    itemOf: (item: T) => ShelfItem;
    size: BoxSize;
    loading: boolean;
    empty: string;
    emptyArt?: EmptyArtName;
    /** As chosen on the phone home; the size decides otherwise. */
    display?: HomeWidgetDisplay;
    /** Accessible name of the strip, when it scrolls sideways. */
    label: string;
    /** Album covers: square rather than a poster's 2:3. */
    square?: boolean;
    /** Below this body width, rows rather than covers. */
    stripMinWidth?: number;
    carousel?: { scrollToStart: () => void };
    /** Draws a card of the strip, given the height it can take and the usual
        card, to keep for some of the items. */
    customCard?: Snippet<[T, number, Snippet]>;
    /** What `customCard` adds above the usual card, in pixels. */
    headroom?: number;
    /** Before the title of a row: a rank. */
    lead?: Snippet<[T]>;
    /** Under the cover of a card, sticking out of it when pointed at. */
    behind?: Snippet<[T]>;
  } = $props();

  // The strip shows page dots instead of arrows on a touch screen.
  const touch =
    typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

  const DOTS = 16;
  const BAR = 12;
  const TITLE = 28;
  const DETAIL = 20;
  const STRIP_MIN_HEIGHT = 130;
  const MIN_COVER = 90;

  const body = $derived(bodyOf(size));
  const asRows = $derived(
    display === "rows" ||
      (display !== "posters" &&
        (body.width < stripMinWidth || body.height < STRIP_MIN_HEIGHT)),
  );

  // In a strip the covers take the height the words leave them.
  const room = $derived(body.height - 4 - headroom - (touch ? DOTS : 0));
  const cards = $derived(items.map((item) => itemOf(item)));
  const withDetail = $derived(
    cards.some((c) => c.detail) && room - TITLE - DETAIL >= MIN_COVER,
  );
  const withBar = $derived(cards.some((c) => c.progress));
  const coverHeight = $derived(
    Math.max(
      MIN_COVER,
      room - TITLE - (withDetail ? DETAIL : 0) - (withBar ? BAR : 0),
    ),
  );
  const widthOf = (isSquare: boolean, height: number) =>
    isSquare ? height : Math.round((height * 2) / 3);
  // Among posters, a square cover is as wide as they are, set on their base.
  const coverWidth = $derived(widthOf(square, coverHeight));

  const rowCover = $derived(square ? 52 : 57);
  const ROW_GAP = 11;
  const rowHeight = $derived(rowCover + ROW_GAP);
  const rowCount = $derived(
    Math.max(1, Math.floor((body.height + ROW_GAP) / rowHeight)),
  );
</script>

{#snippet action(item: ShelfItem, place: string)}
  {#if item.action}
    <button
      type="button"
      aria-label={item.action.label}
      title={item.action.label}
      disabled={item.action.busy}
      onclick={item.action.onclick}
      class="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition-[background-color,color,scale] duration-150 after:absolute after:-inset-1 active:scale-90 motion-reduce:transition-none {item
        .action.busy
        ? 'bg-surface-2 text-success'
        : 'bg-btn text-btn-fg hover:bg-(--btn-hover)'} {place}">
      <span use:popWhen={item.action.busy}>
        <Icon name={item.action.icon} class="h-4.5 w-4.5" />
      </span>
    </button>
  {/if}
{/snippet}

{#snippet usualCard(item: T)}
  {@const entry = itemOf(item)}
  {@const isSquare = square || !!entry.square}
  <div class="relative" style:width={`${coverWidth}px`}>
    <svelte:element
      this={entry.href ? "a" : "div"}
      href={entry.href ?? undefined}
      class="group relative isolate block hover:z-1">
      <div class="flex items-end" style:height={`${coverHeight}px`}>
        <div
          class="relative w-full"
          style:height={`${isSquare ? coverWidth : coverHeight}px`}>
          {@render behind?.(item)}
          <CoverFrame src={entry.imageUrl} glow={false} class="rounded-xl">
            <Poster
              src={entry.imageUrl}
              title={entry.title}
              alt=""
              square={isSquare}
              seasonal />
          </CoverFrame>
          {#if entry.badge}
            <span
              class="absolute top-1.75 left-1.75 rounded-lg bg-[#101116]/86 px-2 py-0.5 text-[0.84375rem] font-bold text-[#f1efe9]">
              {entry.badge}
            </span>
          {/if}
        </div>
      </div>
      {#if withBar}
        <div class="flex h-3 items-end">
          {#if entry.progress}
            <ProgressBar {...entry.progress} height="h-1" class="w-full" />
          {/if}
        </div>
      {/if}
      <p class="mt-1.5 truncate text-[0.90625rem] leading-5.5 font-semibold">
        {entry.title}
      </p>
      {#if withDetail}
        <p class="text-soft h-5 truncate text-[0.84375rem] leading-5">
          {entry.detail ?? ""}
        </p>
      {/if}
    </svelte:element>
    {#if entry.action}
      <div
        class="pointer-events-none absolute inset-x-0 top-0 z-2 flex items-end justify-end p-1.75"
        style:height={`${coverHeight}px`}>
        {@render action(
          entry,
          "pointer-events-auto relative shadow-[0_3px_10px_rgb(0_0_0/0.4)]",
        )}
      </div>
    {/if}
  </div>
{/snippet}

{#if loading}
  {#if asRows}
    <div class="flex flex-col gap-2.75">
      {#each { length: rowCount } as _, i (i)}
        <div class="flex items-center gap-3">
          <div
            class="skeleton shrink-0 rounded-lg"
            style:height={`${rowCover}px`}
            style:width={`${square ? rowCover : 38}px`}>
          </div>
          <div class="min-w-0 flex-1">
            <div class="skeleton h-3.5 w-4/5 rounded"></div>
            <div class="skeleton mt-2 h-3 w-1/2 rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="panel-bleed flex gap-3 overflow-hidden">
      {#each { length: 8 } as _, i (i)}
        <div
          class="skeleton shrink-0 rounded-xl"
          style:width={`${coverWidth}px`}
          style:height={`${coverHeight}px`}>
        </div>
      {/each}
    </div>
  {/if}
{:else if items.length === 0}
  <EmptyState compact art={emptyArt}>{empty}</EmptyState>
{:else if asRows}
  <ul class="flex flex-col gap-2.75">
    {#each items.slice(0, rowCount) as item (keyOf(item))}
      {@const entry = itemOf(item)}
      {@const isSquare = square || !!entry.square}
      <li class="flex items-center gap-3">
        <svelte:element
          this={entry.href ? "a" : "div"}
          href={entry.href ?? undefined}
          class="group flex min-w-0 flex-1 items-center gap-3">
          {@render lead?.(item)}
          <span
            class="shrink-0 overflow-hidden rounded-lg"
            style:width={`${square ? rowCover : 38}px`}
            style:height={`${isSquare && !square ? 38 : rowCover}px`}>
            <Poster
              src={entry.imageUrl}
              title={entry.title}
              alt=""
              square={isSquare} />
          </span>
          <span class="min-w-0 flex-1">
            <span
              class="group-hover:text-accent block truncate text-[0.96875rem] leading-6 font-semibold transition-colors duration-150">
              {entry.title}
            </span>
            {#if entry.rowDetail ?? entry.detail}
              <span class="text-soft block truncate text-sm leading-5">
                {entry.rowDetail ?? entry.detail}
              </span>
            {/if}
            {#if entry.progress}
              <ProgressBar
                {...entry.progress}
                height="h-1"
                class="mt-1.5 mb-0.5" />
            {/if}
          </span>
          {#if !entry.action && (entry.rowBadge ?? entry.badge)}
            <b class="shrink-0 text-[0.9375rem]">
              {entry.rowBadge ?? entry.badge}
            </b>
          {/if}
        </svelte:element>
        {@render action(entry, "relative")}
      </li>
    {/each}
  </ul>
{:else}
  <Carousel
    bind:this={carousel}
    {items}
    {keyOf}
    {label}
    gap="gap-3.5"
    wrapClass="panel-bleed"
    innerClass="pb-1"
    snapPad="">
    {#snippet card(item)}
      {#snippet usual()}{@render usualCard(item)}{/snippet}
      {#if customCard}
        {@render customCard(item, room, usual)}
      {:else}
        {@render usual()}
      {/if}
    {/snippet}
  </Carousel>
{/if}

<script lang="ts">
  // A library's toolbar: the statuses with how many works each one holds
  // and, on a wide screen, the display mode, the selection and the filters as
  // icons, then the sort. On a phone the search and the filters sit in the
  // page's title row, and the rest in the filters' sheet. Where the statuses
  // and the icons don't fit side by side, the icons join the sort's line.
  import {
    LIBRARY_VIEW_MODES,
    viewModeLabel,
    type LibraryViewMode,
  } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import { formatNumber } from "#lib/ui/format.js";
  import type { Snippet } from "svelte";
  import Dropdown from "../ui/Dropdown.svelte";
  import Icon from "../ui/Icon.svelte";
  import LibraryFiltersButton from "./LibraryFiltersButton.svelte";

  let {
    alwaysShown,
    pickToShow = [],
    statuses,
    counts,
    onStatus,
    tokens,
    mode,
    onMode,
    selecting = false,
    onSelecting,
    filterCount,
    filtersOpen,
    onFilters,
    sorts,
    sort = $bindable(),
    reversed = $bindable(),
  }: {
    /** The statuses (a saga's state) the list shows with none picked. */
    alwaysShown: SelectOption[];
    /** Those only listed once picked. */
    pickToShow?: SelectOption[];
    statuses: string[];
    /** How many entries each status holds under the other filters. */
    counts?: Map<string, number>;
    onStatus: (value: string) => void;
    /** The filters in use, removable from here; undefined without any. */
    tokens?: Snippet;
    /** Undefined for a list with a single look (sagas). */
    mode?: LibraryViewMode;
    onMode?: (mode: LibraryViewMode) => void;
    selecting?: boolean;
    /** Enters or leaves the selection mode; undefined where there's none. */
    onSelecting?: () => void;
    filterCount: number;
    filtersOpen: boolean;
    onFilters: () => void;
    sorts: SelectOption[];
    sort: string;
    reversed: boolean;
  } = $props();

  const MODE_ICONS: Record<LibraryViewMode, IconName> = {
    cards: "grid",
    table: "table",
    wall: "wall",
    compact: "rows",
  };

  const sortLabel = $derived(
    sorts.find((option) => option.value === sort)?.label ?? sort,
  );
  const ORDERS = [
    { value: true, label: m.library_sort_asc(), arrow: "↑" },
    { value: false, label: m.library_sort_desc(), arrow: "↓" },
  ];

  let edge = $state<HTMLElement | null>(null);
  let bar = $state<HTMLElement | null>(null);
  let stuck = $state(false);

  $effect(() => {
    if (!edge || !bar || typeof IntersectionObserver === "undefined") return;
    // Where the bar stops, read once `layout.compact` has placed it.
    void layout.compact;
    const top = parseFloat(getComputedStyle(bar).top) || 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        stuck = !entry.isIntersecting && entry.boundingClientRect.top < top;
      },
      { rootMargin: `${-top}px 0px 0px` },
    );
    observer.observe(edge);
    return () => observer.disconnect();
  });
</script>

{#snippet pill(option: SelectOption)}
  {@const on = statuses.includes(option.value)}
  {@const count = counts?.get(option.value)}
  <button
    type="button"
    class="chip inline-flex shrink-0 items-center gap-1.5 md:@max-3xl:gap-1 md:@max-3xl:px-2 md:@max-3xl:text-[0.8rem]"
    class:chip-on={on}
    aria-pressed={on}
    onclick={() => onStatus(option.value)}>
    {option.label}
    {#if count !== undefined}
      <span class="text-dim font-medium">{formatNumber(count)}</span>
    {/if}
  </button>
{/snippet}

{#snippet choice(label: string, on: boolean, pick: () => void, mark?: string)}
  <button
    type="button"
    role="menuitemradio"
    aria-checked={on}
    class="menu-item"
    onclick={pick}>
    <span class="text-accent grid h-4 w-4 place-items-center">
      {#if on}<Icon name="check" class="h-3.5 w-3.5" />{/if}
    </span>
    {label}
    {#if mark}<span class="text-dim ml-auto" aria-hidden="true">
        {mark}
      </span>{/if}
  </button>
{/snippet}

{#snippet sortMenu()}
  <Dropdown
    placement="bottom-start"
    role="menu"
    class="min-w-56"
    maxHeight={560}>
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class="text-dim hover:text-fg flex min-h-8 items-center gap-1 text-left text-sm transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle}>
        <!-- A non-breaking space: the arrow never wraps alone. -->
        {`${m.library_sorted_by({ sort: sortLabel.toLowerCase() })}\u00a0${reversed ? "↑" : "↓"}`}
      </button>
    {/snippet}
    {#snippet children({ close })}
      {#each sorts as option (option.value)}
        {@render choice(option.label, sort === option.value, () => {
          sort = option.value;
          close();
        })}
      {/each}
      <div class="border-border my-1.5 border-t" role="separator"></div>
      {#each ORDERS as order (order.arrow)}
        {@render choice(
          order.label,
          reversed === order.value,
          () => {
            reversed = order.value;
            close();
          },
          order.arrow,
        )}
      {/each}
    {/snippet}
  </Dropdown>
{/snippet}

<!-- Under the phone's compact title bar once the header scrolls away; on a
     wide screen the icons keep clear of the floating bell, as the search does.
     Its background waits until works pass under it: it would cut the light of
     the first row's covers. -->
<div bind:this={edge} class={layout.compact ? "" : "-mt-2"}></div>
<div
  bind:this={bar}
  class:stuck
  class="toolbar @container sticky z-20 -mx-5 px-5 pb-2 md:-mx-8 md:px-8 {layout.compact
    ? 'mb-2 pt-2'
    : 'mb-2.5 pt-4'}"
  style:top={layout.compact ? "calc(env(safe-area-inset-top) + 3rem)" : "0px"}>
  <div
    class="grid items-center gap-x-4 gap-y-2 {layout.compact
      ? ''
      : 'grid-cols-[minmax(0,1fr)_auto]'}">
    <div
      class="flex min-w-0 gap-1 {layout.compact
        ? 'no-scrollbar -mx-5 -my-1 overflow-x-auto px-2 py-1'
        : `-ml-3.5 min-h-9 flex-wrap items-center md:@max-3xl:-ml-2 md:@max-3xl:gap-x-0 ${mode ? 'col-span-2 @min-[70rem]:col-span-1' : ''}`}"
      role="group"
      aria-label={m.common_status()}>
      {#each alwaysShown as option (option.value)}
        {@render pill(option)}
      {/each}
      {#each pickToShow as option (option.value)}
        {@render pill(option)}
      {/each}
    </div>
    {#if !layout.compact}
      <div
        class="col-start-2 flex items-center gap-1 {mode
          ? 'row-start-2 @min-[70rem]:row-start-1 @min-[70rem]:max-2xl:mr-10'
          : 'max-2xl:mr-10'}">
        {#if mode}
          <div
            class="mr-2 flex gap-0.5"
            role="group"
            aria-label={m.library_display()}>
            {#each LIBRARY_VIEW_MODES as value (value)}
              {@const label = viewModeLabel(value, true)}
              <button
                type="button"
                class="btn-icon h-9 w-9 {mode === value
                  ? 'bg-surface-2 text-fg'
                  : ''}"
                title={label}
                aria-label={label}
                aria-pressed={mode === value}
                onclick={() => onMode?.(value)}>
                <Icon name={MODE_ICONS[value]} class="h-5 w-5" />
              </button>
            {/each}
          </div>
        {/if}
        {#if onSelecting}
          <button
            type="button"
            class="btn-icon h-9 w-9 {selecting ? 'bg-surface-2 text-fg' : ''}"
            title={m.library_select_start()}
            aria-label={m.library_select_start()}
            aria-pressed={selecting}
            onclick={onSelecting}>
            <Icon name="circle-check" class="h-5 w-5" />
          </button>
        {/if}
        <LibraryFiltersButton
          count={filterCount}
          expanded={filtersOpen}
          onclick={onFilters} />
      </div>
      <div class="col-start-1 row-start-2 flex">{@render sortMenu()}</div>
    {/if}
  </div>
  {#if tokens}
    <div
      class="mt-2 flex gap-1.5 {layout.compact
        ? 'no-scrollbar -mx-5 overflow-x-auto px-5'
        : 'flex-wrap'}">
      {@render tokens()}
    </div>
  {/if}
</div>

<style>
  /* Fades out under its last line, so that it never cuts a light cleanly. */
  .toolbar.stuck {
    background: linear-gradient(var(--bg) calc(100% - 0.5rem), transparent);
  }
</style>

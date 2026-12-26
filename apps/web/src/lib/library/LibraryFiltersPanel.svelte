<script lang="ts">
  // A library's "Filtres et affichage" panel: everything but the statuses,
  // which stay in sight on the toolbar. One set of controls, rising from the
  // bottom on a phone and sliding in from the right on a wide screen. The
  // list behind updates as each control changes; the footer only closes.
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type {
    LibraryPosterSize,
    LibraryViewMode,
  } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import type { Snippet } from "svelte";
  import type { IconName } from "#lib/types/icon-name.js";
  import Drawer from "../ui/Drawer.svelte";
  import Icon from "../ui/Icon.svelte";
  import LibraryDisplayPicker from "./LibraryDisplayPicker.svelte";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import SidePanel from "../ui/SidePanel.svelte";
  import Switch from "../ui/Switch.svelte";

  let {
    onclose,
    total,
    savedViews,
    extraLabel,
    extraOptions = [],
    extra = [],
    onExtra,
    ownershipOptions = [],
    ownership = [],
    onOwnership,
    favorites = true,
    favoritesOnly = $bindable(false),
    switches = [],
    sorts,
    sort = $bindable(),
    reversed = $bindable(false),
    display,
    onSelect,
    columns,
    onToggleColumn,
    onResetColumns,
    onReset,
    beside = false,
  }: {
    onclose: () => void;
    /** How many entries the filters match, for the footer's button. */
    total: number;
    /** The library's saved views, as SavedViewBar renders them. */
    savedViews?: Snippet;
    /** The domain's extra filter (media's types, games' platforms), if any. */
    extraLabel?: string;
    extraOptions?: SelectOption[];
    extra?: string[];
    onExtra?: (values: string[]) => void;
    /** How the works are held; none where it isn't kept. */
    ownershipOptions?: SelectOption[];
    ownership?: string[];
    onOwnership?: (values: string[]) => void;
    /** Whether the "favorites only" switch applies (not to a saga). */
    favorites?: boolean;
    favoritesOnly?: boolean;
    /** The domain's own on/off filters, under "favorites only". */
    switches?: {
      key: string;
      label: string;
      /** Its name on the V2's button, where the full one is too long. */
      short?: string;
      icon: IconName;
      hint?: string;
      checked: boolean;
      onChange: (next: boolean) => void;
    }[];
    sorts: SelectOption[];
    sort: string;
    reversed?: boolean;
    /** The display picker; a list with a single look (sagas) has none. */
    display?: {
      mode: LibraryViewMode;
      onMode: (mode: LibraryViewMode) => void;
      posterSize: LibraryPosterSize;
      onPosterSize: (size: LibraryPosterSize) => void;
    };
    /** Enters selection mode; undefined where there's none. */
    onSelect?: () => void;
    /** The table's columns and whether each shows; undefined hides the section. */
    columns?: {
      key: string;
      label: string;
      visible: boolean;
      locked: boolean;
    }[];
    onToggleColumn?: (key: string) => void;
    onResetColumns?: () => void;
    onReset: () => void;
    /** In the page beside the works (V2, wide screens) rather than over them. */
    beside?: boolean;
  } = $props();

  const v2 = isUiV2();
  let drawer = $state<Drawer | null>(null);
  const titleId = "library-filters-title";

  // The drawer animates itself away before calling `onclose`.
  function close() {
    if (drawer) drawer.close();
    else onclose();
  }
</script>

{#snippet heading(label: string)}
  {#if v2}
    <h3 class="mt-5 mb-2 font-semibold">{label}</h3>
  {:else}
    <h3
      class="text-dim text-micro mt-6 mb-2.5 flex items-center gap-3 font-mono font-bold tracking-[0.14em] uppercase">
      {label}<span class="bg-border h-px flex-1"></span>
    </h3>
  {/if}
{/snippet}

{#snippet flag(
  icon: IconName,
  label: string,
  on: boolean,
  onChange: (next: boolean) => void,
  hint?: string,
)}
  <button
    type="button"
    class="chip {beside
      ? 'bg-hover'
      : 'bg-surface-2'} inline-flex min-h-9 items-center gap-1.5"
    class:chip-on={on}
    aria-pressed={on}
    title={hint}
    onclick={() => onChange(!on)}>
    <Icon name={icon} class="h-4 w-4 {on ? 'text-accent' : ''}" />
    {label}
  </button>
{/snippet}

{#snippet choices(
  label: string,
  options: SelectOption[],
  values: string[],
  onChange: (values: string[]) => void,
)}
  {@render heading(label)}
  <div class="flex flex-wrap gap-2" role="group" aria-label={label}>
    {#each options as option (option.value)}
      {@const on = values.includes(option.value)}
      <button
        type="button"
        class="chip {v2
          ? `min-h-9 ${beside ? 'bg-hover' : 'bg-surface-2'}`
          : ''}"
        class:chip-on={on}
        aria-pressed={on}
        onclick={() =>
          onChange(
            on
              ? values.filter((value) => value !== option.value)
              : [...values, option.value],
          )}>
        {option.label}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet body()}
  <div
    class="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 md:pt-5">
    <h2 id={titleId} class="font-display text-xl font-extrabold">
      {m.library_filters_title()}
    </h2>
    <button
      type="button"
      class="btn-icon h-9 w-9 rounded-full"
      aria-label={m.common_close()}
      onclick={close}>
      <Icon name="x" class="h-5 w-5" />
    </button>
  </div>

  <div
    data-drawer-scroll
    class="min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-4 text-sm">
    {@render savedViews?.()}

    {#if extraLabel && (extraOptions.length > 0 || extra.length > 0)}
      {@render choices(extraLabel, extraOptions, extra, (next) =>
        onExtra?.(next),
      )}
    {/if}

    {#if ownershipOptions.length > 0}
      {@render choices(
        m.ownership_title(),
        ownershipOptions,
        ownership,
        (next) => onOwnership?.(next),
      )}
    {/if}

    {#if v2 && (favorites || switches.length > 0)}
      {@render heading(m.library_filters_only())}
      <div class="flex flex-wrap gap-2">
        {#if favorites}
          {@render flag(
            "star",
            m.common_favorites(),
            favoritesOnly,
            (next) => (favoritesOnly = next),
          )}
        {/if}
        {#each switches as item (item.key)}
          {@render flag(
            item.icon,
            item.short ?? item.label,
            item.checked,
            item.onChange,
            item.hint,
          )}
        {/each}
      </div>
    {:else if favorites}
      <label
        class="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span class="font-medium">{m.library_favorites_only()}</span>
        <Switch
          checked={favoritesOnly}
          label={m.library_favorites_only()}
          onChange={(next) => (favoritesOnly = next)} />
      </label>
    {/if}

    {#each v2 ? [] : switches as item (item.key)}
      <label
        class="flex min-h-11 cursor-pointer items-center justify-between gap-3"
        class:mt-4={!favorites}
        class:mt-2={favorites}>
        <span class="flex flex-col">
          <span class="flex items-center gap-2 font-medium">
            {item.label}
          </span>
          {#if item.hint}
            <span class="text-dim text-xs">{item.hint}</span>
          {/if}
        </span>
        <Switch
          checked={item.checked}
          label={item.label}
          onChange={item.onChange} />
      </label>
    {/each}

    {@render heading(m.common_sort_by())}
    <div
      class="grid gap-x-5 {beside ? '' : 'grid-cols-2'}"
      role="radiogroup"
      aria-label={m.common_sort_by()}>
      {#each sorts as option (option.value)}
        {@const on = sort === option.value}
        <button
          type="button"
          role="radio"
          aria-checked={on}
          class="hover:bg-surface-2 -mx-2 flex items-center justify-between gap-3 rounded-lg p-2 text-left transition-colors {on
            ? 'font-semibold'
            : ''}"
          onclick={() => (sort = option.value)}>
          {option.label}
          {#if on}<Icon name="check" class="text-accent h-4.5 w-4.5" />{/if}
        </button>
      {/each}
    </div>
    <SegmentedControl
      class="mt-2"
      label={m.common_reverse_sort()}
      options={[
        { value: "desc", label: `↓ ${m.library_sort_desc()}` },
        { value: "asc", label: `↑ ${m.library_sort_asc()}` },
      ]}
      value={reversed ? "asc" : "desc"}
      onChange={(value) => (reversed = value === "asc")} />

    {#if display && beside}
      {#if display.mode === "cards" || display.mode === "wall"}
        {@render heading(m.library_poster_size())}
        <SegmentedControl
          label={m.library_poster_size()}
          options={[
            { value: "large", label: m.library_size_large() },
            { value: "small", label: m.library_size_small() },
          ]}
          value={display.posterSize}
          onChange={display.onPosterSize} />
      {/if}
    {:else if display}
      {@render heading(m.library_display())}
      <LibraryDisplayPicker {...display} />
    {/if}
    {#if onSelect && !beside}
      <button
        type="button"
        class="hover:bg-surface-2 -mx-2 mt-3 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 text-left transition-colors"
        onclick={() => {
          onSelect();
          close();
        }}>
        {m.library_select_start()}
        <Icon name="chevron-right" class="text-dim h-4.5 w-4.5" />
      </button>
    {/if}

    {#if columns}
      {@render heading(m.library_columns())}
      <div class="flex flex-col">
        {#each columns as column (column.key)}
          <label
            class="flex min-h-10 items-center gap-3 {column.locked
              ? 'text-dim'
              : 'cursor-pointer'}">
            <input
              type="checkbox"
              class="accent-accent h-4 w-4"
              checked={column.visible}
              disabled={column.locked}
              onchange={() => onToggleColumn?.(column.key)} />
            {column.label}
          </label>
        {/each}
      </div>
      <button
        type="button"
        class="link-accent mt-1 font-semibold"
        onclick={onResetColumns}>
        {m.library_columns_reset()}
      </button>
    {/if}
  </div>

  <div
    class="border-border v2:border-t-0 flex shrink-0 items-center gap-2 border-t px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
    <button type="button" class="btn btn-ghost" onclick={onReset}>
      {m.common_reset()}
    </button>
    {#if !beside}
      <button type="button" class="btn btn-primary flex-1" onclick={close}>
        {total === 1
          ? m.library_show_results_one({ count: total })
          : m.library_show_results_many({ count: total })}
      </button>
    {/if}
  </div>
{/snippet}

{#if beside}
  <aside
    aria-labelledby={titleId}
    class="bg-surface sticky top-26 flex max-h-[calc(100dvh-7.5rem)] flex-col rounded-2xl">
    {@render body()}
  </aside>
{:else if layout.compact}
  <Drawer bind:this={drawer} {onclose} labelledby={titleId}>
    {@render body()}
  </Drawer>
{:else}
  <SidePanel {onclose} labelledby={titleId} desktopClass="max-w-sm">
    {@render body()}
  </SidePanel>
{/if}

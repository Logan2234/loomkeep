<script lang="ts" generics="T extends string">
  import { type SelectOption } from "#lib/types/select-option.js";

  // Underlined tab strip. Scrolls sideways rather than wrapping when the tabs
  // outgrow a phone screen — hence the baseline drawn as an inset shadow: a
  // bottom border pulled under the tabs with a negative margin would be
  // clipped by the scroll container. Pair it with TabPanels for the content.
  import { scrollHint } from "#lib/actions/scroll-hint.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import {
    adjacentTab,
    listenTabSwipe,
    slideInFrom,
  } from "#lib/ui/tab-swipe.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { formatNumber } from "#lib/ui/format.js";
  import NewBadge from "../premium/NewBadge.svelte";
  import Icon from "./Icon.svelte";
  import { createSlidingMark } from "./sliding-mark.svelte.js";

  let {
    tabs,
    current,
    onSelect,
    label,
    idPrefix,
    class: className = "",
    swipe = true,
    pills = false,
  }: {
    tabs: (SelectOption<T> & {
      disabled?: boolean;
      disabledReason?: string;
      /** A "Nouveau" pill after the label, see feature-badges.ts. */
      isNew?: boolean;

      icon?: IconName;
      /** After the label in amber, hidden at zero. */
      count?: number;
    })[];
    current: T;
    onSelect: (value: T) => void;
    /** Accessible name of the tab list. */
    label: string;
    /** Ties each tab to its panel: `{idPrefix}-{value}-tab` / `-panel`. */
    idPrefix?: string;
    class?: string;
    /** Sliding across the page moves between tabs on a touch screen. */
    swipe?: boolean;
    /** Chips instead of the underline: the filters. */
    pills?: boolean;
  } = $props();

  const buttons: Partial<Record<T, HTMLButtonElement>> = {};
  let list = $state<HTMLDivElement>();
  /** What the content comes after: the strip, or the bar it shares. */
  const strip = $derived(list?.closest("[data-tabs-bar]") ?? list);

  function* content() {
    for (let el = strip?.nextElementSibling; el; el = el.nextElementSibling) {
      yield el;
    }
  }

  $effect(() => {
    if (!swipe || !layout.compact) return;
    return listenTabSwipe(
      document,
      (step) => {
        const next = adjacentTab(tabs, current, step);
        if (next !== null) onSelect(next);
      },
      {
        targets: content,
        canStep: (step) => adjacentTab(tabs, current, step) !== null,
      },
    );
  });

  // On a phone, what follows the strip slides in from the tab's side.
  let shown = current;
  $effect(() => {
    if (current === shown) return;
    const index = (value: T) => tabs.findIndex((tab) => tab.value === value);
    const side = index(current) > index(shown) ? 1 : -1;
    shown = current;
    if (layout.compact) slideInFrom(side, content());
  });

  const mark = createSlidingMark(
    () => (pills ? null : list),
    () => (tabs.length > 0 ? buttons[current] : null),
  );

  // Where the underline would go, under the tab being pointed at.
  const HINT =
    "hover:text-fg after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:scale-x-0 after:bg-(--surface-2-hover) after:transition-[scale] after:duration-200 hover:after:scale-x-100";
  // The strip clips what sticks out of it: a tab draws its own focus ring,
  // and the strip leaves it room on both sides.
  const RING =
    "relative before:pointer-events-none before:absolute before:-inset-x-1.5 before:top-0 before:bottom-1.5 before:rounded-md before:-outline-offset-2 before:outline-accent focus-visible:outline-none! focus-visible:before:outline-2";
</script>

<div
  bind:this={list}
  use:scrollHint={current}
  class="no-scrollbar relative flex overflow-x-auto {pills
    ? 'gap-0.5'
    : '-mx-2 gap-6 px-2 shadow-none '} {className}"
  role="tablist"
  aria-label={label}>
  {#each tabs as tab (tab.value)}
    <button
      bind:this={buttons[tab.value]}
      type="button"
      role="tab"
      id={idPrefix ? `${idPrefix}-${tab.value}-tab` : undefined}
      aria-controls={idPrefix ? `${idPrefix}-${tab.value}-panel` : undefined}
      aria-selected={current === tab.value}
      disabled={tab.disabled}
      title={tab.disabled ? tab.disabledReason : undefined}
      class="shrink-0 disabled:cursor-not-allowed disabled:opacity-40 {tab.icon
        ? 'inline-flex items-center gap-1.5'
        : ''} {pills
        ? current === tab.value
          ? 'chip chip-on'
          : 'chip'
        : `border-b-2 border-transparent pb-2.5 text-sm font-bold whitespace-nowrap transition-colors duration-200 ${RING} ${
            current === tab.value ? 'text-fg' : `text-dim ${HINT}`
          }`}"
      onclick={() => onSelect(tab.value)}>
      {#if tab.icon}<Icon name={tab.icon} class="h-4.5 w-4.5" />{/if}
      {tab.label}
      {#if tab.count}
        <span class="text-accent ml-1 tabular-nums">
          {formatNumber(tab.count)}
        </span>
      {/if}
      {#if tab.isNew}
        <span class="ml-1"><NewBadge /></span>
      {/if}
    </button>
  {/each}

  {#if mark.place}
    <span
      aria-hidden="true"
      class="bg-accent pointer-events-none absolute bottom-0 left-0 h-0.5 {mark.animate
        ? 'transition-[transform,width] duration-300 ease-out'
        : ''}"
      style:width={`${mark.place.width}px`}
      style:transform={`translateX(${mark.place.left}px)`}></span>
  {/if}
</div>

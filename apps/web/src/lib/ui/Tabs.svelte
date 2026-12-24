<script lang="ts" generics="T extends string">
  import { type SelectOption } from "#lib/types/select-option.js";

  // Underlined tab strip. Scrolls sideways rather than wrapping when the tabs
  // outgrow a phone screen — hence the baseline drawn as an inset shadow: a
  // bottom border pulled under the tabs with a negative margin would be
  // clipped by the scroll container. Pair it with TabPanels for the content.
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { adjacentTab, listenTabSwipe } from "#lib/ui/tab-swipe.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { formatNumber } from "#lib/ui/format.js";
  import NewBadge from "../premium/NewBadge.svelte";
  import Icon from "./Icon.svelte";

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
      /** V2 only. */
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
    /** Chips instead of the underline: the V2's filters. */
    pills?: boolean;
  } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();
  const buttons: Partial<Record<T, HTMLButtonElement>> = {};
  let list = $state<HTMLDivElement>();
  /** What the content comes after: the strip, or the bar it shares. */
  const strip = $derived(list?.closest("[data-tabs-bar]") ?? list);

  $effect(() => {
    if (!swipe || !layout.compact) return;
    return listenTabSwipe(
      document,
      (step) => {
        const next = adjacentTab(tabs, current, step);
        if (next !== null) onSelect(next);
      },
      {
        targets: function* () {
          for (
            let el = strip?.nextElementSibling;
            el;
            el = el.nextElementSibling
          ) {
            yield el;
          }
        },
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
    if (reduced || !layout.compact) return;
    for (let el = strip?.nextElementSibling; el; el = el.nextElementSibling) {
      el.animate(
        [
          { opacity: 0, transform: `translateX(${side * 16}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
  });

  // One underline that slides to the active tab, rather than one per tab.
  let indicator = $state<{ left: number; width: number } | null>(null);
  // Off until the first placement has painted, so the underline doesn't
  // sweep in from the left edge when the page loads.
  let animate = $state(false);

  function place() {
    const button = buttons[current];
    if (button) {
      indicator = { left: button.offsetLeft, width: button.offsetWidth };
    }
  }

  $effect(() => {
    void tabs.length;
    place();
  });

  $effect(() => {
    if (!indicator || animate || reduced) return;
    const frame = requestAnimationFrame(() => (animate = true));
    return () => cancelAnimationFrame(frame);
  });

  // Tab widths change once web fonts load and when labels change language.
  $effect(() => {
    void tabs.length;
    const observer = new ResizeObserver(place);
    for (const button of Object.values<HTMLButtonElement | undefined>(
      buttons,
    )) {
      if (button) observer.observe(button);
    }
    return () => observer.disconnect();
  });
</script>

<div
  bind:this={list}
  class="no-scrollbar relative flex overflow-x-auto {pills
    ? 'gap-0.5'
    : 'v2:shadow-none gap-6 shadow-[inset_0_-1px_0_var(--color-border)]'} {className}"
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
      class="shrink-0 disabled:cursor-not-allowed disabled:opacity-40 {v2 &&
      tab.icon
        ? 'inline-flex items-center gap-1.5'
        : ''} {pills
        ? current === tab.value
          ? 'chip chip-on'
          : 'chip'
        : `border-b-2 border-transparent pb-2.5 text-sm font-bold whitespace-nowrap transition-colors duration-200 ${
            current === tab.value ? 'text-fg' : 'text-dim'
          }`}"
      onclick={() => onSelect(tab.value)}>
      {#if v2 && tab.icon}<Icon name={tab.icon} class="h-4.5 w-4.5" />{/if}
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

  {#if indicator && !pills}
    <span
      aria-hidden="true"
      class="bg-accent pointer-events-none absolute bottom-0 left-0 h-0.5 {animate
        ? 'transition-[transform,width] duration-300 ease-out'
        : ''}"
      style:width={`${indicator.width}px`}
      style:transform={`translateX(${indicator.left}px)`}></span>
  {/if}
</div>

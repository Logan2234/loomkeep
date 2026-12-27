<script lang="ts">
  import { layout } from "#lib/shell/layout.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { scale } from "svelte/transition";
  import type { EpisodeTab } from "./episodes";

  // The seasons: a name, how far along, a thin bar. Names shorten to
  // "S3" once the row would no longer hold them in full.
  let {
    tabs,
    active,
    tracked,
    selected,
    title,
    shortTitle,
    onSelect,
    onGoTo,
  }: {
    tabs: EpisodeTab[];
    active: string | null;
    tracked: boolean;
    selected: ReadonlySet<string>;
    /** "Season 3", "1–100". */
    title: (tab: EpisodeTab) => string;
    /** "S3", "1–100". */
    shortTitle: (tab: EpisodeTab) => string;
    onSelect: (key: string) => void;
    /** Long enough to be cut in slices: a way to jump to an episode. */
    onGoTo?: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  let list = $state<HTMLElement>();
  let short = $state(false);
  /** What the full names need, known once they have been laid out. */
  let fullWidth = 0;
  let canLeft = $state(false);
  let canRight = $state(false);
  const overflowing = $derived(canLeft || canRight);

  function measure() {
    if (!list) return;
    if (!short) fullWidth = list.scrollWidth;
    short = fullWidth > list.clientWidth + 1;
    canLeft = list.scrollLeft > 1;
    canRight = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
  }

  $effect(() => {
    const row = list;
    if (!row) return;
    void tabs;
    void short;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  });

  // Keeps the open tab centred, inside the row only: never scrolls the page.
  $effect(() => {
    void short;
    const row = list;
    const tab = active
      ? row?.querySelector<HTMLElement>(`[data-tab="${active}"]`)
      : null;
    if (!row || !tab) return;
    row.scrollTo?.({
      left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  });

  function scrollRow(side: -1 | 1) {
    if (!list) return;
    list.scrollBy({
      left: side * list.clientWidth * 0.7,
      behavior: reduced ? "auto" : "smooth",
    });
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const at = tabs.findIndex((t) => t.key === active);
    const next = tabs[at + (e.key === "ArrowLeft" ? -1 : 1)];
    if (!next) return;
    e.preventDefault();
    onSelect(next.key);
    list?.querySelector<HTMLElement>(`[data-tab="${next.key}"]`)?.focus();
  }
</script>

{#snippet arrow(side: -1 | 1, enabled: boolean)}
  <button
    type="button"
    class="btn-icon self-center"
    disabled={!enabled}
    aria-label={side < 0 ? m.common_previous() : m.common_next()}
    onclick={() => scrollRow(side)}>
    <Icon name={side < 0 ? "chevron-left" : "chevron-right"} class="h-5 w-5" />
  </button>
{/snippet}

<div class="flex min-w-0 items-stretch gap-1">
  {#if onGoTo}
    <button
      type="button"
      class="stage-icon self-center font-bold"
      aria-label={m.media_goto_open()}
      title={m.media_goto_open()}
      onclick={onGoTo}>
      #
    </button>
  {/if}
  {#if !layout.compact && overflowing}{@render arrow(-1, canLeft)}{/if}
  <div
    bind:this={list}
    onscroll={measure}
    role="tablist"
    tabindex="-1"
    aria-label={m.media_episodes()}
    class="ring-inside relative flex min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto md:gap-1"
    onkeydown={onKeydown}>
    {#each tabs as tab (tab.key)}
      {@const open = tab.key === active}
      {@const total = tab.episodes.length}
      {@const watched = tab.episodes.filter((e) => e.seen).length}
      {@const ticked = tab.episodes.filter(
        (e) => e.id && selected.has(e.id),
      ).length}
      <button
        type="button"
        role="tab"
        data-tab={tab.key}
        aria-selected={open}
        aria-label={`${title(tab)}, ${
          tracked
            ? m.work_count_of({ count: watched, total })
            : m.media_season_episode_count({ count: total })
        }`}
        tabindex={open ? 0 : -1}
        class="relative shrink-0 rounded-[10px] px-2.5 py-2 text-left transition-colors duration-150 md:px-3 {open
          ? 'bg-surface-2'
          : 'hover:bg-surface'}"
        onclick={() => onSelect(tab.key)}>
        <span
          class="block max-w-40 truncate text-sm leading-tight font-semibold {open
            ? ''
            : 'text-soft'}">
          {short ? shortTitle(tab) : title(tab)}
        </span>
        <span class="text-dim mt-0.5 block text-xs whitespace-nowrap">
          {tracked
            ? m.work_count_of({
                count: formatNumber(watched),
                total: formatNumber(total),
              })
            : m.media_season_episodes_short({ count: total })}
        </span>
        {#if tracked}
          <span
            class="mt-1.5 block h-1 overflow-hidden rounded-full {open
              ? 'bg-fg/12'
              : 'bg-(--rail)'}">
            <span
              class="block h-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none {watched ===
              total
                ? 'bg-success'
                : 'bg-btn'}"
              style:transform="scaleX({watched / total})"></span>
          </span>
        {/if}
        {#if ticked > 0}
          <span
            class="bg-accent text-accent-fg absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.65rem] font-bold"
            transition:scale={{ duration: reduced ? 0 : 150, start: 0.95 }}>
            {ticked}
          </span>
        {/if}
      </button>
    {/each}
  </div>
  {#if !layout.compact && overflowing}{@render arrow(1, canRight)}{/if}
</div>

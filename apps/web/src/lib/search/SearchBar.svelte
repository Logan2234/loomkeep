<script lang="ts">
  import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { type SelectOption } from "#lib/types/select-option.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { Domain, type MediaType } from "@loomkeep/shared/enums";
  import type { SearchTab } from "./SearchHeader.svelte";

  // V1: the search's field under its domains' tabs. The V2 has SearchHeader.
  let {
    query = $bindable(),
    placeholder,
    tabs,
    current,
    accent,
    mediaType = $bindable(),
    bookMode = $bindable(),
    onSelect,
    onkeydown,
    scan,
  }: {
    query: string;
    placeholder: string;
    /** Empty where there's nothing to choose from. */
    tabs: (SearchTab & { isNew?: boolean })[];
    current: string;
    /** The domain's colour, or the app's outside of one. */
    accent: string;
    mediaType: MediaType | undefined;
    bookMode: "title" | "isbn";
    onSelect: (tab: string) => void;
    onkeydown: (event: KeyboardEvent) => void;
    /** A barcode reader, where the device has one. */
    scan: { label: string; disabled: boolean; onclick: () => void } | null;
  } = $props();

  // The sous-filtre lives inside the bar itself (right edge), not below it —
  // Musique has no search-by criteria of its own yet.
  const TYPE_OPTIONS = [
    { label: m.common_all(), value: undefined },
    ...MEDIA_TYPE_OPTIONS,
  ];
  const BOOK_MODE_OPTIONS: SelectOption<typeof bookMode>[] = [
    { label: m.common_title(), value: "title" },
    { label: m.book_isbn(), value: "isbn" },
  ];

  let filterOpen = $state(false);
  let filterBtnEl = $state<HTMLButtonElement | null>(null);
  let filterMenuEl = $state<HTMLDivElement | null>(null);

  const hasFilter = $derived(
    current === Domain.MEDIA || current === Domain.BOOKS,
  );
  const filterLabel = $derived(
    current === Domain.MEDIA
      ? (TYPE_OPTIONS.find((o) => o.value === mediaType)?.label ??
          m.common_all())
      : (BOOK_MODE_OPTIONS.find((o) => o.value === bookMode)?.label ??
          m.common_title()),
  );

  function closeFilter() {
    filterOpen = false;
  }

  // The filter menu is domain-specific — a stale open menu from the previous
  // domain would show the wrong options for a frame.
  $effect(() => {
    void current;
    filterOpen = false;
  });

  $effect(() => {
    if (!filterOpen) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (filterMenuEl?.contains(target) || filterBtnEl?.contains(target)) {
        return;
      }
      closeFilter();
    }
    function onKeydown(e: KeyboardEvent) {
      if (e.key === "Escape") closeFilter();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });
</script>

<div class="guichet mb-5" style:--domain-accent={accent}>
  {#if tabs.length > 0}
    <div class="guichet-tabs no-scrollbar">
      {#each tabs as tab (tab.value)}
        <button
          type="button"
          class="guichet-tab"
          class:guichet-tab-active={current === tab.value}
          onclick={() => onSelect(tab.value)}>
          <Icon name={tab.icon} class="h-3.5 w-3.5" />
          {tab.label}
          {#if tab.soon}
            <span class="guichet-tab-soon">{m.common_coming_soon()}</span>
          {/if}
          {#if tab.isNew}
            <NewBadge />
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="guichet-bar" class:guichet-bar-solo={tabs.length === 0}>
    <Icon name="search" class="text-dim h-5 w-5 shrink-0" />
    <div class="guichet-input-wrap">
      <input
        type="search"
        name="query"
        data-tab-focus
        aria-label={placeholder}
        enterkeyhint="search"
        {placeholder}
        bind:value={query}
        {onkeydown}
        class="guichet-input" />

      {#if tabs.length > 0}
        <!-- Overlaid, not a flex sibling — as a real layout child it would
           steal width (and thus click area) from the input even while
           invisible, leaving a dead zone that doesn't focus it. -->
        <span class="guichet-hint hidden items-center gap-1 md:flex">
          <kbd>Tab</kbd>
          {m.search_domain_switch_hint()}
        </span>
      {/if}
    </div>

    {#if hasFilter}
      <div class="guichet-filter">
        <button
          type="button"
          bind:this={filterBtnEl}
          class="guichet-filter-btn"
          aria-expanded={filterOpen}
          onclick={() => (filterOpen = !filterOpen)}>
          {filterLabel}
          <Icon name="chevron-down" class="h-3 w-3" />
        </button>
        {#if filterOpen}
          <div bind:this={filterMenuEl} class="guichet-filter-menu shadow-xl">
            {#if current === Domain.MEDIA}
              {#each TYPE_OPTIONS as opt (opt.label)}
                <button
                  type="button"
                  class="guichet-filter-option"
                  class:guichet-filter-option-active={mediaType === opt.value}
                  onclick={() => {
                    mediaType = opt.value;
                    closeFilter();
                  }}>
                  {opt.label}
                </button>
              {/each}
            {:else if current === Domain.BOOKS}
              {#each BOOK_MODE_OPTIONS as opt (opt.label)}
                <button
                  type="button"
                  class="guichet-filter-option"
                  class:guichet-filter-option-active={bookMode === opt.value}
                  onclick={() => {
                    bookMode = opt.value;
                    closeFilter();
                  }}>
                  {opt.label}
                </button>
              {/each}
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    {#if scan}
      <button
        type="button"
        class="guichet-scan-btn"
        aria-label={scan.label}
        disabled={scan.disabled}
        onclick={scan.onclick}>
        <Icon name="camera" class="h-4 w-4" />
      </button>
    {/if}
  </div>
</div>

<style>
  /* "Le Guichet" — domain tabs sit like ticket stubs above the bar; the
     active one lifts and hands its color down as the bar's top edge, so the
     two read as one connected control instead of a filter row plus a
     separate input. */
  .guichet-tabs {
    display: flex;
    gap: 0.25rem;
    /* Padding gives the active tab's -2px lift *and* the global focus ring
       (2px outline + 2px offset = 4px, 6px on top where the lift adds to
       it) room to sit in without being clipped by `overflow-x: auto`, which
       forces the y-axis to clip too (CSS overflow computes the other axis
       to `auto` once one axis isn't `visible`). */
    padding: 6px 0 4px;
    /* Nothing on the sides: tabs that overflow stop at the bar's own edges,
       which is why their focus ring is inset. */
    margin: -6px 0 -4px;
    overflow-x: auto;
  }

  .guichet-tab:focus-visible {
    outline-offset: -2px;
  }

  .guichet-tab {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    position: relative;
    white-space: nowrap;
    border: 1px solid var(--border);
    border-bottom: none;
    border-radius: 0.625rem 0.625rem 0 0;
    background: var(--surface-2);
    color: var(--dim);
    padding: 0.5rem 0.75rem;
    font-size: 0.8rem;
    font-weight: 600;
    transition:
      color 0.2s ease,
      transform 0.15s ease;
  }

  /* On a phone the stubs share the row instead of running off its edge; they
     still scroll if a language's labels can't fit. */
  @media (max-width: 639px) {
    .guichet-tab {
      flex: 1 0 auto;
      justify-content: center;
      padding-inline: 0.4rem;
      font-size: 0.75rem;
    }

    .guichet-tab :global(svg) {
      display: none;
    }
  }

  .guichet-tab-active {
    background: var(--surface);
    color: var(--domain-accent);
    transform: translateY(-2px);
    box-shadow: 0 -2px 0 var(--domain-accent) inset;
  }

  .guichet-tab-soon {
    font-family: var(--font-mono);
    font-size: 0.55rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: var(--border);
    color: var(--dim);
    border-radius: 999px;
    padding: 0.1rem 0.35rem;
  }

  .guichet-bar {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border: 1px solid var(--border);
    border-top: 2.5px solid var(--domain-accent);
    border-radius: 0 0.875rem 0.875rem 0.875rem;
    background: var(--surface);
    padding: 0 0.5rem 0 1rem;
    transition:
      border-color 0.2s ease,
      border-top-color 0.25s ease,
      box-shadow 0.2s ease;
  }

  /* Focus state — the bar itself picks up the domain's color, not just the
     top edge, so typing reads as clearly "in" the control. Keyed off the
     *input's* own focus specifically (`:has()`), not `:focus-within` — the
     filter button also lives inside the bar and has its own focus/hover
     affordance, it shouldn't also light up the whole bar as if typing. */
  .guichet-bar:has(.guichet-input:focus) {
    border-color: var(--domain-accent);
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--domain-accent) 16%, transparent);
  }

  .guichet-bar-solo {
    border-radius: 0.875rem;
  }

  .guichet-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }

  .guichet-input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    padding: 0.85rem 0;
    font-size: 0.95rem;
    color: var(--fg);
  }

  .guichet-input::placeholder {
    color: var(--dim);
  }

  /* The sous-filtre (type/mode) — a pill button flush inside the bar's
     right edge, opening a small menu, rather than a separate row of chips. */
  .guichet-filter {
    position: relative;
    flex: none;
  }

  .guichet-filter-btn {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    white-space: nowrap;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--fg);
    padding: 0.4rem 0.65rem;
    font-size: 0.78rem;
    font-weight: 600;
    transition: border-color 0.2s ease;
  }

  @media (hover: hover) {
    .guichet-filter-btn:hover {
      border-color: var(--domain-accent);
    }
  }

  .guichet-filter-menu {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 20;
    display: grid;
    gap: 0.1rem;
    min-width: 9.5rem;
    border: 1px solid var(--border);
    border-radius: 0.75rem;
    background: var(--surface);
    padding: 0.35rem;
  }

  .guichet-filter-option {
    text-align: left;
    border: none;
    border-radius: 0.5rem;
    background: none;
    color: var(--dim);
    padding: 0.45rem 0.6rem;
    font-size: 0.82rem;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  @media (hover: hover) {
    .guichet-filter-option:hover {
      background: var(--surface-2);
      color: var(--fg);
    }
  }

  .guichet-filter-option-active {
    color: var(--domain-accent);
    font-weight: 600;
  }

  /* ISBN barcode scan trigger — mobile only, and only when the browser
     actually supports BarcodeDetector (see `createBarcodeScan`). */
  .guichet-scan-btn {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.1rem;
    height: 2.1rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--dim);
    transition:
      color 0.2s ease,
      border-color 0.2s ease;
  }

  @media (hover: hover) {
    .guichet-scan-btn:not(:disabled):hover {
      color: var(--fg);
      border-color: var(--domain-accent);
    }
  }

  /* Overlaid on the input's right edge, inside the bar, and only shown
     while the *input itself* has focus (not the filter button, which also
     sits inside the bar) — keyed off `.guichet-input:focus` via the
     adjacent-sibling combinator, no JS state needed. Absolutely positioned
     (not a flex sibling) so it never steals click area from the input
     underneath, even while invisible. */
  .guichet-hint {
    position: absolute;
    right: 0;
    top: 50%;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--dim);
    opacity: 0;
    transform: translate(-4px, -50%);
    transition:
      opacity 0.2s ease,
      transform 0.2s ease;
    pointer-events: none;
  }

  .guichet-input:focus + .guichet-hint {
    opacity: 1;
    transform: translate(0, -50%);
  }

  .guichet-hint kbd {
    font-family: inherit;
    border: 1px solid var(--border);
    border-bottom-width: 2px;
    border-radius: 4px;
    padding: 0.03rem 0.28rem;
    background: var(--surface-2);
  }

  @media (prefers-reduced-motion: reduce) {
    .guichet-tab-active {
      transform: none;
    }
    /* Keep the vertical centering (translateY), just drop the slide-in. */
    .guichet-hint,
    .guichet-input:focus + .guichet-hint {
      transform: translateY(-50%);
    }
  }
</style>

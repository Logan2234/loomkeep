<script lang="ts" module>
  import type { IconName } from "#lib/types/icon-name.js";

  export interface SearchTab {
    value: string;
    label: string;
    icon: IconName;
    /** A planned domain, not searchable yet. */
    soon?: boolean;
  }
</script>

<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";

  // The V2 search's field, which stands for the page's title, and the domains
  // under it.
  let {
    query = $bindable(),
    placeholder,
    tabs,
    current,
    onSelect,
    onkeydown,
    scan,
  }: {
    query: string;
    placeholder: string;
    tabs: SearchTab[];
    current: string;
    onSelect: (tab: string) => void;
    onkeydown: (event: KeyboardEvent) => void;
    /** A barcode reader, where the device has one. */
    scan: { label: string; disabled: boolean; onclick: () => void } | null;
  } = $props();

  let input = $state<HTMLInputElement>();
  let strip = $state<HTMLElement>();

  // Several domains don't fit a phone: the one in use comes into view.
  $effect(() => {
    void current;
    const chip = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!strip || !chip) return;
    strip.scrollTo?.({
      left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  });
</script>

<h1 class="sr-only">{m.common_search()}</h1>

<!-- The bell floats at the end of the field's line on a wide screen. -->
<div class="mb-7 md:mb-9 md:max-2xl:mr-14">
  <div
    class="bg-surface inset-ring-border focus-within:inset-ring-btn flex h-14 items-center gap-3 rounded-2xl pr-2 pl-4 inset-ring transition-shadow duration-150 md:h-16 md:gap-4 md:pr-3 md:pl-5">
    <Icon name="search" class="text-dim h-6 w-6 shrink-0" />
    <input
      bind:this={input}
      type="search"
      name="query"
      data-tab-focus
      aria-label={placeholder}
      enterkeyhint="search"
      autocomplete="off"
      {placeholder}
      bind:value={query}
      {onkeydown}
      class="placeholder:text-dim font-display h-full min-w-0 flex-1 bg-transparent text-xl font-bold placeholder:font-sans placeholder:text-base placeholder:font-normal md:text-2xl md:placeholder:text-lg [&::-webkit-search-cancel-button]:hidden" />
    {#if query}
      <button
        type="button"
        class="btn-icon h-10 w-10"
        aria-label={m.common_clear()}
        title={m.common_clear()}
        onclick={() => {
          query = "";
          input?.focus();
        }}>
        <Icon name="x" class="h-5 w-5" />
      </button>
    {/if}
    {#if scan}
      <button
        type="button"
        class="btn-icon h-10 w-10"
        aria-label={scan.label}
        title={scan.label}
        disabled={scan.disabled}
        onclick={scan.onclick}>
        <Icon name="camera" class="h-5.5 w-5.5" />
      </button>
    {/if}
  </div>

  {#if tabs.length > 1}
    <div class="mt-3 flex items-center gap-4">
      <div
        bind:this={strip}
        class="no-scrollbar relative -mx-5 flex min-w-0 gap-1 overflow-x-auto px-3 py-1 md:mx-0 md:-ml-1 md:flex-wrap md:px-0"
        role="group"
        aria-label={m.search_domains()}>
        {#each tabs as tab (tab.value)}
          {@const on = tab.value === current}
          <button
            type="button"
            class="chip inline-flex shrink-0 items-center gap-1.5"
            class:chip-on={on}
            aria-pressed={on}
            onclick={() => onSelect(tab.value)}>
            <Icon name={tab.icon} class="h-4.5 w-4.5" />
            {tab.label}
            {#if tab.soon}
              <span class="text-dim text-xs font-medium">
                {m.common_coming_soon()}
              </span>
            {/if}
          </button>
        {/each}
      </div>
      <p class="text-dim ml-auto hidden shrink-0 text-xs lg:block">
        <kbd class="font-sans font-semibold">Tab</kbd>
        {m.search_domain_switch_hint()}
      </p>
    </div>
  {/if}
</div>

<style>
  /* The frame around it shows the focus: a Tailwind outline utility can't beat
     the global :focus-visible rule. */
  input {
    outline: none;
  }
</style>

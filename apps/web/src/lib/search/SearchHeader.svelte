<script lang="ts" module>
  import type { IconName } from "#lib/types/icon-name.js";

  export interface SearchTab {
    value: string;
    label: string;
    icon: IconName;
    /** The field's colour while it is open: the domain's. */
    color: string;
    /** What the empty field suggests, in turn: "a film", "a series". */
    examples: string[];
    /** A planned domain, not searchable yet. */
    soon?: boolean;
  }
</script>

<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade, fly } from "svelte/transition";

  // The V2 search's field, which stands for the page's title, and the domains
  // under it. A light spreads behind it as it is used: amber, or the domain's
  // colour, then the colours of the best match.
  let {
    query = $bindable(),
    placeholder,
    tabs,
    current,
    busy,
    lightUrl,
    onSelect,
    onkeydown,
    scan,
  }: {
    query: string;
    placeholder: string;
    tabs: SearchTab[];
    current: string;
    /** An answer is on its way. */
    busy: boolean;
    /** The best match's cover, whose colours the light takes. */
    lightUrl: string | null;
    onSelect: (tab: string) => void;
    onkeydown: (event: KeyboardEvent) => void;
    /** A barcode reader, where the device has one. */
    scan: { label: string; disabled: boolean; onclick: () => void } | null;
  } = $props();

  const EXAMPLE_MS = 2600;
  const reduced = prefersReducedMotion();
  const ms = (duration: number) => (reduced ? 0 : duration);

  let input = $state<HTMLInputElement>();
  let strip = $state<HTMLElement>();

  const tab = $derived(tabs.find((x) => x.value === current) ?? tabs[0]);
  const examples = $derived(tab?.examples ?? []);
  let turn = $state(0);
  const example = $derived(examples[turn % examples.length]);
  $effect(() => {
    void current;
    turn = 0;
    if (query || reduced || examples.length < 2) return;
    const timer = setInterval(() => turn++, EXAMPLE_MS);
    return () => clearInterval(timer);
  });

  // The ground under the open domain slides from one to the next.
  let ground = $state<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  let stripWidth = $state(0);
  $effect(() => {
    void current;
    void tabs;
    void stripWidth;
    const chip = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!strip || !chip) return;
    ground = {
      left: chip.offsetLeft,
      top: chip.offsetTop,
      width: chip.offsetWidth,
      height: chip.offsetHeight,
    };
    // Several domains don't fit a phone: the open one comes into view.
    strip.scrollTo?.({
      left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  });

  // The light leans towards the pointer.
  let lean = $state(30);
  function follow(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (event.pointerType === "touch") return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    lean = ((event.clientX - left) / width) * 100;
  }
</script>

<h1 class="sr-only">{m.common_search()}</h1>

<!-- The bell floats at the end of the field's line on a wide screen. -->
<div class="mb-7 md:mb-9 md:max-2xl:mr-14">
  <div
    class="field-zone relative isolate"
    style:--c={tab?.color ?? "var(--btn)"}
    style:--lean="{lean}%"
    role="presentation"
    onpointermove={follow}>
    <div class="light" class:lit={!!lightUrl} aria-hidden="true">
      {#key lightUrl}
        {#if lightUrl}
          <img
            src={lightUrl}
            alt=""
            in:fade={{ duration: ms(600) }}
            out:fade={{ duration: ms(300) }} />
        {/if}
      {/key}
    </div>
    <div
      class="field bg-surface relative flex h-14 items-center gap-3 rounded-2xl pr-2 pl-4 md:h-16 md:gap-4 md:pr-3 md:pl-5">
      <span
        class="relative h-6 w-6 shrink-0 text-(--c) transition-colors duration-200">
        {#each tabs as option (option.value)}
          <span class="glass" class:on={option === tab}>
            <Icon name={option.icon} class="h-6 w-6" />
          </span>
        {/each}
      </span>
      <span class="relative h-full min-w-0 flex-1">
        <input
          bind:this={input}
          type="search"
          name="query"
          data-tab-focus
          aria-label={placeholder}
          enterkeyhint="search"
          autocomplete="off"
          bind:value={query}
          {onkeydown}
          class="font-display h-full w-full bg-transparent text-xl font-bold md:text-2xl [&::-webkit-search-cancel-button]:hidden" />
        {#if !query}
          <span
            class="text-dim pointer-events-none absolute inset-0 flex items-center gap-[0.3em] overflow-hidden whitespace-nowrap md:text-lg"
            aria-hidden="true">
            {#if example}
              {m.search_for()}
              <span class="relative">
                {#key example}
                  <span
                    class="text-soft inline-block font-semibold"
                    in:fly={{ y: 14, duration: ms(260), delay: ms(160) }}
                    out:fly={{ y: -14, duration: ms(160) }}>
                    {example}…
                  </span>
                {/key}
              </span>
            {:else}
              {placeholder}
            {/if}
          </span>
        {/if}
      </span>
      {#if query}
        <button
          type="button"
          class="btn-icon h-10 w-10"
          aria-label={m.common_clear()}
          title={m.common_clear()}
          in:fade={{ duration: ms(120) }}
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
      <span class="run" class:running={busy} aria-hidden="true"></span>
    </div>
  </div>

  {#if tabs.length > 1}
    <div class="mt-3 flex items-center gap-4">
      <div
        bind:this={strip}
        bind:clientWidth={stripWidth}
        class="no-scrollbar relative isolate -mx-5 flex min-w-0 gap-1 overflow-x-auto px-3 py-1 md:mx-0 md:-ml-1 md:flex-wrap md:px-0"
        role="group"
        aria-label={m.search_domains()}>
        {#if ground}
          <span
            class="bg-surface-2 pointer-events-none absolute top-0 left-0 -z-1 rounded-[10px] transition-[transform,width] duration-300 ease-out motion-reduce:transition-none"
            style:width={`${ground.width}px`}
            style:height={`${ground.height}px`}
            style:transform={`translate(${ground.left}px, ${ground.top}px)`}
            aria-hidden="true"></span>
        {/if}
        {#each tabs as option (option.value)}
          {@const on = option.value === current}
          <button
            type="button"
            class="chip inline-flex shrink-0 items-center gap-1.5 {on
              ? 'text-fg hover:bg-transparent!'
              : ''}"
            aria-pressed={on}
            onclick={() => onSelect(option.value)}>
            <Icon name={option.icon} class="h-4.5 w-4.5" />
            {option.label}
            {#if option.soon}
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
  .field {
    box-shadow: inset 0 0 0 1px var(--border);
    transition: box-shadow 250ms ease-out;
  }

  .field:focus-within {
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 80%, transparent);
  }

  /* The frame around it shows the focus: a Tailwind outline utility can't beat
     the global :focus-visible rule. */
  input {
    outline: none;
  }

  /* One domain's icon turns away as the next one turns in. */
  .glass {
    position: absolute;
    inset: 0;
    opacity: 0;
    transform: scale(0.4) rotate(-40deg);
    transition:
      transform 350ms cubic-bezier(0.3, 1.4, 0.5, 1),
      opacity 200ms ease-out;
  }

  .glass.on {
    opacity: 1;
    transform: none;
  }

  .light {
    position: absolute;
    inset: -0.375rem 2% -0.875rem;
    z-index: -1;
    overflow: hidden;
    border-radius: 2.5rem;
    background: radial-gradient(
      60% 100% at var(--lean) 60%,
      var(--c),
      transparent 72%
    );
    opacity: 0;
    filter: blur(26px);
    transform: scaleX(0.7);
    transition:
      opacity 500ms ease-out,
      transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1);
    pointer-events: none;
  }

  .light img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: saturate(1.5);
  }

  .field-zone:focus-within .light {
    opacity: 0.55;
    transform: none;
  }

  .field-zone .light.lit {
    opacity: 0.6;
    transform: none;
  }

  .run {
    position: absolute;
    inset: auto 1.125rem 0;
    height: 2px;
    overflow: hidden;
    border-radius: 2px;
    opacity: 0;
    transition: opacity 200ms ease-out;
  }

  .running {
    opacity: 1;
  }

  .run::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 35%;
    background: linear-gradient(90deg, transparent, var(--c), transparent);
    animation: run 1s ease-in-out infinite;
    animation-play-state: paused;
  }

  .running::after {
    animation-play-state: running;
  }

  @keyframes run {
    from {
      transform: translateX(-110%);
    }

    to {
      transform: translateX(330%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .glass,
    .light {
      transition: none;
    }

    .run::after {
      width: 100%;
      animation: none;
    }
  }
</style>

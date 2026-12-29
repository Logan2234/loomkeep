<script lang="ts">
  import { longpress } from "#lib/actions/longpress.js";
  import { m } from "#lib/paraglide/messages.js";
  import { tick, type Snippet } from "svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { CarouselItem } from "#lib/ui/carousel.js";
  import Carousel from "../ui/Carousel.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "./Poster.svelte";
  import WorkSheet from "./WorkSheet.svelte";

  let {
    title,
    items,
    more,
    heading,
    square = false,
    loading = false,
  }: {
    title: string;
    /** Replaces the heading; `title` still names the carousel. */
    heading?: Snippet;
    items: CarouselItem[];
    /** A link to the page listing them all. */
    more?: { href: string; label: string };
    /** Album covers: square rather than a poster's 2:3. */
    square?: boolean;
    /** Asked after the page: keeps the row's place until it answers. */
    loading?: boolean;
  } = $props();

  /** The work whose poster was held down, on a phone. */
  let held = $state<CarouselItem | null>(null);
  let carousel = $state<{ scrollToStart: () => void }>();
  // Other items, as when another franchise is picked, start from the left.
  $effect(() => {
    void items;
    void tick().then(() => carousel?.scrollToStart());
  });
</script>

{#if loading && items.length === 0}
  <section class="mt-0">
    <h2 class="font-display mb-3 text-xl font-bold">{title}</h2>
    <div role="status" aria-busy="true">
      <span class="sr-only">{m.common_loading()}</span>
      <div aria-hidden="true" class="flex gap-4 overflow-hidden">
        {#each { length: 6 } as _, i (i)}
          <div class="w-28 shrink-0 sm:w-32">
            <div
              class="skeleton w-full rounded-xl {square
                ? 'aspect-square'
                : 'aspect-[2/3]'}">
            </div>
            <div class="skeleton mt-1.5 h-3 w-4/5 rounded"></div>
          </div>
        {/each}
      </div>
    </div>
  </section>
{:else if items.length > 0}
  <section class="mt-0">
    {#if more}
      <div
        class="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        {#if heading}
          {@render heading()}
        {:else}
          <h2 class="font-display text-xl font-bold">{title}</h2>
        {/if}
        <a
          href={more.href}
          class="text-accent shrink-0 text-sm font-semibold underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
          {more.label} ›
        </a>
      </div>
    {:else}
      <h2 class="font-display mb-3 text-xl font-bold">{title}</h2>
    {/if}
    <Carousel
      bind:this={carousel}
      {items}
      keyOf={(item) => item.key}
      label={title}>
      {#snippet card(item)}
        <a
          href={item.href}
          class="group isolate block w-28 sm:w-32"
          use:longpress={{
            onLongPress: () => (held = item),
            enabled: layout.compact,
          }}>
          <CoverFrame src={item.cover}>
            <Poster src={item.cover} title={item.title} alt="" {square} />
          </CoverFrame>

          <p
            class="mt-2 line-clamp-2 text-sm leading-snug font-semibold whitespace-normal">
            {item.title}
          </p>
        </a>
      {/snippet}
    </Carousel>
  </section>
{/if}

{#if held}
  <WorkSheet
    work={{
      kind: held.kind,
      title: held.title,
      imageUrl: held.cover,
      href: held.href,
      year: held.year,
      inLibrary: false,
    }}
    adult={held.adult}
    onclose={() => (held = null)} />
{/if}

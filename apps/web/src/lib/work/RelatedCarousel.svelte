<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { tick, type Snippet } from "svelte";
  import Carousel from "../ui/Carousel.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Poster from "./Poster.svelte";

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
    items: { key: string; href: string; cover: string | null; title: string }[];
    /** A link to the page listing them all. */
    more?: { href: string; label: string };
    /** Album covers: square rather than a poster's 2:3. */
    square?: boolean;
    /** Asked after the page: keeps the row's place until it answers. */
    loading?: boolean;
  } = $props();

  let carousel = $state<{ scrollToStart: () => void }>();
  // Other items, as when another franchise is picked, start from the left.
  $effect(() => {
    void items;
    void tick().then(() => carousel?.scrollToStart());
  });

  const v2 = isUiV2();
</script>

{#if loading && items.length === 0}
  <section class="v2:mt-0 mt-10">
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
  <section class="v2:mt-0 mt-10">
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
        <a href={item.href} class="group isolate block w-28 sm:w-32">
          {#if v2}
            <CoverFrame src={item.cover}>
              <Poster src={item.cover} title={item.title} alt="" {square} />
            </CoverFrame>
          {:else}
            <div class="card hover:border-accent transition-colors">
              <Poster src={item.cover} title={item.title} alt="" {square} />
            </div>
          {/if}
          <p
            class="v2:mt-2 v2:text-sm v2:whitespace-normal v2:line-clamp-2 v2:leading-snug mt-1.5 truncate text-xs font-semibold">
            {item.title}
          </p>
        </a>
      {/snippet}
    </Carousel>
  </section>
{/if}

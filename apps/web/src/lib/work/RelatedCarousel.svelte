<script lang="ts">
  import NewBadge from "../premium/NewBadge.svelte";
  import Carousel from "../ui/Carousel.svelte";
  import Poster from "./Poster.svelte";

  let {
    title,
    items,
    more,
  }: {
    title: string;
    items: { key: string; href: string; cover: string | null; title: string }[];
    /** A link to the page listing them all. */
    more?: { href: string; label: string; isNew?: boolean };
  } = $props();
</script>

{#if items.length > 0}
  <section class="mt-10">
    {#if more}
      <div
        class="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 class="font-display text-xl font-bold">{title}</h2>
        <a
          href={more.href}
          class="text-accent shrink-0 text-sm font-semibold hover:underline">
          {more.label} ›
          {#if more.isNew}<NewBadge />{/if}
        </a>
      </div>
    {:else}
      <h2 class="font-display mb-3 text-xl font-bold">{title}</h2>
    {/if}
    <Carousel {items} keyOf={(item) => item.key} label={title}>
      {#snippet card(item)}
        <a href={item.href} class="block w-28 sm:w-32">
          <div class="card hover:border-accent transition-colors">
            <Poster src={item.cover} title={item.title} alt="" />
          </div>
          <p class="mt-1.5 truncate text-xs font-semibold">{item.title}</p>
        </a>
      {/snippet}
    </Carousel>
  </section>
{/if}

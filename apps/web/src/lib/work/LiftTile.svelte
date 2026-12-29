<script lang="ts">
  import type { Snippet } from "svelte";
  import Poster from "./Poster.svelte";

  // A poster of a modal's grid, which rises under the pointer when it leads
  // somewhere.
  let {
    href,
    title,
    imageUrl,
    square = false,
    overlay,
    meta,
  }: {
    /** Null when the work has no page: the tile then stays still. */
    href: string | null;
    title: string;
    imageUrl: string | null;
    square?: boolean;
    /** Positioned over the poster, and rising with it. */
    overlay?: Snippet;
    /** Under the title. */
    meta?: Snippet;
  } = $props();
</script>

<svelte:element
  this={href ? "a" : "div"}
  {href}
  class={["block", href && "group"]}>
  <span
    class="relative block transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none">
    <Poster
      src={imageUrl}
      {title}
      alt=""
      caption={false}
      {square}
      class="rounded-[11px]" />
    {@render overlay?.()}
  </span>
  <span class="mt-1.5 line-clamp-2 text-sm leading-tight font-semibold">
    {title}
  </span>
  {@render meta?.()}
</svelte:element>

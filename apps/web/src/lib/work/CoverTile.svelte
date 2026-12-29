<script lang="ts">
  import type { Snippet } from "svelte";
  import CoverFrame from "./CoverFrame.svelte";
  import Poster from "./Poster.svelte";

  // A cover of a modal's grid, which lights up and comes closer under the
  // pointer when it leads somewhere.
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
    /** Positioned over the cover, without moving with it. */
    overlay?: Snippet;
    /** Under the title. */
    meta?: Snippet;
  } = $props();
</script>

<svelte:element
  this={href ? "a" : "div"}
  {href}
  class={["isolate block", href && "group"]}>
  <span class="relative block">
    <CoverFrame src={imageUrl} class="rounded-xl">
      <Poster src={imageUrl} {title} alt="" caption={false} {square} />
    </CoverFrame>
    {@render overlay?.()}
  </span>
  <span class="mt-1.5 line-clamp-2 text-sm leading-tight font-semibold">
    {title}
  </span>
  {@render meta?.()}
</svelte:element>

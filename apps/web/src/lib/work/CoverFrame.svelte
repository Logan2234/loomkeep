<script lang="ts">
  import type { Snippet } from "svelte";
  import PosterGlow from "./PosterGlow.svelte";

  // Every V2 cover under the pointer: it lights up around itself and comes
  // closer inside a frame that doesn't move, nor what lies over it. Goes
  // inside a `group isolate`: the light passes under the title below.
  let {
    src,
    glow = true,
    children,
    class: cls = "rounded-xl",
  }: {
    src: string | null;
    /** Off where the light would be cut by its container. */
    glow?: boolean;
    children: Snippet;
    /** The frame's own classes: its corners, a ring. */
    class?: string;
  } = $props();
</script>

<div class="relative">
  {#if glow}<PosterGlow {src} />{/if}
  <div class="frame relative overflow-hidden {cls}">
    {@render children()}
  </div>
</div>

<style>
  .frame > :global(*) {
    transition: transform 600ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @media (hover: hover) {
    :global(.group:hover) .frame > :global(*) {
      transform: scale(1.06);
    }
  }

  :global(.group:focus-visible) .frame > :global(*) {
    transform: scale(1.06);
  }

  @media (prefers-reduced-motion: reduce) {
    .frame > :global(*) {
      transition: none;
    }

    :global(.group:hover) .frame > :global(*) {
      transform: none;
    }
  }
</style>

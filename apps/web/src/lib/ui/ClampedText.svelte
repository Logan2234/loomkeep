<script lang="ts">
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { TextClamp } from "#lib/ui/text-clamp.svelte.js";

  // A paragraph clamped to a few lines, with "Voir plus" / "Voir moins" when
  // it overflows — the height animated between both states.
  let {
    text,
    lines = 2,
    class: cls = "",
  }: {
    text: string;
    lines?: number;
    class?: string;
  } = $props();

  const clamp = new TextClamp(() => text, { lines: () => lines });
</script>

<p
  bind:this={clamp.el}
  class="overflow-hidden {cls}"
  style={clamp.expanded
    ? undefined
    : `display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${lines};${clamp.overflowing ? " mask-image: linear-gradient(to bottom, #000 calc(100% - 1lh), transparent);" : ""}`}>
  {text}
</p>
{#if clamp.overflowing || clamp.expanded}
  <SeeMore
    expanded={clamp.expanded}
    onclick={clamp.toggle}
    ruled
    class="mt-2" />
{/if}

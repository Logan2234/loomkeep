<script lang="ts">
  import ChatMessageText from "#lib/chat/ChatMessageText.svelte";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { TextClamp } from "#lib/ui/text-clamp.svelte.js";

  // A private note to read, formatted, unfolded in place when it's long.
  let {
    note,
    seriesHref = null,
  }: {
    note: string;
    /** The series its episode codes point at. */
    seriesHref?: string | null;
  } = $props();

  const LINES = 8;
  const clamp = new TextClamp(() => note, { lines: () => LINES });
</script>

<!-- Its height rather than `line-clamp`, which only counts plain lines. -->
<div
  bind:this={clamp.el}
  class="text-soft overflow-hidden leading-relaxed"
  style={clamp.expanded
    ? undefined
    : `max-height: ${LINES}lh;${clamp.overflowing ? " mask-image: linear-gradient(to bottom, #000 calc(100% - 2lh), transparent);" : ""}`}>
  <ChatMessageText text={note} fallbackSeries={seriesHref} note />
</div>
{#if clamp.overflowing}
  <SeeMore
    expanded={clamp.expanded}
    onclick={clamp.toggle}
    ruled
    class="mt-2" />
{/if}

<script lang="ts">
  import ChatMessageText from "#lib/chat/ChatMessageText.svelte";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { TextClamp } from "#lib/ui/text-clamp.svelte.js";
  import { untrack } from "svelte";
  import { toggleTask } from "./note-editing";

  // A private note to read, formatted, unfolded in place when it's long.
  let {
    note,
    seriesHref = null,
    onChange,
  }: {
    note: string;
    /** The series its episode codes point at. */
    seriesHref?: string | null;
    /** The note with one of its boxes ticked or unticked. */
    onChange?: (note: string) => void;
  } = $props();

  const LINES = 8;

  // A box ticked shows at once, and the next one starts from it.
  let text = $state(untrack(() => note));
  const sent = new Set<string>();

  $effect(() => {
    const next = note;
    untrack(() => {
      // An earlier tick landing after a later one.
      if (next !== text && sent.has(next)) return;
      text = next;
      sent.clear();
    });
  });

  function tickTask(line: number) {
    text = toggleTask(text, line);
    sent.add(text);
    onChange?.(text);
  }

  const clamp = new TextClamp(() => text, { lines: () => LINES });
</script>

<!-- Its height rather than `line-clamp`, which only counts plain lines. -->
<div
  bind:this={clamp.el}
  class="text-soft overflow-hidden leading-relaxed"
  style={clamp.expanded
    ? undefined
    : `max-height: ${LINES}lh;${clamp.overflowing ? " mask-image: linear-gradient(to bottom, #000 calc(100% - 2lh), transparent);" : ""}`}>
  <ChatMessageText
    {text}
    fallbackSeries={seriesHref}
    note
    ontask={onChange && tickTask} />
</div>
{#if clamp.overflowing}
  <SeeMore
    expanded={clamp.expanded}
    onclick={clamp.toggle}
    ruled
    class="mt-2" />
{/if}

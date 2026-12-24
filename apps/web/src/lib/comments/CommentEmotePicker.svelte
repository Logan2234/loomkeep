<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import type { Emote } from "@loomkeep/shared/enums";

  let {
    current,
    onpick,
  }: { current: Emote | null; onpick: (emote: Emote) => void } = $props();
</script>

<div class="flex gap-0.5" role="group" aria-label={m.common_react()}>
  {#each Object.entries(EMOTE_GLYPHS) as [emote, glyph] (emote)}
    <button
      type="button"
      class="hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full text-lg transition-[transform,background-color] duration-150 hover:scale-110 motion-reduce:transition-none
        {current === emote ? 'bg-accent/20' : ''}"
      aria-pressed={current === emote}
      onclick={() => onpick(emote as Emote)}>
      {glyph}
    </button>
  {/each}
</div>

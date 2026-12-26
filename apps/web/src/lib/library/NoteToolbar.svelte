<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";
  import type { NoteBlock } from "./note-editing";

  // What a line of the note becomes. Bold and the like are over the selection.
  let {
    block,
    onblock,
    onlink,
    onseparator,
    children,
  }: {
    /** What the caret's line is. */
    block: NoteBlock | null;
    onblock: (block: NoteBlock) => void;
    onlink: () => void;
    onseparator: () => void;
    /** At the end of the row. */
    children?: Snippet;
  } = $props();

  const BLOCKS: {
    block: NoteBlock;
    glyph?: string;
    icon?: IconName;
    label: string;
  }[] = [
    {
      block: "heading1",
      glyph: "H1",
      label: m.notefield_heading({ level: 1 }),
    },
    {
      block: "heading2",
      glyph: "H2",
      label: m.notefield_heading({ level: 2 }),
    },
    {
      block: "heading3",
      glyph: "H3",
      label: m.notefield_heading({ level: 3 }),
    },
    { block: "list", icon: "list", label: m.notefield_list() },
    { block: "task", icon: "circle-check", label: m.notefield_task() },
    { block: "ordered", glyph: "1.", label: m.notefield_ordered() },
    { block: "quote", glyph: "”", label: m.notefield_quote() },
  ];

  const BUTTON =
    "grid h-8 min-w-8 place-items-center rounded-md px-1 text-xs font-bold transition-[background-color,color,scale] duration-150 active:scale-95 motion-reduce:transition-none v2:h-9 v2:max-w-11 v2:min-w-0 v2:flex-1 v2:basis-0 v2:rounded-lg v2:text-sm";
</script>

<!-- A press keeps the field focused, and the phone's keyboard open. -->
<div
  role="toolbar"
  tabindex="-1"
  aria-label={m.chat_formatting()}
  class="border-border v2:py-1.5 flex flex-wrap items-center gap-0.5 border-t p-1"
  onmousedown={(event) => event.preventDefault()}>
  {#each BLOCKS as item (item.block)}
    {@const pressed = block === item.block}
    <button
      type="button"
      class="{BUTTON} {pressed
        ? 'bg-accent/15 text-accent'
        : 'text-dim hover:text-fg hover:bg-border/60'}"
      aria-label={item.label}
      aria-pressed={pressed}
      title={item.label}
      onclick={() => onblock(item.block)}>
      {#if item.glyph}
        <span class={item.block === "quote" ? "font-display text-xl" : ""}>
          {item.glyph}
        </span>
      {:else if item.icon}
        <Icon name={item.icon} class="h-4 w-4" />
      {/if}
    </button>
  {/each}
  <button
    type="button"
    class="{BUTTON} text-dim hover:text-fg hover:bg-border/60"
    aria-label={m.notefield_link()}
    title={m.notefield_link()}
    onclick={onlink}>
    <Icon name="link" class="h-4 w-4" />
  </button>
  <button
    type="button"
    class="{BUTTON} text-dim hover:text-fg hover:bg-border/60"
    aria-label={m.notefield_separator()}
    title={m.notefield_separator()}
    onclick={onseparator}>
    <Icon name="minus" class="h-4 w-4" />
  </button>
  {@render children?.()}
</div>

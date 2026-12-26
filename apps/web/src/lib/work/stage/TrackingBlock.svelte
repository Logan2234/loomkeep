<script lang="ts">
  import NoteField from "#lib/library/NoteField.svelte";
  import NoteText from "#lib/library/NoteText.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";
  import SideBlock from "./SideBlock.svelte";
  import TrackingRow from "./TrackingRow.svelte";

  // "My tracking" beside a V2 work: one block, a line per thing the viewer
  // keeps about it, each changed where it stands.
  let {
    note,
    placeholder,
    seriesHref,
    onNoteChange,
    rows,
    extra,
  }: {
    note: string | null;
    placeholder: string;
    /** The series the note's episode codes point at. */
    seriesHref?: string | null;
    onNoteChange: (note: string | null) => void;
    /** What comes before the note: how it is owned, who has it. */
    rows?: Snippet;
    /** Under the block. */
    extra?: Snippet;
  } = $props();

  let writing = $state(false);

  // What was just written shows at once, until its save comes back.
  let sent = $state<{ over: string | null; text: string | null } | null>(null);
  const shown = $derived(sent && sent.over === note ? sent.text : note);

  function change(text: string | null) {
    sent = { over: note, text };
    onNoteChange(text);
  }

  /** The text itself opens the note, but not what can be pressed within it. */
  function onread(event: MouseEvent) {
    const target = event.target as Element;
    if (target.closest("a, button, input, label")) return;
    if (getSelection()?.toString()) return;
    writing = true;
  }
</script>

<SideBlock title={m.tracking_title()}>
  <div class="bg-surface rounded-2xl p-1">
    {@render rows?.()}
    {#if writing}
      <NoteField
        value={shown}
        {placeholder}
        onChange={change}
        onleave={() => (writing = false)} />
    {:else if shown}
      <!-- The pencil is the keyboard's way in; pressing the text, a shortcut. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="hover:bg-surface-2 flex cursor-text gap-1.5 rounded-xl py-3 pr-3 pl-1.5 transition-colors duration-150"
        onclick={onread}>
        <button
          type="button"
          class="btn-icon text-dim -my-1.5 h-8 w-8 shrink-0"
          aria-label={m.tracking_edit_note()}
          title={m.tracking_edit_note()}
          onclick={() => (writing = true)}>
          <Icon name="edit" class="h-4.5 w-4.5" />
        </button>
        <div class="min-w-0 flex-1">
          <NoteText note={shown} {seriesHref} onChange={change} />
        </div>
      </div>
    {:else}
      <TrackingRow
        class="w-full"
        icon="edit"
        title={m.tracking_write_note()}
        quiet
        chevron={false}
        onclick={() => (writing = true)} />
    {/if}
  </div>
  {@render extra?.()}
</SideBlock>

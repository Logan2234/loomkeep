<script lang="ts">
  import NoteText from "#lib/library/NoteText.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Snippet } from "svelte";
  import { slide } from "svelte/transition";
  import SideBlock from "./SideBlock.svelte";

  // "My tracking" beside a V2 work: what is filled in, in one glance, and its
  // fields in place once asked for.
  let {
    facts,
    note,
    seriesHref,
    onNoteChange,
    children,
    extra,
  }: {
    /** "Physical, lent to Alice", empty when nothing is filled in; left out for a work nobody owns. */
    facts?: string;
    note: string | null;
    /** The series the note's episode codes point at. */
    seriesHref?: string | null;
    /** A box of the note was ticked. */
    onNoteChange?: (note: string) => void;
    /** The fields. */
    children: Snippet;
    /** Always shown, under the summary. */
    extra?: Snippet;
  } = $props();

  const reduced = prefersReducedMotion();
  let editing = $state(false);
  const empty = $derived(!facts && !note);
</script>

{#snippet toggle()}
  {#if !empty || editing}
    <button
      type="button"
      class="link-accent"
      aria-expanded={editing}
      onclick={() => (editing = !editing)}>
      {editing ? m.common_finish() : m.common_edit()}
    </button>
  {/if}
{/snippet}

<SideBlock title={m.tracking_title()} action={toggle}>
  {#if editing}
    <div
      class="flex flex-col gap-5"
      transition:slide={{ duration: reduced ? 0 : 200 }}>
      {@render children()}
    </div>
  {:else if empty}
    <button
      type="button"
      class="link-accent text-left"
      onclick={() => (editing = true)}>
      {facts === undefined ? m.list_item_note_add() : m.tracking_add_details()}
    </button>
  {:else}
    {#if facts}<p class="text-soft">{facts}</p>{/if}
    {#if note}
      <div class="bg-surface rounded-xl px-4 py-3.5 {facts ? 'mt-3' : ''}">
        <NoteText {note} {seriesHref} onChange={onNoteChange} />
      </div>
    {/if}
  {/if}
  {@render extra?.()}
</SideBlock>

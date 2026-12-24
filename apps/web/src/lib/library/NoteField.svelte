<script lang="ts">
  import {
    formatShortcut,
    toggleFormat,
    type ChatFormat,
  } from "#lib/chat/chat-markdown.js";
  import FormatSelectionBar, {
    selectionBarAt,
    type SelectionBar,
  } from "#lib/chat/FormatSelectionBar.svelte";
  import MarkdownField from "#lib/chat/MarkdownField.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { ENTRY_NOTES_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import { beforeNavigate } from "$app/navigation";
  import { onDestroy, tick, untrack } from "svelte";
  import {
    blockAt,
    continueBlock,
    insertSeparator,
    toggleBlock,
    type NoteBlock,
    type NoteEdit,
  } from "./note-editing";
  import NoteToolbar from "./NoteToolbar.svelte";

  // A work's private note, written in Messages' field plus what a longer text
  // needs: headings, separators, numbered lists. Saved on leaving the field.
  let {
    value = null,
    placeholder = m.notefield_placeholder(),
    onChange,
  }: {
    value?: string | null;
    placeholder?: string;
    onChange: (value: string | null) => void;
  } = $props();

  /** The counter only shows once the limit is in sight. */
  const COUNTER_FROM = ENTRY_NOTES_MAX_LENGTH * 0.9;

  let field = $state<MarkdownField | null>(null);
  let draft = $state(untrack(() => value ?? ""));
  let block = $state<NoteBlock | null>(null);
  let selectionBar = $state<SelectionBar | null>(null);
  let saved = untrack(() => value ?? "");
  let destroyed = false;
  const tooLong = $derived(draft.trim().length > ENTRY_NOTES_MAX_LENGTH);

  $effect(() => {
    const next = value ?? "";
    untrack(() => {
      // A save landing while the next words are typed must not erase them.
      if (draft.trim() === saved.trim()) draft = next;
      saved = next;
    });
  });

  function save() {
    const text = draft.trim();
    if (destroyed || tooLong || text === saved.trim()) return;
    onChange(text === "" ? null : text);
  }

  // Leaving the page doesn't always blur the field first. Once destroyed it's
  // too late: `onChange` may already speak for the next work.
  beforeNavigate(save);
  onDestroy(() => (destroyed = true));

  function onselect() {
    if (!field) return;
    block = field.hasFocus() ? blockAt(draft, field.selection().start) : null;
    selectionBar = selectionBarAt(field, draft);
  }

  function apply(change: (start: number, end: number) => NoteEdit) {
    if (!field) return;
    const { start, end } = field.selection();
    field.edit(change(start, end));
  }

  function format(kind: ChatFormat) {
    apply((start, end) =>
      start === end
        ? { value: draft, start, end }
        : toggleFormat(draft, start, end, kind),
    );
    void tick().then(onselect);
  }

  function onkeydown(event: KeyboardEvent) {
    if (!field) return;

    const shortcut = formatShortcut(event);
    if (shortcut) {
      event.preventDefault();
      format(shortcut);
      return;
    }

    const { start, end } = field.selection();
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.isComposing ||
      start !== end
    ) {
      return;
    }
    const next = continueBlock(draft, start);
    if (!next) return;
    event.preventDefault();
    field.edit(next);
  }
</script>

<div class="flex flex-col gap-1.5">
  <span
    class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case tracking-[0.18em] uppercase"
    aria-hidden="true">
    {m.notefield_label()}
  </span>

  <div
    class="note-field input bg-surface-2 v2:bg-surface v2:rounded-xl v2:p-0 rounded-l-sm p-0">
    <MarkdownField
      bind:this={field}
      bind:value={draft}
      note
      label={m.notefield_label()}
      {placeholder}
      class="selection:bg-accent/30 v2:px-4 v2:pt-3.5 v2:pb-3 v2:text-base v2:leading-relaxed v2:[&_.cm-content]:min-h-32 px-3 py-2 text-sm [--field-max-height:min(60vh,32rem)] [&_.cm-content]:min-h-12"
      {onselect}
      {onkeydown}
      onblur={() => {
        selectionBar = null;
        block = null;
        save();
      }} />
    <NoteToolbar
      {block}
      onblock={(kind) =>
        apply((start, end) => toggleBlock(draft, start, end, kind))}
      onseparator={() => apply((_, end) => insertSeparator(draft, end))}>
      {#if draft.length > COUNTER_FROM}
        <span
          class="ml-auto px-2 text-xs tabular-nums {tooLong
            ? 'text-danger'
            : 'text-dim'}">
          {draft.length} / {ENTRY_NOTES_MAX_LENGTH}
        </span>
      {/if}
    </NoteToolbar>
  </div>
  {#if tooLong}
    <p class="text-danger text-xs" role="alert">
      {m.notefield_too_long({ max: ENTRY_NOTES_MAX_LENGTH })}
    </p>
  {/if}
</div>

{#if selectionBar}
  <FormatSelectionBar bar={selectionBar} onformat={format} />
{/if}

<style>
  /* The box around the field and its toolbar answers like the V2's inputs. */
  :global(html[data-ui="v2"]) .note-field:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
</style>

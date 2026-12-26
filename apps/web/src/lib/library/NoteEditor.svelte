<script lang="ts">
  import {
    formatShortcut,
    toggleFormat,
    type ChatFormat,
  } from "#lib/chat/chat-markdown.js";
  import ChatEmojiPicker from "#lib/chat/ChatEmojiPicker.svelte";
  import {
    completeShortcode,
    emojiAtCaret,
    findEmoji,
    type Emoji,
  } from "#lib/chat/emoji.js";
  import FormatSelectionBar, {
    selectionBarAt,
    type SelectionBar,
  } from "#lib/chat/FormatSelectionBar.svelte";
  import MarkdownField from "#lib/chat/MarkdownField.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { tick } from "svelte";
  import {
    blockAt,
    continueBlock,
    insertLink,
    insertSeparator,
    toggleBlock,
    type NoteBlock,
    type NoteEdit,
  } from "./note-editing";
  import NoteToolbar from "./NoteToolbar.svelte";

  // Where a private note is written, a work's or a session's: Messages' field
  // plus what a longer text needs, headings, separators, lists to tick.
  let {
    value = $bindable(""),
    label,
    placeholder = "",
    maxLength,
    disabled = false,
    autofocus = false,
    onblur,
  }: {
    value?: string;
    /** The field's accessible name. */
    label: string;
    placeholder?: string;
    /** Going over is said, never cut: the caller must not save it. */
    maxLength: number;
    disabled?: boolean;
    autofocus?: boolean;
    onblur?: () => void;
  } = $props();

  let box = $state<HTMLElement | null>(null);
  let field = $state<MarkdownField | null>(null);
  let block = $state<NoteBlock | null>(null);
  let selectionBar = $state<SelectionBar | null>(null);
  let emojiPicker = $state<ChatEmojiPicker | null>(null);
  /** The `:code` being typed, and where its line sits in the box. */
  let emojiAt = $state<{ start: number; query: string; top: number } | null>(
    null,
  );
  let dismissedEmojiAt = $state<number | null>(null);
  const emojis = $derived(emojiAt ? findEmoji(emojiAt.query) : []);
  const tooLong = $derived(value.trim().length > maxLength);

  function onselect() {
    if (!field) return;
    block = field.hasFocus() ? blockAt(value, field.selection().start) : null;
    selectionBar = selectionBarAt(field, value);
    readEmoji();
  }

  function readEmoji() {
    const { start: caret } = field!.selection();
    const typed = field!.hasFocus() ? emojiAtCaret(value, caret) : null;
    if (!typed) dismissedEmojiAt = null;
    if (!typed || typed.start === dismissedEmojiAt) {
      emojiAt = null;
      return;
    }
    const line = field!.coordsAt(typed.start)?.top ?? 0;
    const top = line - (box?.getBoundingClientRect().top ?? 0);
    emojiAt = { ...typed, top };
  }

  function pickEmoji({ emoji }: Emoji) {
    if (!emojiAt) return;
    const { start } = emojiAt;
    apply((_, end) => ({
      value: `${value.slice(0, start)}${emoji} ${value.slice(end)}`,
      start: start + emoji.length + 1,
      end: start + emoji.length + 1,
    }));
    emojiAt = null;
  }

  function oninput() {
    if (!field) return;
    const completed = completeShortcode(value, field.selection().start);
    if (!completed) return;
    const { caret } = completed;
    field.edit({ value: completed.value, start: caret, end: caret });
  }

  function apply(change: (start: number, end: number) => NoteEdit) {
    if (!field) return;
    const { start, end } = field.selection();
    field.edit(change(start, end));
  }

  function format(kind: ChatFormat) {
    apply((start, end) =>
      start === end
        ? { value: value, start, end }
        : toggleFormat(value, start, end, kind),
    );
    void tick().then(onselect);
  }

  function onkeydown(event: KeyboardEvent) {
    if (!field) return;
    if (emojiAt && emojis.length > 0 && emojiPicker?.handleKey(event)) return;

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
    const next = continueBlock(value, start);
    if (!next) return;
    event.preventDefault();
    field.edit(next);
  }
</script>

<div class="flex flex-col gap-1.5" inert={disabled}>
  <div
    bind:this={box}
    data-escape-consumer={emojiAt && emojis.length > 0 ? "" : undefined}
    class="note-field input bg-surface-2 v2:bg-surface v2:rounded-xl v2:p-0 relative rounded-l-sm p-0">
    <MarkdownField
      bind:this={field}
      bind:value
      note
      {autofocus}
      {label}
      {placeholder}
      class="selection:bg-accent/30 v2:px-4 v2:pt-3.5 v2:pb-3 v2:text-base v2:leading-relaxed v2:[&_.cm-content]:min-h-32 px-3 py-2 text-sm [--field-max-height:min(60vh,32rem)] [&_.cm-content]:min-h-12"
      {oninput}
      {onselect}
      {onkeydown}
      onblur={() => {
        selectionBar = null;
        block = null;
        emojiAt = null;
        onblur?.();
      }} />
    {#if emojiAt && emojis.length > 0}
      <div class="absolute inset-x-0 z-30" style="top: {emojiAt.top}px">
        <ChatEmojiPicker
          bind:this={emojiPicker}
          {emojis}
          query={emojiAt.query}
          onpick={pickEmoji}
          oncancel={() => {
            dismissedEmojiAt = emojiAt?.start ?? null;
            emojiAt = null;
          }} />
      </div>
    {/if}
    <NoteToolbar
      {block}
      onblock={(kind) =>
        apply((start, end) => toggleBlock(value, start, end, kind))}
      onlink={() => apply((start, end) => insertLink(value, start, end))}
      onseparator={() => apply((_, end) => insertSeparator(value, end))}>
      {#if value.length > maxLength * 0.9}
        <span
          class="v2:w-full v2:text-right ml-auto px-2 text-xs tabular-nums {tooLong
            ? 'text-danger'
            : 'text-dim'}">
          {value.length} / {maxLength}
        </span>
      {/if}
    </NoteToolbar>
  </div>
  {#if tooLong}
    <p class="text-danger text-xs" role="alert">
      {m.notefield_too_long({ max: maxLength })}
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

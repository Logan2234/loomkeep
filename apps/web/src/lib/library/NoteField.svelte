<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { beforeNavigate } from "$app/navigation";
  import { ENTRY_NOTES_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import { onDestroy, untrack } from "svelte";
  import NoteEditor from "./NoteEditor.svelte";

  // A work's private note, saved on leaving the field.
  let {
    value = null,
    placeholder = m.notefield_placeholder(),
    onChange,
  }: {
    value?: string | null;
    placeholder?: string;
    onChange: (value: string | null) => void;
  } = $props();

  let draft = $state(untrack(() => value ?? ""));
  let saved = untrack(() => value ?? "");
  let destroyed = false;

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
    if (
      destroyed ||
      text.length > ENTRY_NOTES_MAX_LENGTH ||
      text === saved.trim()
    ) {
      return;
    }
    onChange(text === "" ? null : text);
  }

  // Leaving the page doesn't always blur the field first. Once destroyed it's
  // too late: `onChange` may already speak for the next work.
  beforeNavigate(save);
  onDestroy(() => (destroyed = true));
</script>

<div class="flex flex-col gap-1.5">
  <span
    class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case tracking-[0.18em] uppercase"
    aria-hidden="true">
    {m.notefield_label()}
  </span>
  <NoteEditor
    bind:value={draft}
    label={m.notefield_label()}
    {placeholder}
    maxLength={ENTRY_NOTES_MAX_LENGTH}
    onblur={save} />
</div>

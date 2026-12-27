<script lang="ts">
  import { saveHomeLayout, saveHomePhoneLayout } from "#lib/api/client.js";
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import NoteEditor from "#lib/library/NoteEditor.svelte";
  import NoteText from "#lib/library/NoteText.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { HOME_LAYOUT_LIMITS } from "@loomkeep/shared/contracts";
  import { withNote } from "./note";

  // The V2's note: a sheet of paper, its first line as a title. Touching it
  // opens the editor of the private notes.
  let { widget }: { widget: HomeWidgetBody } = $props();

  const text = $derived(widget.config?.text?.trim() ?? "");
  const lines = $derived(text.split("\n"));
  const title = $derived(lines[0].replace(/^#+\s*/, ""));
  const rest = $derived(lines.slice(1).join("\n").trim());

  let editing = $state(false);
  let draft = $state("");

  const saveMut = createApiMutation(() => ({
    mutate: (next: string) =>
      layout.compact
        ? saveHomePhoneLayout(
            withNote(auth.user!.homePhoneLayout!, widget.id, next),
          )
        : saveHomeLayout(withNote(auth.user!.homeLayout!, widget.id, next)),
    onSuccess: () => (editing = false),
    errorToast: true,
  }));

  function write() {
    draft = text;
    editing = true;
  }
</script>

<div
  class="paper relative h-full overflow-hidden rounded-[18px] p-4.5 pb-10 transition-transform duration-200 hover:-rotate-[0.4deg] motion-reduce:transition-none">
  <button
    type="button"
    class="absolute inset-0 z-1 rounded-[inherit]"
    aria-label={m.home_note_write()}
    onclick={write}></button>
  {#if text}
    <p class="font-display line-clamp-2 text-xl leading-6.5 font-bold">
      {title}
    </p>
    {#if rest}
      <!-- Its links and boxes stay above the button that opens the editor. -->
      <div
        class="no-scrollbar relative mt-2 max-h-[calc(100%-2.5rem)] overflow-y-auto [&_:is(a,button,label,input)]:relative [&_:is(a,button,label,input)]:z-2">
        <NoteText note={rest} />
      </div>
    {/if}
  {:else}
    <p class="font-display text-xl leading-6.5 font-bold opacity-65">
      {m.home_note_start()}
    </p>
  {/if}
  <Icon
    name="edit"
    class="absolute right-4 bottom-3.5 h-4.5 w-4.5 opacity-55" />
</div>

{#if editing}
  <Modal title={m.home_note_write()} onclose={() => (editing = false)}>
    <NoteEditor
      bind:value={draft}
      label={m.home_note_write()}
      placeholder={m.home_note_placeholder()}
      maxLength={HOME_LAYOUT_LIMITS.noteLength}
      autofocus />
    {#snippet actions()}
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          onclick={() => (editing = false)}>
          {m.common_cancel()}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          disabled={saveMut.loading ||
            draft.trim().length > HOME_LAYOUT_LIMITS.noteLength}
          onclick={() => saveMut.mutate(draft.trim())}>
          {m.common_save()}
        </button>
      </div>
    {/snippet}
  </Modal>
{/if}

<style>
  /* The same paper in both themes, so its ink is its own too. */
  .paper {
    --fg: #2b1f08;
    --soft: #43330f;
    --dim: #5a4617;
    --accent: #6a3d00;
    --surface: #f7d489;
    --surface-2: rgb(43 31 8 / 0.12);
    --border: rgb(43 31 8 / 0.28);
    --field: #5a4617;

    background: linear-gradient(160deg, #f7d489, #efbd58);
    color: var(--fg);
  }
</style>

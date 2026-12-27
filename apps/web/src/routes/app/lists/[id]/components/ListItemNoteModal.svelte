<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import type { ListItemDto } from "#lib/api/generated/contracts.js";
  import { LIST_LIMITS } from "@loomkeep/shared/contracts";

  import { setListItemNote } from "#lib/api/lists.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Modal from "#lib/ui/Modal.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    listId,
    listTitle,
    item,
    onSaved,
    onclose,
  }: {
    listId: string;
    listTitle: string;
    item: ListItemDto;
    onSaved: (item: ListItemDto) => void;
    onclose: () => void;
  } = $props();

  let draft = $state(item.note ?? "");

  const saveMut = createApiMutation(() => ({
    mutate: (note: string | null) => setListItemNote(listId, item.id, note),
    onSuccess: (saved: ListItemDto) => {
      onSaved(saved);
      onclose();
    },
  }));
  const saving = $derived(saveMut.loading);

  const v2 = isUiV2();
  const workTitle = $derived(item.target?.title ?? m.common_work());
</script>

{#snippet cover()}
  <Poster
    src={item.target?.imageUrl}
    title={workTitle}
    alt=""
    caption={false}
    square={item.targetType === "MUSIC"}
    containerClass="w-16 shrink-0"
    class="rounded-[10px]" />
{/snippet}

<Modal
  title={v2 ? workTitle : m.list_item_note_title({ title: workTitle })}
  eyebrow={v2 ? m.list_item_note_in({ list: listTitle }) : undefined}
  leading={v2 ? cover : undefined}
  {onclose}>
  <!-- The submit button lives in the pinned footer, outside this form —
       `form="…"` is what still submits it from there. -->
  <form
    id="list-item-note-form"
    class="flex flex-col gap-1.5"
    onsubmit={(e) => {
      e.preventDefault();
      saveMut.mutate(draft.trim() || null);
    }}>
    {#if v2}
      <div
        class="paper focus-within:ring-accent rounded-2xl px-4.5 pt-4 pb-3 focus-within:ring-2">
        <textarea
          id="list-item-note"
          name="note"
          aria-label={m.list_item_note_label()}
          class="field-sizing-content min-h-20 w-full resize-none bg-transparent leading-relaxed font-medium placeholder:text-(--dim) focus-visible:outline-none!"
          maxlength={LIST_LIMITS.itemNote}
          placeholder={m.list_item_note_placeholder()}
          bind:value={draft}></textarea>
        <p class="text-dim text-right text-sm tabular-nums">
          {draft.length}/{LIST_LIMITS.itemNote}
        </p>
      </div>
    {:else}
      <label class="text-sm" for="list-item-note">
        {m.list_item_note_label()}
      </label>
      <textarea
        id="list-item-note"
        name="note"
        class="input min-h-20 resize-y"
        rows="3"
        maxlength={LIST_LIMITS.itemNote}
        placeholder={m.list_item_note_placeholder()}
        bind:value={draft}></textarea>
      <p class="text-dim text-micro self-end font-mono">
        {draft.length}/{LIST_LIMITS.itemNote}
      </p>
    {/if}
    {#if saveMut.error}
      <p class="text-danger text-xs">{saveMut.error}</p>
    {/if}
  </form>

  {#snippet actions()}
    <div class="flex flex-wrap justify-end gap-2">
      {#if item.note}
        <button
          type="button"
          class="btn btn-ghost text-danger mr-auto"
          disabled={saving}
          onclick={() => saveMut.mutate(null)}>
          {m.list_item_note_clear()}
        </button>
      {/if}
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        class="btn btn-primary"
        disabled={saving}
        type="submit"
        form="list-item-note-form">
        <BusyLabel busy={saving} busyLabel={m.common_save_loading()}>
          {m.common_save()}
        </BusyLabel>
      </button>
    </div>
  {/snippet}
</Modal>

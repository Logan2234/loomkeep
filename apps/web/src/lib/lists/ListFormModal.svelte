<script lang="ts">
  import type { ListDto } from "#lib/api/generated/contracts.js";
  import {
    LIST_KIND_LABEL,
    LIST_VISIBILITY_LABEL,
  } from "#lib/constants/list-labels.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { LIST_LIMITS } from "@loomkeep/shared/contracts";

  import { createList, updateList } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ListKind, ListVisibility } from "@loomkeep/shared/enums";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import Modal from "../ui/Modal.svelte";
  import SegmentedControl from "../ui/SegmentedControl.svelte";

  // Shared "create/edit a list" modal. RANKED/COLLECTION share the same
  // storage (items + position), so the kind can be switched freely even with
  // existing items — a COLLECTION just stops showing/using the rank order.
  let {
    list = null,
    defaultVisibility = "PRIVATE",
    canManage = true,
    canDelete = canManage,
    onClose,
    onSaved,
    onDelete,
  }: {
    list?: ListDto | null;
    defaultVisibility?: ListVisibility;
    /** False for an editor: can rename/describe the list, but not change its
     * visibility, delete it, or manage collaborators (owner-only). */
    canManage?: boolean;
    /** A moderator manages visibility but deletes only through a decision. */
    canDelete?: boolean;
    onClose: () => void;
    onSaved: (list: ListDto) => void;
    /** The parent deletes it, behind an undo toast that outlives this modal. */
    onDelete?: () => void;
  } = $props();

  let title = $derived(list?.title ?? "");
  let description = $derived(list?.description ?? "");
  let kind: ListKind = $derived(list?.kind ?? "COLLECTION");
  let visibility: ListVisibility = $derived(
    list?.visibility ?? defaultVisibility,
  );

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  const KINDS: (SelectOption<ListKind> & { hint: string })[] = [
    {
      value: "COLLECTION",
      label: LIST_KIND_LABEL.COLLECTION,
      hint: m.lists_collection_hint(),
    },
    {
      value: "RANKED",
      label: LIST_KIND_LABEL.RANKED,
      hint: m.lists_ranked_hint(),
    },
  ];

  const VISIBILITY_OPTIONS: (SelectOption<ListVisibility> & {
    icon: "lock" | "users" | "globe";
  })[] = [
    { value: "PRIVATE", label: LIST_VISIBILITY_LABEL.PRIVATE, icon: "lock" },
    { value: "FRIENDS", label: LIST_VISIBILITY_LABEL.FRIENDS, icon: "users" },
    { value: "PUBLIC", label: LIST_VISIBILITY_LABEL.PUBLIC, icon: "globe" },
  ];

  const VISIBILITY_HINT: Record<ListVisibility, string> = {
    PRIVATE: m.lists_visibility_private_hint(),
    FRIENDS: m.lists_visibility_friends_hint(),
    PUBLIC: m.lists_visibility_public_hint(),
  };

  const saveMut = createApiMutation(() => ({
    mutate: () =>
      list
        ? updateList(list.id, {
            title: title.trim(),
            description: description.trim() || null,
            visibility: canManage ? visibility : undefined,
            kind,
          })
        : createList({
            title: title.trim(),
            description: description.trim() || null,
            kind,
            visibility,
          }),
    onSuccess: (saved) => {
      onSaved(saved);
      onClose();
    },
  }));

  function save() {
    if (!title.trim() || saveMut.loading) return;
    saveMut.mutate();
  }

  function doDelete() {
    onClose();
    onDelete?.();
  }

  const busy = $derived(saveMut.loading);
  const error = $derived(saveMut.error);
</script>

<Modal
  title={list ? m.lists_edit() : m.lists_create_button()}
  onclose={onClose}>
  <div class="v2:space-y-5 space-y-4">
    <div>
      <label
        for="list-title"
        class="v2:text-fg v2:mb-1.5 v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case timecode text-micro mb-1 block tracking-[0.18em] uppercase">
        {m.common_title()}
      </label>
      <input
        id="list-title"
        type="text"
        name="title"
        class="input"
        minlength="1"
        maxlength={LIST_LIMITS.title}
        required
        placeholder={m.lists_title_placeholder()}
        bind:value={title} />
    </div>

    <div>
      <label
        for="list-description"
        class="v2:text-fg v2:mb-1.5 v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case timecode text-micro mb-1 block tracking-[0.18em] uppercase">
        {m.common_description()}
        <span class="v2:text-dim v2:font-normal">
          {m.common_optional_marker()}
        </span>
      </label>
      <textarea
        id="list-description"
        name="description"
        class="input min-h-16 resize-y"
        rows="3"
        maxlength={LIST_LIMITS.description}
        bind:value={description}></textarea>
    </div>

    <div>
      <span
        class="v2:text-fg v2:mb-1.5 v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case timecode text-micro mb-1 block tracking-[0.18em] uppercase">
        {m.common_type()}
      </span>
      <div class="grid grid-cols-2 gap-2" role="group">
        {#each KINDS as option (option.value)}
          {@const on = kind === option.value}
          <button
            type="button"
            aria-pressed={on}
            class="group flex flex-col gap-2.5 rounded-xl border p-3 text-left transition-[border-color,box-shadow,background-color] {on
              ? 'border-accent ring-accent bg-accent/5 v2:border-transparent v2:ring-2 v2:ring-btn v2:bg-surface-2 ring-1'
              : 'border-border hover:border-dim v2:border-transparent v2:bg-surface-2 v2:hover:bg-surface-2-hover'}"
            onclick={() => (kind = option.value)}>
            <span
              class="bg-surface-2 v2:bg-transparent v2:p-0 flex h-14 gap-1.5 rounded-lg p-2"
              class:flex-col={option.value === "RANKED"}
              class:justify-center={option.value === "RANKED"}
              aria-hidden="true">
              {#if option.value === "COLLECTION"}
                {#each Array(4) as _, i (i)}
                  <span
                    class="flex-1 rounded-sm transition-colors {on
                      ? 'bg-accent/45'
                      : 'bg-dim/30'}"></span>
                {/each}
              {:else}
                {#each [80, 62, 45] as width, i (i)}
                  <span class="flex items-center gap-1.5">
                    <span class="timecode text-accent text-micro w-2 font-bold">
                      {i + 1}
                    </span>
                    <span
                      class="h-1.5 rounded-sm transition-colors {on
                        ? 'bg-accent/45'
                        : 'bg-dim/30'}"
                      style="width: {width}%"></span>
                  </span>
                {/each}
              {/if}
            </span>
            <span>
              <span class="block text-sm font-semibold">{option.label}</span>
              <span class="text-dim block text-xs">{option.hint}</span>
            </span>
          </button>
        {/each}
      </div>
    </div>

    {#if appConfig.socialEnabled && canManage}
      <div>
        <span
          class="v2:text-fg v2:mb-1.5 v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case timecode text-micro mb-1 block tracking-[0.18em] uppercase">
          {m.common_visible_to()}
        </span>
        <SegmentedControl
          class="w-full [&>*]:flex-1 [&>*]:justify-center"
          label={m.common_visible_to()}
          options={VISIBILITY_OPTIONS}
          value={visibility}
          onChange={(next) => (visibility = next)} />
        {#key visibility}
          <p
            class="text-dim mt-1.5 text-xs"
            in:fade={{ duration: reduced ? 0 : 160 }}>
            {VISIBILITY_HINT[visibility]}
          </p>
        {/key}
      </div>
    {/if}

    {#if error}
      <p class="text-danger text-sm">{error}</p>
    {/if}
  </div>

  {#snippet actions()}
    {#if v2}
      <div class="flex items-center justify-end gap-2.5">
        {#if list && canDelete}
          <button
            class="btn btn-danger mr-auto"
            disabled={busy}
            onclick={doDelete}>
            {m.common_delete()}
          </button>
        {/if}
        <button class="btn btn-ghost" onclick={onClose}>
          {m.common_cancel()}
        </button>
        <button
          class="btn btn-primary"
          disabled={busy || !title.trim()}
          onclick={save}>
          {list ? m.common_save() : m.lists_create_submit()}
        </button>
      </div>
    {:else}
      <div class="flex items-center gap-2">
        <button
          class="btn btn-primary flex-1"
          disabled={busy || !title.trim()}
          onclick={save}>
          {m.common_save()}
        </button>
        {#if list && canDelete}
          <button class="btn btn-ghost" disabled={busy} onclick={doDelete}>
            {m.common_delete()}
          </button>
        {/if}
      </div>
    {/if}
  {/snippet}
</Modal>

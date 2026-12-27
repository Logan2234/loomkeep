<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Poster from "#lib/work/Poster.svelte";
  import Avatar from "./Avatar.svelte";
  import Icon from "./Icon.svelte";
  import Modal from "./Modal.svelte";

  let {
    title,
    message,
    confirmLabel = m.common_confirm(),
    cancelLabel = m.common_cancel(),
    danger = false,
    busy = false,
    icon = danger ? "warning" : "question",
    person,
    work,
    onConfirm,
    onCancel,
  }: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    busy?: boolean;
    /** What the question is about, pictured above it: a person or a work when
     * there is one, an icon otherwise. */
    icon?: IconName;
    person?: { seed: string; url: string | null };
    work?: { title: string; imageUrl: string | null; square?: boolean };
    onConfirm: () => void;
    onCancel: () => void;
  } = $props();
</script>

{#snippet picture()}
  <div class="mt-2 mb-4 flex justify-center">
    {#if person}
      <Avatar {...person} size={72} />
    {:else if work}
      <Poster
        src={work.imageUrl}
        title={work.title}
        alt=""
        caption={false}
        square={work.square}
        containerClass="w-20"
        class="rounded-[10px]" />
    {:else}
      <span
        class="grid size-17 place-items-center rounded-[22px] {danger
          ? 'bg-danger/15 text-danger'
          : 'bg-surface-2 text-soft'}">
        <Icon name={icon} class="h-7.5 w-7.5" />
      </span>
    {/if}
  </div>
{/snippet}

{#snippet buttons()}
  <button
    type="button"
    class="btn btn-ghost v2:max-md:flex-1"
    disabled={busy}
    onclick={onCancel}>
    {cancelLabel}
  </button>
  <button
    type="button"
    class="btn v2:max-md:flex-1 {danger ? 'btn-danger' : 'btn-primary'}"
    disabled={busy}
    onclick={onConfirm}>
    {confirmLabel}
  </button>
{/snippet}

{#if isUiV2()}
  <Modal {title} centered banner={picture} onclose={onCancel}>
    <p class="text-soft text-center text-balance">{message}</p>
    <div class="mt-6 flex flex-wrap justify-center gap-2">
      {@render buttons()}
    </div>
  </Modal>
{:else}
  <Modal {title} onclose={onCancel}>
    <p class="text-dim">{message}</p>
    <div class="mt-5 flex justify-end gap-2">
      {@render buttons()}
    </div>
  </Modal>
{/if}

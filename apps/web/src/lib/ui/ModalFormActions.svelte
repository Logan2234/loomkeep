<script lang="ts">
  // What submits a form in a modal. Closing the window is backing out of it: only
  // a question it asks gets a button to say no.
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    label,
    busyLabel = m.common_save_loading(),
    busy,
    disabled = false,
    danger = false,
    cancelLabel = m.common_cancel(),
    oncancel,
  }: {
    label: string;
    /** Shown in place of `label` while the form is being sent. */
    busyLabel?: string;
    busy: boolean;
    /** For what the form still misses; `busy` already disables it. */
    disabled?: boolean;
    danger?: boolean;
    cancelLabel?: string;
    oncancel?: () => void;
  } = $props();
</script>

<div class="mt-2 flex justify-end gap-2">
  {#if oncancel}
    <button type="button" class="btn btn-ghost" onclick={oncancel}>
      {cancelLabel}
    </button>
  {/if}
  <button
    type="submit"
    class="btn {danger ? 'btn-danger' : 'btn-primary'}"
    disabled={busy || disabled}>
    <BusyLabel {busy} {busyLabel}>{label}</BusyLabel>
  </button>
</div>

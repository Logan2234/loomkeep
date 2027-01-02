<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";

  // A work in progress left alone for a while: said under its bar, with the one
  // thing worth doing about it. Nothing to dismiss.
  let {
    text,
    disabled = false,
    onPause,
  }: { text: string; disabled?: boolean; onPause: () => void } = $props();
</script>

<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
  <span class="text-soft inline-flex items-center gap-1.5">
    <Icon name="hourglass" class="h-4 w-4" />{text}
  </span>
  <button type="button" class="link-accent" {disabled} onclick={onPause}>
    {m.library_pause()}
  </button>
</div>

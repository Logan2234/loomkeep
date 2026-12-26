<script lang="ts">
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";

  // Copies a personal link without showing it: too long to be read, it is of no
  // use on screen. Except when the browser refuses to copy, which it does on an
  // instance served without HTTPS.
  let {
    url,
    label = m.common_copy_link(),
    primary = false,
  }: { url: string; label?: string; primary?: boolean } = $props();

  const feedback = new CopyFeedback();
  $effect(() => () => feedback.reset());
  let refused = $state(false);
</script>

<button
  type="button"
  class="btn {primary ? 'btn-primary' : 'btn-ghost'} px-4"
  onclick={async () => (refused = !(await feedback.copy(url, true)))}>
  <CopyLabel
    copied={!!feedback.value}
    {label}
    copiedLabel={m.common_link_copied()}
    icon="link" />
</button>
{#if refused}
  <code
    class="bg-surface-2 block w-full rounded-xl px-3.5 py-2.5 text-sm break-all select-all">
    {url}
  </code>
{/if}

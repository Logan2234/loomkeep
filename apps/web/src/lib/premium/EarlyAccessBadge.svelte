<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";

  // A single domain that is usable but not finished.
  let { class: cls = "" }: { class?: string } = $props();
</script>

<span
  class="border-accent/50 text-accent rounded-full border px-1.5 py-0.5 text-[0.6rem] font-bold whitespace-nowrap {cls}">
  {m.common_early_access()}
</span>

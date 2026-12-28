<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { TAG } from "#lib/ui/tone.js";

  // A single domain that is usable but not finished.
  let { class: cls = "" }: { class?: string } = $props();
</script>

<span class="border-accent/50 text-accent {TAG} {cls}">
  {m.common_early_access()}
</span>

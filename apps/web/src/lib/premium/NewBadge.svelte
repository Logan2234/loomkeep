<script lang="ts">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { TAG } from "#lib/ui/tone.js";
  import { scale } from "svelte/transition";

  const reduced = prefersReducedMotion();
</script>

<span
  in:scale|global={{ duration: reduced ? 0 : 200, start: 0.6 }}
  class="{TAG} text-accent max-[359px]:bg-accent max-[359px]:inline-block max-[359px]:h-2 max-[359px]:w-2 max-[359px]:rounded-full max-[359px]:p-0">
  <!-- Under 360px, where the word would take a title's room, only a dot. -->
  <span class="max-[359px]:sr-only">{m.common_new()}</span>
</span>

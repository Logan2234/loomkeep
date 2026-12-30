<script lang="ts">
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { scale } from "svelte/transition";

  // Over a cover's corner, how many episodes wait: light, as on the show's
  // wave, amber being for what is done.
  let { count, class: cls = "" }: { count: number; class?: string } = $props();

  const reduced = prefersReducedMotion();
</script>

<span
  class="text-micro absolute grid h-6.5 min-w-6.5 place-items-center rounded-full bg-[#f1efe9] px-2 leading-none font-bold text-[#15171d] tabular-nums shadow-md shadow-black/40 {cls}"
  aria-hidden="true"
  transition:scale={{ start: 0.6, duration: reduced ? 0 : 200 }}>
  {formatNumber(count)}
</span>

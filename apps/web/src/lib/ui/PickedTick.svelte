<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { backOut } from "svelte/easing";
  import { scale } from "svelte/transition";

  // The mark of the one being used, among pictures to choose from.
  let { class: cls = "" }: { class?: string } = $props();
</script>

<span
  class="bg-btn text-btn-fg grid h-6 w-6 place-items-center rounded-full {cls}"
  in:scale={{
    start: 0.4,
    duration: prefersReducedMotion() ? 0 : 280,
    easing: backOut,
  }}>
  <Icon name="check" class="h-3.5 w-3.5" />
</span>

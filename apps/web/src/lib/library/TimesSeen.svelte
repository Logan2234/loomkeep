<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "../ui/Icon.svelte";

  // A work seen more than once: "3×". On a cover it stands in a pill.
  let { count, class: cls = "" }: { count: number; class?: string } = $props();
</script>

<span
  class="inline-flex shrink-0 items-center gap-1 leading-none font-bold tabular-nums {cls}">
  <Icon name="refresh" class="h-3.5 w-3.5" />
  <span aria-hidden="true">{count}×</span>
  <span class="sr-only">{m.work_seen_times({ count })}</span>
</span>

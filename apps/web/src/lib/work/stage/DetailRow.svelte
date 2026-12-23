<script lang="ts">
  import type { Snippet } from "svelte";

  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div class="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-1.5">
  <dt class="text-dim">{label}</dt>
  <dd class="min-w-0">{@render children()}</dd>
</div>

<script lang="ts">
  import type { Snippet } from "svelte";

  // The V1 names a field in its placeholder, the V2 above it: there the
  // placeholder would only repeat the name.
  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<label
  class="v2:block v2:[&_.input]:placeholder:text-transparent contents min-w-0">
  <span class="v2:block mb-1.5 hidden text-sm font-semibold">{label}</span>
  {@render children()}
</label>

<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

<h1
  class="font-display v2:mb-2 v2:text-3xl v2:font-extrabold v2:tracking-tight text-2xl font-bold">
  {@render children()}
</h1>

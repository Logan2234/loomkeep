<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

<h1 class="font-display mb-2 text-3xl font-extrabold tracking-tight">
  {@render children()}
</h1>

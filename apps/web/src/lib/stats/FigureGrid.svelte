<script lang="ts">
  import type { Snippet } from "svelte";

  // Figures side by side. How many follows the room there is rather than the
  // screen: a pinned sidebar takes a third of a tablet's.
  let {
    columns = 4,
    class: cls = "",
    children,
  }: {
    columns?: 3 | 4 | 5;
    class?: string;
    children: Snippet;
  } = $props();

  const WIDE = {
    3: "@min-[36rem]:grid-cols-3",
    4: "@min-[36rem]:grid-cols-4",
    5: "@min-[36rem]:grid-cols-5",
  };
</script>

<div class="@container {cls}">
  <div class="grid grid-cols-2 gap-3 {WIDE[columns]}">
    {@render children()}
  </div>
</div>

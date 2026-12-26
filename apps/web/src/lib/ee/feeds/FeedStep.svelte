<script lang="ts">
  import type { Snippet } from "svelte";

  // One of the steps that take a personal link into another app.
  let { n, title, children }: { n: number; title: string; children?: Snippet } =
    $props();
</script>

<li class="flex gap-3.5">
  <span
    aria-hidden="true"
    class="bg-surface-2 grid h-6.5 w-6.5 shrink-0 place-items-center rounded-full text-sm font-bold">
    {n}
  </span>
  <div class="min-w-0 flex-1">
    <p class="leading-6.5 font-semibold">{title}</p>
    {@render children?.()}
  </div>
</li>

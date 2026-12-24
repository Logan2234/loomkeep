<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    class: className = "",
    action,
    children,
  }: {
    title: string;
    description: string;
    class?: string;
    /** On the title's line, at its end. */
    action?: Snippet;
    children: Snippet;
  } = $props();
</script>

<div class="card p-4 {className}">
  <div class="flex items-baseline gap-2">
    <h3 class="font-display text-[0.9375rem] font-bold">{title}</h3>
    {@render action?.()}
  </div>
  <p class="text-dim mt-0.5 mb-3.5 text-xs">{description}</p>
  {@render children()}
</div>

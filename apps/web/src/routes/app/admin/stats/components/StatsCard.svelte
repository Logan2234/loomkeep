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

<div
  class="card overflow-visible rounded-none border-0 bg-transparent p-0 {className}">
  <div class="flex items-baseline gap-2">
    <h3 class="font-sans text-lg font-semibold">
      {title}
    </h3>
    {@render action?.()}
  </div>
  <p class="text-dim mt-0.5 mb-4 text-sm">{description}</p>
  {@render children()}
</div>

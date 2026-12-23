<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    href,
    label,
    value,
    hint,
    dot,
    alert = false,
    valueClass = "text-2xl",
    children,
  }: {
    href: string;
    label: string;
    value: string;
    hint: string;
    /** The status light before the label; none when the tile has no status. */
    dot?: "success" | "danger" | "dim";
    /** The hint is something to act on. */
    alert?: boolean;
    valueClass?: string;
    children?: Snippet;
  } = $props();

  const DOT_CLASS = {
    success: "bg-success",
    danger: "bg-danger",
    dim: "bg-dim",
  };
</script>

<a
  {href}
  class="bg-surface hover:bg-surface-2 flex flex-col gap-1 p-4 transition-colors">
  <span class="text-dim flex items-center gap-1.5 text-xs font-semibold">
    {#if dot}
      <span class="h-1.5 w-1.5 rounded-full {DOT_CLASS[dot]}"></span>
    {/if}
    {label}
  </span>
  <span class="font-display {valueClass} font-extrabold">{value}</span>
  <span class="text-xs {alert ? 'text-danger font-semibold' : 'text-dim'}">
    {hint}
  </span>
  {@render children?.()}
</a>

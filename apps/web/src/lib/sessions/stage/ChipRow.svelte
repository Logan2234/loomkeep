<script lang="ts" generics="T extends string | number">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import type { Snippet } from "svelte";

  // One question of a window, its likely answers side by side. "Other" opens a
  // field under them.
  let {
    label,
    options,
    value,
    disabled = false,
    onPick,
    field,
  }: {
    label: string;
    options: { value: T; label: string }[];
    value: T | null;
    disabled?: boolean;
    onPick: (value: T) => void;
    /** Under the row, while the answer needs one. */
    field?: Snippet | null;
  } = $props();

  const reduced = prefersReducedMotion();
</script>

<div role="group" aria-label={label}>
  <p class="text-dim mb-2 text-sm font-semibold" aria-hidden="true">{label}</p>
  <div class="flex gap-2">
    {#each options as option (option.value)}
      {@const on = option.value === value}
      <button
        type="button"
        class="min-h-11 min-w-0 flex-1 rounded-[10px] px-1.5 text-sm font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.96] disabled:opacity-50 max-[359px]:px-0 max-[359px]:text-xs {on
          ? 'bg-fg text-bg'
          : 'bg-surface-2 hover:bg-border'}"
        aria-pressed={on}
        {disabled}
        onclick={() => onPick(option.value)}>
        {option.label}
      </button>
    {/each}
  </div>
  {#if field}
    <div class="pt-2" transition:slide={{ duration: reduced ? 0 : 180 }}>
      {@render field()}
    </div>
  {/if}
</div>

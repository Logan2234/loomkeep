<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";

  // The one figure a window asks for, between two round buttons that keep
  // going while they are held.
  let {
    value = $bindable(),
    min,
    max,
    step = 1,
    decreaseLabel,
    increaseLabel,
    disabled = false,
    children,
  }: {
    value: number;
    min: number;
    max: number;
    step?: number;
    decreaseLabel: string;
    increaseLabel: string;
    disabled?: boolean;
    children: Snippet;
  } = $props();

  const HOLD_MS = 400;
  const REPEAT_MS = 70;

  let wait: ReturnType<typeof setTimeout> | undefined;
  let repeat: ReturnType<typeof setInterval> | undefined;

  function move(by: number) {
    value = Math.min(max, Math.max(min, value + by));
  }

  function hold(by: number) {
    release();
    wait = setTimeout(() => {
      repeat = setInterval(() => move(by), REPEAT_MS);
    }, HOLD_MS);
  }

  function release() {
    clearTimeout(wait);
    clearInterval(repeat);
  }

  $effect(() => release);
</script>

{#snippet button(icon: "minus" | "plus", by: number, label: string)}
  <button
    type="button"
    class="bg-surface-2 hover:bg-border grid h-13 w-13 shrink-0 touch-manipulation place-items-center rounded-full transition-[background-color,transform,opacity] duration-150 select-none active:scale-90 disabled:opacity-40"
    aria-label={label}
    disabled={disabled || (by < 0 ? value <= min : value >= max)}
    onclick={() => move(by)}
    onpointerdown={() => hold(by)}
    onpointerup={release}
    onpointerleave={release}
    onpointercancel={release}>
    <Icon name={icon} class="h-5 w-5" />
  </button>
{/snippet}

<div class="flex items-center justify-center gap-4">
  {@render button("minus", -step, decreaseLabel)}
  {@render children()}
  {@render button("plus", step, increaseLabel)}
</div>

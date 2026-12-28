<script lang="ts">
  import {
    DARK_THEME,
    LIGHT_THEME,
    type ThemeDefinition,
  } from "#lib/constants/theme-definitions.js";
  import PickedTick from "#lib/ui/PickedTick.svelte";
  import { theme } from "#lib/ui/theme.svelte.js";

  const {
    theme: t,
    class: cls = "w-38",
  }: { theme: ThemeDefinition; class?: string } = $props();

  const active = $derived(theme.choice === t.mode);
</script>

{#snippet page(colors: ThemeDefinition, clip = "")}
  <span
    class="absolute inset-0 flex flex-col gap-2 p-3 {clip}"
    style:background={colors.bg}>
    <span
      class="h-1.5 w-2/5 rounded-full transition-[width] duration-400 ease-out group-hover:w-3/5"
      style:background={colors.accent}></span>
    <span
      class="h-1 w-3/5 rounded-full transition-[width] duration-400 ease-out group-hover:w-2/5"
      style:background={colors.line}></span>
  </span>
{/snippet}

<button
  type="button"
  class="group {cls} min-w-0 text-left"
  aria-pressed={active}
  onclick={() => theme.set(t.mode)}>
  <span
    class="border-border/60 relative block h-17 overflow-hidden rounded-[14px] border transition-[translate,scale] duration-200 ease-out group-hover:-translate-y-0.75 group-active:scale-[0.97] motion-reduce:transition-none sm:h-22 {active
      ? 'ring-btn ring-offset-bg ring-2 ring-offset-2'
      : ''}">
    {#if t.mode === "system"}
      {@render page(DARK_THEME)}
      {@render page(
        LIGHT_THEME,
        "[clip-path:polygon(62%_0,100%_0,100%_100%,34%_100%)]",
      )}
    {:else}
      {@render page(t.mode === "dark" ? DARK_THEME : LIGHT_THEME)}
    {/if}
    {#if active}<PickedTick class="absolute top-2 right-2" />{/if}
  </span>
  <span
    class="mt-2.5 block text-[0.9375rem] {active
      ? 'font-semibold'
      : 'text-soft group-hover:text-fg font-medium transition-colors duration-150'}">
    {t.label}
  </span>
</button>

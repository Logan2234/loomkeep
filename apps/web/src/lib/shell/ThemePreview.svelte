<script lang="ts">
  import {
    DARK_THEME,
    LIGHT_THEME,
    type ThemeDefinition,
  } from "#lib/constants/theme-definitions.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PickedTick from "#lib/ui/PickedTick.svelte";
  import { theme } from "#lib/ui/theme.svelte.js";

  const {
    theme: t,
    class: cls = isUiV2() ? "w-38" : "w-28",
  }: { theme: ThemeDefinition; class?: string } = $props();

  // The V2's own light and dark.
  const NIGHT = { ...DARK_THEME, bg: "#0e0f13", line: "#6d7282" };
  const DAY = {
    ...LIGHT_THEME,
    bg: "#f7f5f4",
    line: "#8b8f99",
    accent: "#f5b841",
  };

  const active = $derived(theme.choice === t.mode);
</script>

{#snippet screen(colors: ThemeDefinition, cls = "")}
  <div class={cls} style="background:{colors.bg}">
    <div
      class="flex h-3 items-center gap-1 px-1.5"
      style="background:{colors.surface}">
      <span class="h-1 w-1 rounded-full" style="background:{colors.accent}"
      ></span>
      <span class="h-0.5 w-3 rounded-full" style="background:{colors.line}"
      ></span>
    </div>
    <div class="flex flex-col gap-1 p-1.5">
      <span
        class="h-0.5 rounded-full"
        style="width:55%;background:{colors.line}"></span>
      <span
        class="h-0.5 rounded-full"
        style="width:35%;background:{colors.accent}"></span>
    </div>
  </div>
{/snippet}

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

{#if isUiV2()}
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
        {@render page(NIGHT)}
        {@render page(
          DAY,
          "[clip-path:polygon(62%_0,100%_0,100%_100%,34%_100%)]",
        )}
      {:else}
        {@render page(t.mode === "dark" ? NIGHT : DAY)}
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
{:else}
  <button
    type="button"
    class="{cls} min-w-0 rounded-lg border p-2 text-center transition-[border-color,translate,scale,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-95 {active
      ? 'border-accent'
      : 'border-border hover:border-accent/50'}"
    aria-pressed={active}
    onclick={() => theme.set(t.mode)}>
    <div class="relative mb-2 overflow-hidden rounded">
      {#if t.mode === "system"}
        {@render screen(DARK_THEME)}
        {@render screen(
          LIGHT_THEME,
          "absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]",
        )}
        <svg
          class="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true">
          <line
            x1="100"
            y1="0"
            x2="0"
            y2="100"
            stroke="#f5b841"
            stroke-width="1.5"
            vector-effect="non-scaling-stroke" />
        </svg>
      {:else}
        {@render screen(t)}
      {/if}
    </div>
    <span class="text-xs font-semibold {active ? 'text-accent' : 'text-dim'}">
      {t.label}
    </span>
  </button>
{/if}

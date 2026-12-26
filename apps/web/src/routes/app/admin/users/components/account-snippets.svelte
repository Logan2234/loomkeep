<script lang="ts" module>
  // What the sections of an account's page are drawn with.
  import type { Snippet } from "svelte";

  export { panelTitle, row };

  /** A panel, straight on the page. */
  export const PANEL =
    "card overflow-visible rounded-none border-0 bg-transparent";

  export const PANELS =
    "gap-x-12 gap-y-9 grid gap-3 md:grid-cols-2 [&>*]:min-w-0";
</script>

{#snippet panelTitle(text: string, count?: number, action?: Snippet)}
  <div
    class="border-border flex items-baseline gap-2 border-b-0 px-0 py-2.5 pt-0 pb-1.5">
    <h3 class="text-fg text-lg font-semibold tracking-normal normal-case">
      {text}
    </h3>
    {#if count !== undefined}
      <span class="text-dim inline">{count}</span>
    {/if}
    {#if action}
      <span class="ml-auto text-sm font-semibold">{@render action()}</span>
    {/if}
  </div>
{/snippet}

{#snippet row(label: string, value: string, tone: string = "text-fg")}
  <div
    class="flex min-h-11.5 items-center justify-between gap-5 px-0 py-2.5 text-sm text-[0.95rem]">
    <dt class="text-soft">{label}</dt>
    <dd class="min-w-0 text-right font-semibold break-words {tone}">{value}</dd>
  </div>
{/snippet}

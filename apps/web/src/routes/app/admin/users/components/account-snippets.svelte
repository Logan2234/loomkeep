<script lang="ts" module>
  // What the sections of an account's page are drawn with.
  import type { Snippet } from "svelte";

  export { panelTitle, row };

  /** A panel: a card in the V1, straight on the page in the V2. */
  export const PANEL =
    "card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent overflow-hidden";

  export const PANELS =
    "v2:gap-x-12 v2:gap-y-9 grid gap-3 md:grid-cols-2 [&>*]:min-w-0";
</script>

{#snippet panelTitle(text: string, count?: number, action?: Snippet)}
  <div
    class="border-border v2:border-b-0 v2:px-0 v2:pt-0 v2:pb-1.5 flex items-baseline gap-2 border-b px-4 py-2.5">
    <h3
      class="text-dim text-micro v2:text-fg v2:text-lg v2:font-semibold v2:tracking-normal v2:normal-case font-bold tracking-wider uppercase">
      {text}
    </h3>
    {#if count !== undefined}
      <span class="text-dim v2:inline hidden">{count}</span>
    {/if}
    {#if action}
      <span class="ml-auto text-sm font-semibold">{@render action()}</span>
    {/if}
  </div>
{/snippet}

{#snippet row(label: string, value: string, tone: string = "text-fg")}
  <div
    class="v2:min-h-11.5 v2:items-center v2:gap-5 v2:px-0 v2:text-[0.95rem] flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
    <dt class="text-dim v2:text-soft">{label}</dt>
    <dd class="min-w-0 text-right font-semibold break-words {tone}">{value}</dd>
  </div>
{/snippet}

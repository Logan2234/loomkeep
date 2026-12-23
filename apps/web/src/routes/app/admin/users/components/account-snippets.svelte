<script lang="ts" module>
  // What the sections of an account's page are drawn with.
  export { panelTitle, row };
</script>

{#snippet panelTitle(text: string)}
  <h3
    class="text-dim text-micro border-border border-b px-4 py-2.5 font-bold tracking-wider uppercase">
    {text}
  </h3>
{/snippet}

{#snippet row(label: string, value: string, tone: string = "text-fg")}
  <div class="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
    <dt class="text-dim">{label}</dt>
    <dd class="min-w-0 text-right font-semibold break-words {tone}">{value}</dd>
  </div>
{/snippet}

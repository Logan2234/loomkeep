<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { useStarterEntry } from "./starter-entry.svelte";

  const starter = useStarterEntry();
</script>

{#if starter.offered}
  <a
    href="/app/starter"
    class="bg-surface group mb-4 flex items-center gap-4 rounded-2xl p-4 transition-transform duration-150 ease-out hover:-translate-y-0.5 motion-reduce:transition-none">
    <span class="flex shrink-0" aria-hidden="true">
      {#each [-8, 0, 8] as tilt, i (i)}
        <span
          class="border-surface from-accent/50 to-surface-2 -ml-3 block h-12 w-8 rounded-md border-2 bg-linear-to-br shadow transition-transform duration-200 ease-out group-hover:rotate-0 first:ml-0"
          style:rotate={`${tilt}deg`}>
        </span>
      {/each}
    </span>
    <span class="min-w-0 flex-1">
      <span class="block font-semibold">{m.starter_entry_title()}</span>
      <span class="text-dim block text-sm">{m.starter_entry_desc()}</span>
    </span>
    <span class="btn btn-primary shrink-0 text-sm">
      {m.onboarding_start()}
    </span>
  </a>
{/if}

<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";

  // Where an import stands: nothing is written before the last step.
  let {
    current,
    first = m.import_step_input(),
  }: {
    current: 0 | 1 | 2;
    /** What the first step asks for, when it isn't a file. */
    first?: string;
  } = $props();

  const steps = $derived([first, m.import_step_review(), m.import_step_done()]);
</script>

<ol
  aria-label={m.import_steps_label()}
  class="mb-7 flex items-center gap-2 text-[0.9375rem] font-semibold md:gap-3">
  {#each steps as step, i (step)}
    {@const here = i === current}
    <li
      aria-current={here ? "step" : undefined}
      class="flex items-center gap-2 whitespace-nowrap md:gap-3 {here
        ? ''
        : 'text-dim'}">
      {#if i > 0}
        <span class="bg-surface-2 h-0.5 w-6 md:w-11" aria-hidden="true"></span>
      {/if}
      <span
        aria-hidden="true"
        class="grid h-6.5 w-6.5 place-items-center rounded-full text-[0.8125rem] transition-colors duration-200 {here
          ? 'bg-btn text-btn-fg'
          : 'bg-surface-2'}">
        {#if i < current}
          <Icon name="check" class="h-3.5 w-3.5" />
        {:else}
          {i + 1}
        {/if}
      </span>
      <span class={here ? "" : "max-md:sr-only"}>{step}</span>
    </li>
  {/each}
</ol>

<script lang="ts">
  // A bare createApiMutation behind buttons, for the mutation layer's own
  // spec: the layer needs a component (useQueryClient) to run in. "Run"
  // calls it without arguments, each of `calls` with its own.
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import type { Invalidation } from "#lib/api/invalidations.js";

  let {
    run,
    invalidates,
    calls = [],
  }: {
    run: (args?: string) => Promise<unknown>;
    invalidates?: Invalidation;
    calls?: string[];
  } = $props();

  const mut = createApiMutation<string | undefined>(() => ({
    mutate: run,
    invalidates,
  }));
</script>

<button type="button" onclick={() => mut.mutate(undefined)}>Run</button>
{#each calls as call (call)}
  <button type="button" onclick={() => mut.mutate(call)}>{call}</button>
{/each}
{#if mut.error}<p role="alert">{mut.error}</p>{/if}

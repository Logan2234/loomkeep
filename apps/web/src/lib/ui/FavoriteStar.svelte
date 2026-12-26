<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { popWhen } from "#lib/ui/pop.js";
  import { scale } from "svelte/transition";

  // The star of a favorites button. Turned on, it bursts.
  let {
    on,
    class: cls = "h-4 w-4",
    fill = "fill-current",
  }: { on: boolean; class?: string; fill?: string } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();
  let burst = $state(false);
  // svelte-ignore state_referenced_locally
  let was = on;

  $effect(() => {
    burst = on && !was && !reduced;
    was = on;
  });
</script>

{#if v2}
  <span class="relative grid place-items-center" use:popWhen={on}>
    <Icon name="star" class="{cls} {on ? fill : ''}" />
    {#if burst}
      {#each [0, 60, 120, 180, 240, 300] as angle (angle)}
        <i
          class="star-spark"
          style:--angle={`${angle}deg`}
          onanimationend={() => (burst = false)}></i>
      {/each}
    {/if}
  </span>
{:else}
  {#key on}
    <span in:scale|global={{ duration: reduced ? 0 : 200, start: 0.5 }}>
      <Icon name="star" class="{cls} {on ? fill : ''}" />
    </span>
  {/key}
{/if}

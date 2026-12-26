<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { popWhen } from "#lib/ui/pop.js";

  // The star of a favorites button. Turned on, it bursts.
  let {
    on,
    class: cls = "h-4 w-4",
    fill = "fill-current",
  }: { on: boolean; class?: string; fill?: string } = $props();

  const reduced = prefersReducedMotion();
  let burst = $state(false);
  // svelte-ignore state_referenced_locally
  let was = on;

  $effect(() => {
    burst = on && !was && !reduced;
    was = on;
  });
</script>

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

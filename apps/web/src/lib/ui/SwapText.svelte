<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  // A word that changes in place: in the V2 the old one rolls out as the new
  // one rolls in, and what holds it takes its width in the same movement.
  let {
    text,
    icon,
    iconClass = "h-4 w-4",
  }: { text: string; icon?: IconName; iconClass?: string } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();
  const roll = (y: string) => ({
    y,
    duration: reduced ? 0 : 240,
    easing: cubicOut,
  });
  let box = $state<HTMLElement | null>(null);
  let width = 0;

  // The leaving word is out of the flow, so the box is already as wide as the
  // new one.
  $effect(() => {
    void text;
    if (!box) return;
    const next = box.offsetWidth;
    if (width && next && next !== width && !reduced) {
      box.animate?.([{ width: `${width}px` }, { width: `${next}px` }], {
        duration: 240,
        easing: "ease-out",
      });
    }
    width = next;
  });

  // Out of the flow at once, or both words would hold the box open.
  function leave(node: HTMLElement) {
    node.style.position = "absolute";
    node.style.inset = "0 auto auto 0";
    return fly(node, roll("-100%"));
  }
</script>

{#snippet face()}
  {#if icon}<Icon
      name={icon}
      class="{icon === 'check' && v2 ? 'draw-in' : ''} {iconClass}" />{/if}
  {text}
{/snippet}

{#if v2}
  <!-- `clip`, not `hidden`, which would sit the box on its bottom edge rather
       than on the baseline of its word. -->
  <span bind:this={box} class="relative inline-flex overflow-clip">
    {#key text}
      <span
        class="inline-flex items-center gap-2 whitespace-nowrap"
        in:fly={roll("100%")}
        out:leave>
        {@render face()}
      </span>
    {/key}
  </span>
{:else}
  {@render face()}
{/if}

<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { ringWhen } from "#lib/ui/pop.js";

  // The bell of a button that turns alerts on and off: it rings when they come
  // on, and is struck through when they go.
  let { on, class: cls = "h-4 w-4" }: { on: boolean; class?: string } =
    $props();
</script>

{#if isUiV2()}
  <span class="relative grid" use:ringWhen={on}>
    <Icon name="bell" class={cls} />
    <svg
      class="absolute inset-0 {cls}"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      aria-hidden="true">
      <path class="bell-bar" class:struck={!on} d="M3.5 3.5l17 17" />
    </svg>
  </span>
{:else}
  <Icon name={on ? "bell" : "bell-off"} class={cls} />
{/if}

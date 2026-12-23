<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";

  let { icon, emoji }: { icon: IconName; emoji?: string } = $props();
</script>

{#if emoji}
  <!-- Flex, not grid: an emoji wider than the box spills over evenly. -->
  <span
    class="flex h-5 w-5 shrink-0 items-center justify-center text-base leading-none"
    aria-hidden="true">
    {emoji}
  </span>
{:else}
  <Icon name={icon} class="text-accent h-5 w-5 shrink-0" />
{/if}

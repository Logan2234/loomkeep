<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";

  let { icon, emoji }: { icon: IconName; emoji?: string } = $props();
</script>

{#if emoji}
  <span
    class="grid h-5 w-5 shrink-0 place-items-center text-[1.05rem] leading-none"
    aria-hidden="true">
    {emoji}
  </span>
{:else}
  <Icon name={icon} class="text-accent h-5 w-5 shrink-0" />
{/if}

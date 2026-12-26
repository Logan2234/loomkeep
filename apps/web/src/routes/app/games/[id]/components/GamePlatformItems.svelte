<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";

  // The platforms a game came out on, or none said, for a menu.
  let {
    platform,
    platforms,
    close,
    onChange,
  }: {
    platform: string | null;
    platforms: string[];
    close: () => void;
    onChange: (platform: string | null) => void;
  } = $props();
</script>

{#snippet check(on: boolean)}
  <span class="text-accent grid h-4 w-4 place-items-center">
    {#if on}<Icon name="check" class="h-3.5 w-3.5" />{/if}
  </span>
{/snippet}

<button
  role="menuitemradio"
  aria-checked={platform === null}
  class="menu-item"
  onclick={() => {
    close();
    if (platform !== null) onChange(null);
  }}>
  {@render check(platform === null)}
  {m.game_platform_unset()}
</button>
<div class="border-border my-1 border-t"></div>
{#each platforms as option (option)}
  <button
    role="menuitemradio"
    aria-checked={platform === option}
    class="menu-item"
    onclick={() => {
      close();
      if (platform !== option) onChange(option);
    }}>
    {@render check(platform === option)}
    {option}
  </button>
{/each}

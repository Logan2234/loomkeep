<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import type { XpGained } from "./xp-gain.svelte";

  // "+10 XP", floating up once from the level it was added to. Its parent is
  // positioned.
  let { gain }: { gain: XpGained | null } = $props();
</script>

{#key gain?.at}
  {#if gain}
    <span
      class="xp-gain text-accent text-micro pointer-events-none absolute -top-2 left-1/2 font-mono font-bold whitespace-nowrap"
      aria-hidden="true">
      {m.gamification_xp_award({ xp: gain.xp })}
    </span>
  {/if}
{/key}

<style>
  .xp-gain {
    animation: rise 0.9s ease-out forwards;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translate(-50%, 4px);
    }
    30% {
      opacity: 1;
    }
    to {
      opacity: 0;
      transform: translate(-50%, -14px);
    }
  }
</style>

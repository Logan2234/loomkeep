<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { levelProgress } from "@loomkeep/shared/rules";

  let {
    xp,
    quiet = false,
  }: {
    xp: number | null | undefined;
    /** Beside a name, where the amber would take the eye first. */
    quiet?: boolean;
  } = $props();

  const level = $derived(
    xp === undefined || xp === null ? undefined : levelProgress(xp).level,
  );
</script>

{#if xp !== undefined && xp !== null}
  <span
    class="inline-flex items-center text-xs {quiet
      ? 'text-dim'
      : 'text-accent font-mono font-bold'}"
    title={m.gamification_level({ level: level! })}>
    {m.gamification_level_badge({ level: level! })}
  </span>
{/if}

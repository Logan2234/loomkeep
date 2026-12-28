<script lang="ts">
  import { formatNumber } from "#lib/ui/format.js";
  import { popWhen } from "#lib/ui/pop.js";
  import SwapText from "#lib/ui/SwapText.svelte";

  // A reaction and how many gave it: it pops when one gives it oneself, and
  // its count rolls.
  let { glyph, count, mine }: { glyph: string; count: number; mine: boolean } =
    $props();
</script>

<span class="inline-block" use:popWhen={mine}>{glyph}</span>
{#if count > 0}
  <span class="tabular-nums"><SwapText text={formatNumber(count)} /></span>
{/if}

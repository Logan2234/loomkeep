<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { popWhen } from "#lib/ui/pop.js";
  import SwapText from "#lib/ui/SwapText.svelte";

  // A reaction and how many gave it: it pops when one gives it oneself, and
  // its count rolls.
  let { glyph, count, mine }: { glyph: string; count: number; mine: boolean } =
    $props();
</script>

{#if isUiV2()}
  <span class="inline-block" use:popWhen={mine}>{glyph}</span>
  {#if count > 0}
    <span class="tabular-nums"><SwapText text={formatNumber(count)} /></span>
  {/if}
{:else}
  {glyph}
  <span class="tabular-nums">{count > 0 ? formatNumber(count) : ""}</span>
{/if}

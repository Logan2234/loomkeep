<script lang="ts">
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";

  // The way back from a page built on `WorkStage`, there and usable from the
  // skeleton on.
  let { href, label }: { href: string; label: string } = $props();
</script>

<a
  {href}
  onclick={goBack}
  aria-label={layout.compact ? label : undefined}
  class="stage-button h-11 w-fit shrink-0 gap-2 px-3 text-sm font-semibold md:pr-4">
  <Icon name="chevron-left" class="h-5 w-5" />
  {#if !layout.compact}{label}{/if}
</a>

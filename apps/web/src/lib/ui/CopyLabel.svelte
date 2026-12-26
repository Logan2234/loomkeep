<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import SwapText from "#lib/ui/SwapText.svelte";

  // What a copy button says, before and for a moment after. The button around
  // it turns green meanwhile (ui-v2.css).
  let {
    copied,
    label,
    copiedLabel,
    icon,
  }: {
    copied: boolean;
    label: string;
    copiedLabel: string;
    icon?: IconName;
  } = $props();
</script>

<span class="contents" class:is-copied={copied}>
  <SwapText
    text={copied ? copiedLabel : label}
    icon={copied && icon ? "check" : icon} />
</span>

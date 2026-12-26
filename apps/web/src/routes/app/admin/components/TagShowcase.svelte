<script lang="ts">
  import BetaBadge from "#lib/premium/BetaBadge.svelte";
  import EarlyAccessBadge from "#lib/premium/EarlyAccessBadge.svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import KeyCap from "#lib/ui/KeyCap.svelte";
  import Pill from "#lib/ui/Pill.svelte";
  import type { Tone } from "#lib/ui/tone.js";
  import { m } from "#lib/paraglide/messages.js";

  const TONES: Tone[] = ["accent", "success", "warning", "danger", "neutral"];
</script>

<div class="flex flex-col gap-5">
  <div class="flex flex-wrap items-center gap-3">
    <button type="button" class="chip">{m.admin_components_chip_idle()}</button>
    <button type="button" class="chip chip-on">{m.common_active()}</button>
    <NewBadge />
    <BetaBadge />
    <EarlyAccessBadge />
    <span class="bg-surface-2 relative h-9 w-9 rounded-lg">
      <PremiumLockBadge />
    </span>
  </div>
  <div class="flex flex-wrap items-center gap-3">
    {#each TONES as tone (tone)}
      <Pill {tone}>{tone}</Pill>
    {/each}
    {#each TONES as tone (tone)}
      <Pill {tone} small>{tone}</Pill>
    {/each}
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {#each ["Ctrl", "K", "?"] as key (key)}
      <KeyCap label={key} lit={key === "?"} />
    {/each}
  </div>
</div>

<script lang="ts">
  import { TIER_FILL } from "../labels";
  import type { AchievementDto } from "#lib/api/generated/contracts.js";
  import { metalOf } from "#lib/gamification/achievement-groups.js";
  import { m } from "#lib/paraglide/messages.js";

  let { entries }: { entries: AchievementDto[] } = $props();

  const single = $derived(entries.length === 1);
  const earned = $derived(entries.filter((e) => e.unlocked).length);
</script>

<span
  class="flex items-center gap-1"
  title={m.gamification_pips_title({
    earned,
    total: entries.length,
  })}>
  {#each entries as entry, index (entry.key ?? index)}
    <i
      class="block h-1 rounded-full border {single
        ? 'w-5'
        : 'w-3.5'} {entry.unlocked
        ? TIER_FILL[metalOf(entry)]
        : 'border-border bg-surface-2'}">
    </i>
  {/each}
</span>

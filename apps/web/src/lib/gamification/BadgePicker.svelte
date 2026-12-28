<script lang="ts">
  import type { AchievementDto } from "#lib/api/generated/contracts.js";
  import { createEquip } from "#lib/gamification/equip.svelte.js";
  import { metalOf } from "./achievement-groups.js";
  import Medal from "#lib/gamification/Medal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Modal from "#lib/ui/Modal.svelte";
  import { achievementName, entryIcon } from "./achievement-labels.js";

  // Fills a free place of the profile with an achievement already earned.
  let { entries, onclose }: { entries: AchievementDto[]; onclose: () => void } =
    $props();

  const { toggle } = createEquip();
</script>

<Modal title={m.gamification_showcase_pick()} {onclose}>
  <div class="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4">
    {#each entries as entry (entry.key)}
      <button
        type="button"
        class="hover:bg-surface-2 flex flex-col items-center gap-2 rounded-xl px-1 py-3 text-center text-sm leading-tight font-semibold transition-[background-color,transform] active:scale-[0.96]"
        onclick={() => {
          toggle(entry);
          onclose();
        }}>
        <Medal
          icon={entryIcon(entry)}
          tier={metalOf(entry)}
          family={entry.family}
          size={60} />
        {achievementName(entry)}
      </button>
    {/each}
  </div>
</Modal>

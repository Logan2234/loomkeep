<script lang="ts">
  import { createEquip } from "#lib/gamification/equip.svelte.js";
  import Medal from "#lib/gamification/Medal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { MAX_EQUIPPED_BADGES } from "@loomkeep/shared/contracts";
  import {
    type AchievementGroup,
    metalOf,
  } from "#lib/gamification/achievement-groups.js";
  import {
    achievementDescription,
    achievementName,
    contextNote,
    groupIcon,
    rarityLabel,
    tierLabel,
  } from "../labels";

  // One family of tiers: each goal, how rare it is, what it pays,
  // and the one to wear on the profile.
  let {
    group,
    equippedCount,
    onclose,
  }: {
    group: AchievementGroup;
    equippedCount: number;
    onclose: () => void;
  } = $props();

  const { toggle, busy } = createEquip();
  const note = $derived(contextNote(group));
  const progress = $derived(group.next?.progress ?? null);
  const name = $derived(achievementName(group.next ?? group.entries.at(-1)!));
</script>

<Modal title={name} {onclose}>
  {#snippet leading()}
    <Medal
      icon={groupIcon(group)}
      tier={group.reachedTier}
      family={group.family}
      size={64} />
  {/snippet}

  {#if progress}
    <div class="mb-5">
      <ProgressBar
        value={(progress.current / progress.target) * 100}
        label={m.common_selection_summary({
          label: m.common_progress(),
          selection: name,
        })}
        height="h-2" />
      <p class="text-dim mt-2 text-sm">
        {m.gamification_progress({
          current: formatNumber(progress.current),
          target: formatNumber(progress.target),
        })}
      </p>
    </div>
  {/if}

  <ul class="flex flex-col gap-1" aria-label={m.gamification_details_label()}>
    {#each group.entries as entry, i (entry.key ?? i)}
      {@const blocked = !entry.equipped && equippedCount >= MAX_EQUIPPED_BADGES}
      {@const label = entry.equipped
        ? m.gamification_unequip_badge()
        : m.gamification_equip_badge()}
      <li class="flex min-h-14 items-center gap-3">
        <Medal
          icon={entry.unlocked ? "check" : "lock"}
          tier={entry.unlocked ? metalOf(entry) : null}
          family={group.family}
          size={34} />
        <span class="min-w-0 flex-1">
          <span class="block leading-snug {entry.unlocked ? '' : 'text-soft'}">
            {#if entry.tier}
              <span class="sr-only">{tierLabel(entry.tier)}</span>
            {/if}
            {achievementDescription(entry)}
          </span>
          <span class="text-dim block text-sm">
            {[
              entry.xpAward === null
                ? null
                : m.gamification_xp_award({ xp: formatNumber(entry.xpAward) }),
              rarityLabel(entry.rarity),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {#if entry.unlocked && !entry.secret}
          <Tooltip
            text={blocked
              ? m.apierr_gamification_badge_limit_reached()
              : label}>
            <button
              type="button"
              class="btn-icon h-10 w-10 {entry.equipped
                ? 'bg-btn text-btn-fg hover:bg-btn hover:text-btn-fg'
                : ''}"
              disabled={blocked || busy(entry.key)}
              aria-pressed={entry.equipped}
              aria-label={label}
              onclick={() => toggle(entry)}>
              <Icon
                name={entry.equipped ? "pin-filled" : "pin"}
                class="h-4.5 w-4.5" />
            </button>
          </Tooltip>
        {/if}
      </li>
    {/each}
  </ul>

  {#if note.length > 0}
    <p class="text-dim mt-4 text-sm">
      {#each note as segment, i (i)}{#if segment.strong}<b
            class="text-fg font-semibold">
            {segment.text}
          </b>{:else}{segment.text}{/if}{/each}
    </p>
  {/if}
</Modal>

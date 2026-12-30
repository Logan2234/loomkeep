<script lang="ts">
  import type { AchievementDto } from "#lib/api/generated/contracts.js";
  import Medal from "#lib/gamification/Medal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import { MAX_EQUIPPED_BADGES } from "@loomkeep/shared/contracts";
  import {
    closestGroups,
    equippableEntries,
    groupAchievements,
    metalOf,
    sectionsByFamily,
    summarize,
  } from "#lib/gamification/achievement-groups.js";
  import {
    achievementDescription,
    achievementName,
    entryIcon,
    familyLabel,
    groupIcon,
  } from "../labels";
  import AchievementDetail from "./AchievementDetail.svelte";
  import AchievementTile from "./AchievementTile.svelte";
  import BadgePicker from "#lib/gamification/BadgePicker.svelte";

  let {
    list,
    highlightKey,
  }: {
    list: AchievementDto[];
    /** The achievement the unlock bubble led here for. */
    highlightKey: string | null;
  } = $props();

  const summary = $derived(summarize(list));
  const groups = $derived(groupAchievements(list));
  const sections = $derived(sectionsByFamily(groups));
  const closest = $derived(closestGroups(groups));
  const equipped = $derived(list.filter((entry) => entry.equipped));
  const candidates = $derived(equippableEntries(groups));
  const free = $derived(Math.max(0, MAX_EQUIPPED_BADGES - equipped.length));

  let openId = $state<string | null>(null);
  const openGroup = $derived(groups.find((group) => group.id === openId));
  let picking = $state(false);

  const groupOf = (entry: AchievementDto) =>
    groups.find((group) => group.entries.includes(entry))?.id ?? null;
</script>

<div
  class="grid grid-cols-[minmax(0,1fr)] gap-9 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-18 md:max-lg:flex md:max-lg:flex-wrap md:max-lg:gap-y-9">
  <div class="md:max-lg:grow md:max-lg:basis-60">
    <p class="flex items-baseline gap-3">
      <span
        class="font-display text-6xl leading-none font-extrabold md:text-7xl">
        {formatNumber(summary.unlocked)}
      </span>
      <span class="text-soft">
        {m.gamification_unlocked_of({ total: formatNumber(summary.total) })}
      </span>
    </p>
    <ProgressBar
      value={summary.ratio * 100}
      label={m.gamification_hero_progress_label()}
      height="h-2"
      class="mt-4" />
    <p class="text-dim mt-2.5 text-sm">
      {m.gamification_hero_xp({ xp: formatNumber(summary.xpEarned) })},
      {(summary.secretsFound === 1
        ? m.gamification_secrets_found_one
        : m.gamification_hero_secrets)({
        found: formatNumber(summary.secretsFound),
        total: formatNumber(summary.secretsTotal),
      })}
    </p>
  </div>

  {#if equipped.length > 0 || candidates.length > 0}
    <section>
      <h2 class="font-display mb-3.5 text-xl font-bold">
        {m.gamification_showcase_title()}
      </h2>
      <div class="flex gap-4">
        {#each equipped as entry (entry.key)}
          <button
            type="button"
            class="flex w-22 flex-col items-center gap-2 text-center text-sm leading-tight font-semibold transition-[color,scale] active:scale-[0.96]"
            aria-haspopup="dialog"
            onclick={() => (openId = groupOf(entry))}>
            <span class="face face-bare">
              <Medal
                icon={entryIcon(entry)}
                tier={metalOf(entry)}
                family={entry.family}
                size={72} />
            </span>
            {achievementName(entry)}
          </button>
        {/each}
        {#each { length: free } as _, i (i)}
          <button
            type="button"
            class="text-dim enabled:hover:text-fg group flex w-22 flex-col items-center gap-2 text-center text-sm transition-[color,transform] enabled:active:scale-[0.96]"
            aria-label={m.gamification_showcase_pick()}
            aria-haspopup="dialog"
            disabled={candidates.length === 0}
            onclick={() => (picking = true)}>
            <span
              class="border-border group-enabled:group-hover:border-accent grid h-18 w-18 place-items-center rounded-full border-2 border-dashed transition-colors">
              <Icon name="plus" class="h-5.5 w-5.5" />
            </span>
            {m.gamification_showcase_free()}
          </button>
        {/each}
      </div>
    </section>
  {/if}
</div>

{#if closest.length > 0}
  <section class="mt-11">
    <h2 class="font-display mb-3.5 text-xl font-bold">
      {m.gamification_closest_title()}
    </h2>
    <div
      class="grid gap-x-8 gap-y-2 md:max-lg:grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] lg:grid-cols-3">
      {#each closest as group (group.id)}
        {@const next = group.next!}
        {@const progress = next.progress!}
        <button
          type="button"
          class="hover:bg-hover -mx-2.5 flex items-center gap-3.5 rounded-xl px-2.5 py-2 text-left transition-colors"
          aria-haspopup="dialog"
          onclick={() => (openId = group.id)}>
          <Medal
            icon={groupIcon(group)}
            tier={null}
            family={group.family}
            size={60}
            progress={(progress.current / progress.target) * 100} />
          <span class="min-w-0">
            <b class="block font-semibold">{achievementName(next)}</b>
            <span class="text-soft block text-sm">
              {achievementDescription(next)}
            </span>
            <span class="text-dim block text-sm">
              {m.gamification_progress({
                current: formatNumber(progress.current),
                target: formatNumber(progress.target),
              })}{#if next.xpAward !== null},
                {m.gamification_xp_award({ xp: formatNumber(next.xpAward) })}
              {/if}
            </span>
          </span>
        </button>
      {/each}
    </div>
  </section>
{/if}

{#each sections as section (section.family)}
  <section class="mt-12">
    <h2 class="font-display flex items-baseline gap-2.5 text-xl font-bold">
      {familyLabel(section.family)}
      <span class="text-dim font-sans text-sm font-normal">
        {m.gamification_family_count({
          unlocked: formatNumber(section.unlockedEntries),
          total: formatNumber(section.totalEntries),
        })}
      </span>
    </h2>
    <div
      class="mt-3 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
      {#each section.groups as group (group.id)}
        <AchievementTile
          {group}
          highlighted={highlightKey !== null &&
            (group.id === highlightKey ||
              group.entries.some((entry) => entry.key === highlightKey))}
          onselect={() => (openId = group.id)} />
      {/each}
    </div>
  </section>
{/each}

{#if openGroup}
  <AchievementDetail
    group={openGroup}
    equippedCount={equipped.length}
    onclose={() => (openId = null)} />
{/if}

{#if picking}
  <BadgePicker entries={candidates} onclose={() => (picking = false)} />
{/if}

<script lang="ts">
  import type { SocialProfileDto } from "#lib/api/generated/contracts.js";
  import { getAchievements } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { tilt } from "#lib/actions/tilt.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    equippableEntries,
    groupAchievements,
    metalOf,
  } from "#lib/gamification/achievement-groups.js";
  import {
    achievementDescription,
    achievementName,
    entryIcon,
  } from "#lib/gamification/achievement-labels.js";
  import BadgePicker from "#lib/gamification/BadgePicker.svelte";
  import Medal from "#lib/gamification/Medal.svelte";
  import StreakBadge from "#lib/gamification/StreakBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { MAX_EQUIPPED_BADGES } from "@loomkeep/shared/contracts";
  import { levelProgress } from "@loomkeep/shared/rules";

  // The level: how far the next one is, the streak, the medals put
  // forward, and on one's own profile the places left for others and the way
  // to the pages behind them.
  let {
    profile,
    xp,
    selfManage,
    onOpenHistory,
  }: {
    profile: SocialProfileDto;
    xp: number;
    selfManage: boolean;
    onOpenHistory: () => void;
  } = $props();

  const STEPS = 10;

  const progress = $derived(levelProgress(xp));
  const share = $derived(
    progress.xpInLevel / (progress.xpInLevel + progress.xpToNext),
  );
  /** How full each step is, 0 to 1. */
  const steps = $derived(
    Array.from({ length: STEPS }, (_, i) =>
      Math.min(1, Math.max(0, share * STEPS - i)),
    ),
  );
  const isSelf = $derived(!!profile.relationship?.isSelf);

  const free = $derived(
    selfManage
      ? Math.max(0, MAX_EQUIPPED_BADGES - profile.equippedBadges.length)
      : 0,
  );
  const achievementsQuery = createApiQuery(() => ({
    key: keys.gamification.achievements(),
    fetch: getAchievements,
    enabled: free > 0,
  }));
  const candidates = $derived(
    equippableEntries(groupAchievements(achievementsQuery.data ?? [])),
  );
  /** A place nothing earned could fill isn't shown. */
  const suggested = $derived(candidates.slice(0, free));
  const waiting = $derived(free > 0 && achievementsQuery.loading);
  const hasMedals = $derived(
    profile.equippedBadges.length > 0 || suggested.length > 0 || waiting,
  );
  const medalSize = $derived(layout.compact ? 64 : 80);

  let picking = $state(false);
</script>

{#snippet link(icon: "trophy" | "stats" | "crown", label: string)}
  <Icon name={icon} class="h-4.5 w-4.5" />
  {label}
  <Icon name="chevron-right" class="chevron text-dim ml-auto h-4 w-4" />
{/snippet}

<section
  class="bg-surface @container rounded-[20px] px-5 py-5.5 md:px-7.5 md:py-6.5"
  aria-label={m.common_level()}>
  <div class="flex flex-wrap items-baseline gap-x-4.5 gap-y-1">
    <h2
      class="font-display text-[2.125rem] leading-tight font-extrabold tracking-tight md:text-[2rem]">
      {m.gamification_level({ level: progress.level })}
    </h2>
    <p class="text-soft">
      {m.gamification_level_xp_before_next({
        xp: formatNumber(progress.xpToNext),
        level: progress.level + 1,
      })}
    </p>
    <span class="max-md:w-full md:ml-auto">
      <StreakBadge
        days={profile.activityStats.streakDays}
        securedToday={profile.activityStats.streakSecuredToday}
        {isSelf}
        spelled
        trackKey={isSelf && auth.user ? `streak:${auth.user.id}` : undefined} />
    </span>
  </div>

  <div class="mt-4 flex gap-1 md:gap-1.5" aria-hidden="true">
    {#each steps as filled, i (i)}
      <span class="bg-surface-2 h-3 flex-1 overflow-hidden rounded">
        <span
          class="step bg-btn block h-full"
          style:width={`${filled * 100}%`}
          style:animation-delay={`${i * 45}ms`}></span>
      </span>
    {/each}
  </div>

  {#if hasMedals || selfManage}
    <div
      class="{hasMedals
        ? 'mt-6'
        : 'mt-4'} flex flex-col gap-5 @min-[36rem]:flex-row @min-[36rem]:items-center @min-[36rem]:justify-between">
      {#if hasMedals}
        <ul
          class="flex min-w-0 flex-1 justify-around gap-2 md:gap-5 @min-[36rem]:justify-start">
          {#each profile.equippedBadges as badge (badge.key)}
            <li class="slot">
              <Tooltip text={achievementDescription(badge)} placement="bottom">
                <span class="place font-semibold">
                  <span class="grid" use:tilt={{ maxDeg: 18, scale: 1.08 }}>
                    <Medal
                      icon={entryIcon(badge)}
                      tier={metalOf(badge)}
                      family={badge.family}
                      size={medalSize} />
                  </span>
                  {achievementName(badge)}
                </span>
              </Tooltip>
            </li>
          {/each}
          {#if waiting}
            {#each { length: free } as _, i (i)}
              <li class="slot place" aria-hidden="true">
                <span
                  class="skeleton rounded-full"
                  style:width={`${medalSize}px`}
                  style:height={`${medalSize}px`}></span>
              </li>
            {/each}
          {/if}
          {#each suggested as entry (entry.key)}
            <li class="slot">
              <button
                type="button"
                class="place free text-dim"
                aria-label={m.gamification_showcase_pick()}
                aria-haspopup="dialog"
                onclick={() => (picking = true)}>
                <span class="relative grid">
                  <span class="ghost grid">
                    <Medal
                      icon={entryIcon(entry)}
                      tier={metalOf(entry)}
                      family={entry.family}
                      size={medalSize} />
                  </span>
                  <span
                    class="add bg-surface-2 text-fg ring-surface absolute -right-0.5 -bottom-0.5 grid h-6.5 w-6.5 place-items-center rounded-full ring-3">
                    <Icon name="plus" class="h-3.5 w-3.5" />
                  </span>
                </span>
                {m.gamification_showcase_free()}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if selfManage}
        <nav
          class="text-soft -mx-2 flex shrink-0 flex-col text-[0.9375rem] font-semibold {hasMedals
            ? '@min-[36rem]:w-44'
            : 'in-line md:flex-row md:gap-2'}"
          aria-label={m.common_level()}>
          <a href="/app/achievements" class="way">
            {@render link("trophy", m.gamification_page_title())}
          </a>
          <button type="button" class="way" onclick={onOpenHistory}>
            {@render link("stats", m.gamification_xp_history_short())}
          </button>
          {#if appConfig.socialEnabled}
            <a href="/app/leaderboard" class="way">
              {@render link("crown", m.gamification_leaderboard_title())}
            </a>
          {/if}
        </nav>
      {/if}
    </div>
  {/if}
</section>

{#if picking}
  <BadgePicker entries={candidates} onclose={() => (picking = false)} />
{/if}

<style>
  .slot {
    flex: 1;
    min-width: 0;
    max-width: 6rem;
  }

  .place {
    display: flex;
    width: 100%;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    font-size: var(--text-sm);
    line-height: 1.25;
    text-align: center;
    hyphens: auto;
    overflow-wrap: anywhere;
  }

  @media (min-width: 768px) {
    .slot {
      max-width: 8rem;
    }

    .place {
      font-size: 1rem;
    }

    .in-line :global(.chevron) {
      display: none;
    }
  }

  .free {
    transition:
      color 150ms ease-out,
      scale 150ms ease-out;
  }

  .free:active {
    scale: 0.96;
  }

  .ghost {
    opacity: 0.32;
    filter: saturate(0.35);
    transition:
      opacity 200ms ease-out,
      filter 200ms ease-out,
      scale 240ms var(--ease-pop);
  }

  .add {
    transition:
      background-color 150ms ease-out,
      color 150ms ease-out;
  }

  @media (hover: hover) {
    .free:hover {
      color: var(--fg);
    }

    .free:hover .ghost {
      opacity: 0.8;
      filter: none;
      scale: 1.06;
    }

    .free:hover .add {
      background: var(--btn);
      color: var(--btn-fg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ghost,
    .free {
      transition: none;
    }
  }

  .way {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.5rem;
    padding-inline: 0.5rem;
    border-radius: 10px;
    transition:
      background-color 150ms ease-out,
      color 150ms ease-out;
  }

  @media (hover: hover) {
    .way:hover {
      background: var(--hover);
      color: var(--fg);
    }
  }

  .step {
    transform-origin: 0 50%;
    animation: fill 300ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  }

  @keyframes fill {
    from {
      transform: scaleX(0);
    }
  }
</style>

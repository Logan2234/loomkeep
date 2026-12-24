<script lang="ts">
  import type { SocialProfileDto } from "#lib/api/generated/contracts.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    achievementDescription,
    achievementName,
    entryIcon,
  } from "#lib/gamification/achievement-labels.js";
  import Medal from "#lib/gamification/Medal.svelte";
  import StreakBadge from "#lib/gamification/StreakBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { levelProgress } from "@loomkeep/shared/rules";

  // The V2's level: how far the next one is, the streak, the medals put
  // forward, and on one's own profile the way to the pages behind them.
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
</script>

{#snippet link(icon: "trophy" | "stats" | "crown", label: string)}
  <Icon name={icon} class="h-4.5 w-4.5" />
  {label}
  <Icon name="chevron-right" class="text-dim ml-auto h-4 w-4 max-md:hidden" />
{/snippet}

<section
  class="bg-surface rounded-[20px] px-5 py-5.5 md:px-7.5 md:py-6.5"
  aria-label={m.common_level()}>
  <div class="flex flex-wrap items-baseline gap-x-4.5 gap-y-1">
    <h2
      class="font-display text-[2.125rem] leading-tight font-extrabold tracking-tight md:text-[2.5rem]">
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

  {#if profile.equippedBadges.length > 0 || selfManage}
    <div
      class="mt-6 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      <ul class="flex justify-around gap-2 md:justify-start md:gap-5">
        {#each profile.equippedBadges as badge (badge.key)}
          <li>
            <Tooltip text={achievementDescription(badge)} placement="bottom">
              <span
                class="flex w-24 flex-col items-center gap-2 text-center text-sm leading-tight font-semibold md:w-32 md:text-base">
                <Medal
                  icon={entryIcon(badge)}
                  tier={badge.tier ?? "gold"}
                  size={layout.compact ? 64 : 76} />
                {achievementName(badge)}
              </span>
            </Tooltip>
          </li>
        {/each}
      </ul>
      {#if selfManage}
        <nav
          class="text-soft -mx-2 flex shrink-0 justify-between text-[0.9375rem] font-semibold md:w-44 md:flex-col"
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

<style>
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

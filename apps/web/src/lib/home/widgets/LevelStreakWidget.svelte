<script lang="ts">
  import { useLevelProgress } from "#lib/gamification/level-progress.svelte.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { getMyProfile } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import type { ProfileActivityStatsDto } from "#lib/api/generated/contracts.js";
  import StreakBadge from "#lib/gamification/StreakBadge.svelte";
  import StreakWeek from "#lib/gamification/StreakWeek.svelte";
  import XpGain from "#lib/gamification/XpGain.svelte";
  import { useXpGain } from "#lib/gamification/xp-gain.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.levelStreak;
  // At 3 columns the "next level in…" half of the line doesn't fit.
  const roomy = $derived(bodyOf(size).width >= 280);

  const level = useLevelProgress(() => !!auth.user);
  // The profile's level card is too tall for a 3-row widget: the same
  // numbers, on one line and a bar.
  const progress = $derived(level.progress);
  const username = $derived(auth.user?.username ?? "");
  const profileQuery = createApiQuery(() => ({
    key: keys.profile.detail(username),
    fetch: getMyProfile,
    enabled: !!auth.user,
  }));

  const activity = $derived(profileQuery.data?.activityStats);

  const body = $derived(bodyOf(size));
  // Three rows of the grid: the medal and the week, which say what they are.
  const untitled = $derived(body.height < 100);
  const beside = $derived(size.width >= 330);
  const gained = useXpGain(() => level.xp);
</script>

{#snippet streak(activity: ProfileActivityStatsDto)}
  <StreakBadge
    days={activity.streakDays}
    securedToday={activity.streakSecuredToday}
    isSelf
    spelled={isUiV2()}
    trackKey={auth.user ? `streak:${auth.user.id}` : undefined} />
{/snippet}

{#snippet medal(size: number)}
  <!-- The level in the middle of what is left before the next one. -->
  <span
    role="progressbar"
    aria-label={m.gamification_level({ level: progress!.level })}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(level.share * 100)}
    class="relative grid shrink-0 place-items-center rounded-full ring"
    style:width={`${size}px`}
    style:height={`${size}px`}
    style:--share={`${level.share * 100}%`}>
    <span
      class="coin font-display grid place-items-center rounded-full font-extrabold"
      style:width={`${size - 12}px`}
      style:height={`${size - 12}px`}
      style:font-size={`${size * (progress!.level > 99 ? 0.28 : 0.38)}px`}>
      {progress!.level}
    </span>
    <XpGain gain={gained.current} />
  </span>
{/snippet}

{#snippet left(xp: number)}
  <span class="text-soft block truncate text-sm">
    {m.gamification_level_xp_left({ xp })}
  </span>
{/snippet}

{#snippet days()}
  {#if activity?.streakDays}
    {@render streak(activity)}
  {:else if activity}
    <span class="text-soft shrink-0 text-sm">{m.home_streak_none()}</span>
  {/if}
{/snippet}

{#if isUiV2() && untitled && progress}
  <a
    href="/app/profile"
    title={def.title()}
    class="go-row group flex items-center gap-4.5 rounded-[14px] {layout.compact
      ? 'h-full'
      : 'm-1.5 h-[calc(100%-0.75rem)] px-2.75 py-1.5'}">
    {@render medal(Math.min(84, size.height - 28))}
    <span class="min-w-0 flex-1">
      <span class="mb-2.5 flex items-baseline justify-between gap-2">
        {@render days()}
        {#if beside}{@render left(progress.xpToNext)}{/if}
      </span>
      {#if activity}<StreakWeek week={activity.week} />{/if}
      {#if !beside}{@render left(progress.xpToNext)}{/if}
    </span>
  </a>
{:else}
  <WidgetShell icon={def.icon} title={def.title()} href="/app/profile">
    {#if level.loading}
      <div class="space-y-3">
        <div class="skeleton h-6 w-1/3 rounded"></div>
        <div class="skeleton h-2 w-full rounded"></div>
      </div>
    {:else if progress && isUiV2()}
      <div class="flex h-full flex-col justify-between gap-3">
        <div class="flex items-center gap-4">
          {@render medal(68)}
          <div class="min-w-0">
            <p class="font-display text-xl leading-6 font-bold">
              {m.gamification_level({ level: progress.level })}
            </p>
            <p class="text-soft text-[0.90625rem]">
              {m.home_level_before({
                xp: progress.xpToNext,
                level: progress.level + 1,
              })}
            </p>
          </div>
        </div>
        <div
          class={beside
            ? "flex items-center justify-between gap-4"
            : "space-y-2"}>
          {@render days()}
          {#if activity}
            <div class={beside ? "max-w-56 min-w-0 flex-1" : ""}>
              <StreakWeek week={activity.week} />
            </div>
          {/if}
        </div>
      </div>
    {:else if progress}
      <div class="flex h-full flex-col justify-center gap-2">
        <div class="flex items-center justify-between gap-2">
          <p class="font-display text-xl font-extrabold">
            {m.common_level()}
            <span class="text-accent">{progress.level}</span>
          </p>
          {#if activity}
            {@render streak(activity)}
          {/if}
        </div>
        <ProgressBar
          value={level.share * 100}
          label={m.common_progress()}
          height="h-2" />
        <p class="timecode text-micro truncate">
          {roomy
            ? m.gamification_level_progress({
                xpInLevel: progress.xpInLevel,
                xpForLevel: level.span,
                xpToNext: progress.xpToNext,
              })
            : m.gamification_level_xp({
                xpInLevel: progress.xpInLevel,
                xpForLevel: level.span,
              })}
        </p>
      </div>
    {:else}
      <div class="v2:items-start flex h-full items-center">
        <EmptyState compact art="trophy">
          {m.gamification_level_streak_empty()}
        </EmptyState>
      </div>
    {/if}
  </WidgetShell>
{/if}

<style>
  .ring {
    background: conic-gradient(
      var(--btn) var(--share),
      var(--surface-2-hover) 0
    );
  }

  .coin {
    background: radial-gradient(
      circle at 34% 26%,
      #ffe29a,
      #f5b942 46%,
      #b77d16
    );
    color: #33230a;
  }
</style>

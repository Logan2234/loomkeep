<script lang="ts">
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { getMyProfile, getMyProgression } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import type { ProfileActivityStatsDto } from "#lib/api/generated/contracts.js";
  import StreakBadge from "#lib/gamification/StreakBadge.svelte";
  import StreakWeek from "#lib/gamification/StreakWeek.svelte";
  import XpGain from "#lib/gamification/XpGain.svelte";
  import { useXpGain } from "#lib/gamification/xp-gain.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { levelProgress, xpForLevel } from "@loomkeep/shared/rules";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.levelStreak;
  // At 3 columns the "next level in…" half of the line doesn't fit.
  const roomy = $derived(bodyOf(size).width >= 280);

  // The same cache entries as the level-up bubble and the profile page.
  const progressionQuery = createApiQuery(() => ({
    key: keys.gamification.progression(),
    fetch: getMyProgression,
    enabled: !!auth.user,
  }));
  const username = $derived(auth.user?.username ?? "");
  const profileQuery = createApiQuery(() => ({
    key: keys.profile.detail(username),
    fetch: getMyProfile,
    enabled: !!auth.user,
  }));

  const xp = $derived(progressionQuery.data?.xp ?? null);
  const activity = $derived(profileQuery.data?.activityStats);
  // The profile's level card is too tall for a 3-row widget: the same
  // numbers, on one line and a bar.
  const progress = $derived(xp === null ? null : levelProgress(xp));
  const levelSpan = $derived(
    progress ? xpForLevel(progress.level + 1) - xpForLevel(progress.level) : 0,
  );

  // The V2 spells the streak out under the week, given a row more.
  const tall = $derived(bodyOf(size).height >= 120);
  const gained = useXpGain(() => xp);
</script>

{#snippet streak(activity: ProfileActivityStatsDto)}
  <StreakBadge
    days={activity.streakDays}
    securedToday={activity.streakSecuredToday}
    isSelf
    spelled={tall && isUiV2()}
    trackKey={auth.user ? `streak:${auth.user.id}` : undefined} />
{/snippet}

<WidgetShell icon={def.icon} title={def.title()} href="/app/profile">
  {#if progressionQuery.loading}
    <div class="space-y-3">
      <div class="skeleton h-6 w-1/3 rounded"></div>
      <div class="skeleton h-2 w-full rounded"></div>
    </div>
  {:else if progress && isUiV2()}
    <div class="flex h-full flex-col justify-between">
      <p class="flex items-baseline justify-between">
        <span
          class="font-display shrink-0 font-extrabold tracking-tight {tall
            ? 'text-3xl leading-8'
            : 'text-xl leading-6'}">
          {m.gamification_level({ level: progress.level })}
        </span>
        <span class="relative h-4 min-w-2 flex-1 self-center">
          <XpGain gain={gained.current} />
        </span>
        <span class="text-dim truncate text-sm">
          {m.gamification_level_xp_left({ xp: progress.xpToNext })}
        </span>
      </p>
      <ProgressBar
        value={levelSpan > 0 ? (progress.xpInLevel / levelSpan) * 100 : 0}
        label={m.common_progress()}
        height={tall ? "h-2" : "h-1.5"} />
      {#if activity}
        <div class="flex items-start gap-3">
          <StreakWeek week={activity.week} />
          {#if !tall}{@render streak(activity)}{/if}
        </div>
        {#if tall}{@render streak(activity)}{/if}
      {/if}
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
        value={levelSpan > 0 ? (progress.xpInLevel / levelSpan) * 100 : 0}
        label={m.common_progress()}
        height="h-2" />
      <p class="timecode text-micro truncate">
        {roomy
          ? m.gamification_level_progress({
              xpInLevel: progress.xpInLevel,
              xpForLevel: levelSpan,
              xpToNext: progress.xpToNext,
            })
          : m.gamification_level_xp({
              xpInLevel: progress.xpInLevel,
              xpForLevel: levelSpan,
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

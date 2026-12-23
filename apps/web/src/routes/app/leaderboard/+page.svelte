<script lang="ts">
  import { leaderboardPeriodOptions } from "#lib/constants/leaderboard-labels.js";
  import type { LeaderboardEntryDto } from "#lib/api/generated/contracts.js";
  import { type SelectOption } from "#lib/types/select-option.js";

  // The API caps the unpaginated list at 100 and
  // returns the viewer's own row separately when it falls outside that cut.
  import { getLeaderboard } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    type LeaderboardPeriod,
    type LeaderboardScope,
  } from "@loomkeep/shared/contracts";
  import { levelForXp, profilePath } from "@loomkeep/shared/rules";
  import LeaderboardView from "./components/LeaderboardView.svelte";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  // Podium tint for the top 3 — a left-to-right fade, same tier colors as
  // the achievements medallions (text-tier-gold/silver/bronze). The viewer's
  // own row overrides this even at rank 1: "this is you" outranks "this is
  // gold" as the thing to notice.
  function rankTextClass(entry: LeaderboardEntryDto): string {
    if (entry.isViewer) return "text-accent";
    if (entry.rank === 1) return "text-tier-gold";
    if (entry.rank === 2) return "text-tier-silver";
    if (entry.rank === 3) return "text-tier-bronze";
    return "text-fg";
  }

  function rowClass(entry: LeaderboardEntryDto): string {
    if (entry.isViewer)
      return "bg-accent/10 shadow-[inset_2px_0_0_0_var(--color-accent)]";
    if (entry.rank === 1)
      return "bg-linear-to-r from-tier-gold/15 to-transparent hover:from-tier-gold/20";
    if (entry.rank === 2)
      return "bg-linear-to-r from-tier-silver/15 to-transparent hover:from-tier-silver/20";
    if (entry.rank === 3)
      return "bg-linear-to-r from-tier-bronze/15 to-transparent hover:from-tier-bronze/20";
    return "hover:bg-surface-2";
  }

  let scope = $state<LeaderboardScope>("global");
  const scopeTabs: SelectOption<LeaderboardScope>[] = [
    { value: "global", label: m.gamification_leaderboard_tab_global() },
    { value: "friends", label: m.common_friends() },
  ];
  let period = $state<LeaderboardPeriod>("month");

  const enabled = $derived(
    appConfig.socialEnabled && appConfig.gamificationEnabled,
  );

  const leaderboardQuery = createApiQuery(() => ({
    key: keys.gamification.leaderboard(scope, period),
    fetch: () => getLeaderboard(scope, period),
    enabled,
  }));

  const entries = $derived(leaderboardQuery.data?.entries ?? []);
  const viewerOutsideTop = $derived(
    leaderboardQuery.data?.viewerOutsideTop ?? null,
  );

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
</script>

<div class="v2:max-w-3xl mx-auto max-w-2xl px-5 pt-6 pb-32 md:px-8 md:pt-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon="crown"
    title={m.gamification_leaderboard_title()}
    subtitle={v2 ? undefined : m.gamification_leaderboard_subtitle()} />

  {#if !enabled}
    <EmptyState>{m.gamification_leaderboard_disabled()}</EmptyState>
  {:else}
    <!-- The panels stay the tabs' siblings: that is what a swipe moves. -->
    <div
      class="v2:md:grid v2:md:grid-cols-[minmax(0,1fr)_auto] v2:md:items-end v2:md:gap-x-6 v2:md:[&>:last-child]:col-span-full">
      <Tabs
        class="v2:md:mb-9 mb-5"
        label={m.gamification_leaderboard_title()}
        tabs={scopeTabs}
        current={scope}
        onSelect={(next) => (scope = next)} />

      <div class="v2:mb-9 mb-4">
        <SegmentedControl
          options={leaderboardPeriodOptions()}
          value={period}
          onChange={(v) => (period = v)} />
      </div>

      <TabPanels current={scope}>
        {#if leaderboardQuery.error}
          <Banner variant="error">{leaderboardQuery.error}</Banner>
        {:else if leaderboardQuery.loading}
          <div class="flex flex-col gap-2">
            {#each Array.from({ length: 7 }, (_, i) => i) as slot (slot)}
              <div class="skeleton h-14 rounded-xl"></div>
            {/each}
          </div>
        {:else if entries.length === 0 && !viewerOutsideTop}
          <EmptyState art="trophy">
            {m.gamification_leaderboard_empty()}
          </EmptyState>
        {:else if v2}
          <LeaderboardView {entries} outsideTop={viewerOutsideTop} />
        {:else}
          <div
            class="card divide-border divide-y divide-dashed overflow-hidden">
            {#each entries as entry, i (entry.id)}
              <a
                href={profilePath(entry.username)}
                class="flex items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 {rowClass(
                  entry,
                )}"
                animate:flip={{ duration: reduced ? 0 : 200 }}
                in:fade|global={{ duration: reduced ? 0 : 120 }}
                out:fade|global={{ duration: reduced ? 0 : 100 }}>
                <span
                  class="w-7 text-center text-lg font-bold {rankTextClass(
                    entry,
                  )}">
                  {i > 0 && entries[i - 1].rank === entry.rank
                    ? "–"
                    : entry.rank}
                </span>
                <Avatar seed={entry.username} url={entry.avatarUrl} size={34} />
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-1.5">
                    <span class="truncate text-sm font-semibold">
                      {entry.displayName}
                    </span>
                    {#if entry.isViewer}
                      <span
                        class="text-accent text-micro font-bold tracking-wide uppercase">
                        {m.common_you()}
                      </span>
                    {/if}
                  </span>
                  <span class="text-dim block text-xs">
                    {m.common_level()}
                    {levelForXp(entry.totalXp)}
                  </span>
                </span>
                <span class="timecode text-right">
                  <span class="text-fg text-base font-bold">
                    {formatNumber(entry.xp)}
                  </span>
                  <span class="text-dim text-xs">
                    {m.gamification_leaderboard_xp_unit()}
                  </span>
                </span>
              </a>
            {/each}
          </div>

          {#if viewerOutsideTop}
            <div
              class="border-accent bg-accent/10 mt-3 flex items-center gap-3 rounded-xl border px-3.5 py-2.5">
              <span class="text-accent w-7 text-center text-lg font-bold">
                {viewerOutsideTop.rank}
              </span>
              <Avatar
                seed={viewerOutsideTop.username}
                url={viewerOutsideTop.avatarUrl}
                size={34} />
              <span class="min-w-0 flex-1">
                <span
                  class="text-accent text-micro block font-bold tracking-wide uppercase">
                  {m.common_you()}
                </span>
                <span class="truncate text-sm font-semibold">
                  {viewerOutsideTop.displayName}
                </span>
              </span>
              <span class="timecode text-right">
                <span class="text-fg text-base font-bold">
                  {formatNumber(viewerOutsideTop.xp)}
                </span>
                <span class="text-dim text-xs">
                  {m.gamification_leaderboard_xp_unit()}
                </span>
              </span>
            </div>
          {/if}
        {/if}
      </TabPanels>
    </div>
  {/if}
</div>

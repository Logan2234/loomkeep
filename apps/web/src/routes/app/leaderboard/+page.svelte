<script lang="ts">
  import { leaderboardPeriodOptions } from "#lib/constants/leaderboard-labels.js";
  import { type SelectOption } from "#lib/types/select-option.js";

  // The API caps the unpaginated list at 100 and
  // returns the viewer's own row separately when it falls outside that cut.
  import { getLeaderboard } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    type LeaderboardPeriod,
    type LeaderboardScope,
  } from "@loomkeep/shared/contracts";
  import LeaderboardView from "./components/LeaderboardView.svelte";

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
</script>

<div class="mx-auto max-w-3xl px-5 pt-6 pb-32 md:px-8 md:pt-10">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon="crown"
    title={m.gamification_leaderboard_title()}
    subtitle={undefined} />

  {#if !enabled}
    <EmptyState>{m.gamification_leaderboard_disabled()}</EmptyState>
  {:else}
    <!-- The panels stay the tabs' siblings: that is what a swipe moves. -->
    <div
      class="md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-x-6 md:[&>:last-child]:col-span-full">
      <Tabs
        class="mb-5 md:mb-9"
        label={m.gamification_leaderboard_title()}
        tabs={scopeTabs}
        current={scope}
        onSelect={(next) => (scope = next)} />

      <div class="mb-9">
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
        {:else}
          <LeaderboardView {entries} outsideTop={viewerOutsideTop} />
        {/if}
      </TabPanels>
    </div>
  {/if}
</div>

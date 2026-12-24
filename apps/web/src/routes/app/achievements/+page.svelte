<script lang="ts">
  // Achievement progress is private to the signed-in user because the full
  // catalogue of conditions forms a behavioral fingerprint.
  import { page } from "$app/state";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { getAchievements } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    FAMILY_ORDER,
    groupAchievements,
    sectionsByFamily,
    summarize,
    type AchievementGroup,
  } from "./achievements";
  import AchievementCard from "./components/AchievementCard.svelte";
  import AchievementDrawer from "./components/AchievementDrawer.svelte";
  import AchievementsHero from "./components/AchievementsHero.svelte";
  import AchievementsView from "./components/AchievementsView.svelte";
  import { familyLabel } from "./labels";

  const achievementsQuery = createApiQuery(() => ({
    key: keys.gamification.achievements(),
    fetch: getAchievements,
    enabled: appConfig.gamificationEnabled,
  }));

  const list = $derived(achievementsQuery.data ?? []);
  const summary = $derived(summarize(list));
  const sections = $derived(sectionsByFamily(groupAchievements(list)));
  // Shared with every equip control to avoid counting once per card.
  const equippedCount = $derived(list.filter((a) => a.equipped).length);

  // The drawer is the compact-shell path only — it locks page scroll on
  // mount, so it must not be mounted at all on a wide viewport. Follows the
  // app shell (layout.svelte.ts) so a phone in landscape, which keeps the
  // compact bar, keeps the drawer too.
  const v2 = isUiV2();
  const compact = $derived(!v2 && layout.compact);

  let openGroup = $state<AchievementGroup | null>(null);

  // The unlock bubble names the achievement so this page can point at its card
  // instead of the whole catalogue. The parameter stays in the URL —
  // the flash is a one-shot animation, so a reload simply replays it.
  const highlightKey = $derived(page.url.searchParams.get("unlocked"));
</script>

<!-- Same width container as the other app pages (see routes/app/+page.svelte):
     the layout itself constrains nothing. -->
<div
  class="v2:pb-24 v2:md:pb-24 mx-auto max-w-6xl px-5 pt-6 pb-56 md:px-8 md:pt-10 md:pb-64">
  <PageHeader
    icon="trophy"
    back="/app/profile"
    backInHistory
    title={m.gamification_page_title()} />

  {#if !appConfig.gamificationEnabled}
    <EmptyState>{m.gamification_disabled()}</EmptyState>
  {:else if achievementsQuery.error}
    <Banner variant="error">{achievementsQuery.error}</Banner>
  {:else if achievementsQuery.loading && v2}
    <div class="skeleton h-18 w-40 rounded-xl"></div>
    <div class="skeleton mt-4 h-2 max-w-xl rounded-full"></div>
    <div
      class="mt-14 grid grid-cols-3 gap-x-2 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
      {#each { length: 12 } as _, i (i)}
        <div class="flex flex-col items-center gap-3">
          <div class="skeleton h-22 w-22 rounded-full"></div>
          <div class="skeleton h-4 w-20 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if achievementsQuery.loading}
    <!-- The families are known before the data is: naming them keeps the
         page's shape while it loads, instead of a bar and a void. Counts are
         left out — those really do depend on the response. -->
    <div class="skeleton h-24 rounded-xl"></div>
    {#each FAMILY_ORDER.slice(0, 2) as family (family)}
      <div class="flex items-center gap-3 pt-8 pb-3">
        <span
          class="text-dim text-micro font-semibold tracking-widest uppercase">
          {familyLabel(family)}
        </span>
        <span class="bg-border h-px flex-1"></span>
      </div>
      <div class="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {#each Array.from({ length: 6 }, (_, i) => i) as slot (slot)}
          <div class="skeleton h-40 rounded-xl"></div>
        {/each}
      </div>
    {/each}
  {:else if list.length === 0}
    <EmptyState art="trophy">{m.gamification_empty()}</EmptyState>
  {:else if v2}
    <AchievementsView {list} {highlightKey} />
  {:else}
    <AchievementsHero {summary} />

    {#each sections as section (section.family)}
      <div class="flex items-center gap-3 pt-8 pb-3">
        <span
          class="text-dim text-micro font-semibold tracking-widest uppercase">
          {familyLabel(section.family)}
        </span>
        <span class="bg-border h-px flex-1"></span>
        <span class="timecode text-xs">
          {m.gamification_family_score({
            unlocked: formatNumber(section.unlockedEntries),
            total: formatNumber(section.totalEntries),
          })}
        </span>
      </div>

      <div class="achievement-grid grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {#each section.groups as group (group.id)}
          <AchievementCard
            {group}
            {equippedCount}
            highlighted={highlightKey !== null &&
              group.entries.some((entry) => entry.key === highlightKey)}
            onselect={compact ? () => (openGroup = group) : undefined} />
        {/each}
      </div>
    {/each}
  {/if}
</div>

{#if compact && openGroup}
  <AchievementDrawer
    group={openGroup}
    {equippedCount}
    onclose={() => (openGroup = null)} />
{/if}

<style>
  /* Reading one card dims its family siblings, so the grid stops competing
     for attention — desktop only, where the unfold panel exists at all.
     Keyed off `:has(a hovered card)` rather than the grid's own `:hover`:
     the grid is as wide as the section even when its last row is half empty,
     and hovering that empty space used to dim everything for nothing. The
     `:not(:hover)` matters as much: `:has()` takes the specificity of its
     argument, so without it this rule outranks the one below and dims the
     card being read — panel included, letting the row beneath show through
     it. */
  @media (min-width: 768px) and (hover: hover) {
    .achievement-grid:has(> :global(.achievement-card:hover))
      > :global(.achievement-card:not(:hover)),
    .achievement-grid:has(> :global(.achievement-card:focus-visible))
      > :global(.achievement-card:not(:focus-visible)) {
      opacity: 0.4;
    }

    .achievement-grid > :global(.achievement-card:hover),
    .achievement-grid > :global(.achievement-card:focus-visible) {
      opacity: 1;
      z-index: 5;
      border-color: var(--accent);
      box-shadow: 0 18px 44px rgb(0 0 0 / 0.28);
    }
  }
</style>

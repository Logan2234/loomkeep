<script lang="ts">
  // Achievement progress is private to the signed-in user because the full
  // catalogue of conditions forms a behavioral fingerprint.
  import { page } from "$app/state";
  import { getAchievements } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import AchievementsView from "./components/AchievementsView.svelte";

  const achievementsQuery = createApiQuery(() => ({
    key: keys.gamification.achievements(),
    fetch: getAchievements,
    enabled: appConfig.gamificationEnabled,
  }));

  const list = $derived(achievementsQuery.data ?? []);

  // The unlock bubble names the achievement so this page can point at its card
  // instead of the whole catalogue. The parameter stays in the URL —
  // the flash is a one-shot animation, so a reload simply replays it.
  const highlightKey = $derived(page.url.searchParams.get("unlocked"));
</script>

<!-- Same width container as the other app pages (see routes/app/+page.svelte):
     the layout itself constrains nothing. -->
<div class="mx-auto max-w-6xl px-5 pt-6 pb-24 md:px-8 md:pt-10 md:pb-24">
  <PageHeader
    icon="trophy"
    back="/app/profile"
    backInHistory
    title={m.gamification_page_title()} />

  {#if !appConfig.gamificationEnabled}
    <EmptyState>{m.gamification_disabled()}</EmptyState>
  {:else if achievementsQuery.error}
    <Banner variant="error">{achievementsQuery.error}</Banner>
  {:else if achievementsQuery.loading}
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
  {:else if list.length === 0}
    <EmptyState art="trophy">{m.gamification_empty()}</EmptyState>
  {:else}
    <AchievementsView {list} {highlightKey} />
  {/if}
</div>

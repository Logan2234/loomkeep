<script lang="ts">
  import { withSearchParams } from "#lib/shell/url-params.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getFeed } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { DAY_SECTION_TITLE, groupByDay } from "#lib/ui/day-sections.js";
  import FeedRow from "./components/FeedRow.svelte";
  import ActivityItem from "#lib/social/ActivityItem.svelte";
  import MemberSuggestionStrip from "#lib/social/MemberSuggestionStrip.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Domain } from "@loomkeep/shared/enums";

  type Tab = "ALL" | Domain;

  const v2 = isUiV2();

  // A few activities in, so the strip doesn't push the feed itself away.
  const SUGGESTIONS_AFTER = 3;

  const domainTabs = $derived(
    orderedDomains(auth.user?.domainOrder).filter(isDomainEnabled),
  );
  const tabs = $derived<
    (SelectOption<Tab> & { disabled?: boolean; icon?: IconName })[]
  >([
    { value: "ALL", label: v2 ? m.search_tab_all() : m.common_all() },
    ...domainTabs.map((value) => ({
      value,
      label: DOMAINS[value].label,
      icon: DOMAINS[value].icon,
      disabled: DOMAINS[value].comingSoon,
    })),
  ]);

  // In the URL so the tab survives a reload and a shared link. A domain the
  // viewer has since turned off falls back to every domain.
  const domain = $derived.by<Domain | null>(() => {
    const requested = page.url.searchParams.get("domain");
    return (
      domainTabs.find((d) => d === requested && !DOMAINS[d].comingSoon) ?? null
    );
  });

  function changeTab(next: Tab) {
    void goto(
      withSearchParams(page.url, { domain: next === "ALL" ? null : next }),
      { replace: true, reset: false },
    );
  }

  const feed = createPagedQuery(() => ({
    key: keys.feed.list(domain),
    fetch: (page) => getFeed(page, domain ?? undefined),
  }));

  const sections = $derived(groupByDay(feed.data));
  /** The day the third activity falls in: the suggestions close it. */
  const suggestionsAfter = $derived.by(() => {
    let seen = 0;
    return (
      sections.find((day) => {
        seen += day.entries.length;
        return seen >= SUGGESTIONS_AFTER;
      }) ?? sections.at(-1)
    )?.section;
  });
</script>

<div class="v2:max-w-3xl v2:px-5 mx-auto max-w-2xl px-4 py-6 md:py-8">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon={v2 ? "activity" : "users"}
    title={m.common_activity_feed()}>
    {#snippet actions()}
      <a
        href="/app/search?type=MEMBERS"
        aria-label={v2 ? m.members_find_friends() : undefined}
        class="group/find btn btn-ghost v2:max-md:px-3 v2:md:max-xl:mr-14 shrink-0">
        <Icon
          name="user-plus"
          class="h-4 w-4 transition-[scale] duration-150 group-hover/find:scale-110 motion-reduce:transition-none" />
        <span class="v2:max-md:hidden">{m.members_find_friends()}</span>
      </a>
    {/snippet}
  </PageHeader>

  {#if domainTabs.length > 1}
    <Tabs
      pills={v2}
      class={v2 ? "-mx-5 mb-6 px-2 py-1 md:mx-0 md:-ml-3 md:px-0" : "mb-5"}
      label={m.common_activity_feed()}
      {tabs}
      current={domain ?? "ALL"}
      onSelect={changeTab} />
  {/if}

  <TabPanels current={domain ?? "ALL"}>
    {#if feed.loading}
      <CardRowSkeleton count={6} />
    {:else if feed.error}
      <p class="text-danger text-sm">{feed.error}</p>
    {:else if feed.data.length === 0 && domain}
      <EmptyState>{m.feed_empty_domain()}</EmptyState>
    {:else if feed.data.length === 0}
      <EmptyState art="people" title={m.feed_empty_title()}>
        <p class="text-sm">{m.feed_empty_body()}</p>
      </EmptyState>
      <MemberSuggestionStrip />
    {:else}
      {#if v2}
        {#each sections as day (day.section)}
          <section class="pb-7">
            <h2 class="mb-1 text-xl font-bold">
              {DAY_SECTION_TITLE[day.section]()}
            </h2>
            <ul>
              {#each day.entries as event (event.id)}
                <FeedRow {event} />
              {/each}
            </ul>
          </section>
          {#if !domain && day.section === suggestionsAfter}
            <MemberSuggestionStrip />
          {/if}
        {/each}
      {:else}
        <ul class="flex flex-col gap-2">
          {#each feed.data as event, i (event.id)}
            <ActivityItem {event} />
            {#if !domain && i === Math.min(SUGGESTIONS_AFTER, feed.data.length) - 1}
              <li class="list-none">
                <MemberSuggestionStrip />
              </li>
            {/if}
          {/each}
        </ul>
      {/if}

      {#if feed.hasNextPage}
        <div class="mt-4 flex justify-center">
          <LoadMoreButton query={feed} class="btn btn-ghost" />
        </div>
      {/if}
    {/if}
  </TabPanels>
</div>

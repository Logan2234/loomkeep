<script lang="ts">
  import { withSearchParams } from "#lib/shell/url-params.js";
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getFeed } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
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
  import type { Domain } from "@loomkeep/shared/enums";
  import type { PagedResult } from "@loomkeep/shared/contracts";

  type Tab = "ALL" | Domain;

  // A few activities in, so the strip doesn't push the feed itself away.
  const SUGGESTIONS_AFTER = 3;

  const domainTabs = $derived(
    orderedDomains(auth.user?.domainOrder).filter(isDomainEnabled),
  );
  const tabs = $derived<(SelectOption<Tab> & { disabled?: boolean })[]>([
    { value: "ALL", label: m.common_all() },
    ...domainTabs.map((value) => ({
      value,
      label: DOMAINS[value].label,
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

  const feed = createApiInfiniteQuery<
    PagedResult<ActivityEventDto>,
    number,
    ActivityEventDto
  >(() => ({
    key: keys.feed.list(domain),
    fetch: (page) => getFeed(page, domain ?? undefined),
    getPageItems: (page) => page.items,
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.hasMore ? allPages.length + 1 : undefined,
  }));
</script>

<div class="mx-auto max-w-2xl px-4 py-6 md:py-8">
  <PageHeader
    back="/app"
    backInHistory
    backOnPhoneOnly
    icon="users"
    title={m.common_activity_feed()}>
    {#snippet actions()}
      <a
        href="/app/search?type=MEMBERS"
        class="group/find btn btn-ghost shrink-0">
        <Icon
          name="user-plus"
          class="h-4 w-4 transition-[scale] duration-150 group-hover/find:scale-110 motion-reduce:transition-none" />
        {m.members_find_friends()}
      </a>
    {/snippet}
  </PageHeader>

  {#if domainTabs.length > 1}
    <Tabs
      class="mb-5"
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

      {#if feed.hasNextPage}
        <div class="mt-4 flex justify-center">
          <LoadMoreButton query={feed} class="btn btn-ghost" />
        </div>
      {/if}
    {/if}
  </TabPanels>
</div>

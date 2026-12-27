<script lang="ts">
  import { withSearchParams } from "#lib/shell/url-params.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import {
    getNotificationCounts,
    getNotificationHistory,
  } from "#lib/api/notifications.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getFollowRequests } from "#lib/api/social.js";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import FollowRequests from "#lib/notifications/FollowRequests.svelte";
  import NotificationRow from "#lib/notifications/NotificationRow.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import {
    cascade,
    CASCADE_STEP_MS,
    notificationActions,
  } from "#lib/notifications/actions.svelte.js";
  import { DAY_SECTION_TITLE, groupByDay } from "#lib/ui/day-sections.js";
  import { rowIn, rowOut } from "#lib/notifications/transitions.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { fade } from "svelte/transition";

  type Filter = "all" | "unread";

  const queryClient = useQueryClient();
  const actions = notificationActions(queryClient);
  const reduced = prefersReducedMotion();
  /** What came after this lit up as it arrives; what was there doesn't. */
  const mountedAt = new Date().toISOString();

  // In the URL, so a reload or the back button keeps it.
  const filter = $derived<Filter>(
    page.url.searchParams.get("filter") === "unread" ? "unread" : "all",
  );

  function changeFilter(next: Filter) {
    void goto(
      withSearchParams(page.url, { filter: next === "all" ? null : next }),
      { replace: true, reset: false },
    );
  }

  const history = createPagedQuery(() => ({
    key: keys.notifications.history(filter === "unread"),
    fetch: (pageParam) =>
      getNotificationHistory(pageParam, { unread: filter === "unread" }),
    // Switching filter, the rows that don't belong leave rather than the
    // whole list blinking out.
    keepPreviousData: true,
  }));
  const countsQuery = createApiQuery(() => ({
    key: keys.notifications.counts(),
    fetch: getNotificationCounts,
  }));
  const requestsQuery = createApiQuery(() => ({
    key: keys.social.followRequests(),
    fetch: getFollowRequests,
  }));

  const entries = $derived(history.data ?? []);
  const sections = $derived(groupByDay(entries));
  const requests = $derived(requestsQuery.data ?? []);
  const unread = $derived(countsQuery.data?.unread ?? 0);

  // Opening the page is seeing what's on it: the bell's badge starts over.
  $effect(() => {
    actions.seen();
  });

  /** Positions across sections, for the "mark all read" cascade. */
  const positions = $derived(
    new Map(entries.map((entry, i) => [entry.id, i] as const)),
  );
</script>

{#snippet readAll()}
  <button
    type="button"
    transition:fade={{ duration: reduced ? 0 : 150 }}
    class="link-accent inline-flex shrink-0 items-center gap-1.5 text-sm"
    onclick={() => actions.readAll(entries.length)}>
    <Icon name="check-check" class="h-4 w-4 max-md:hidden" />
    {m.notif_mark_all_read()}
  </button>
{/snippet}

<div class="mx-auto max-w-3xl px-5 py-6 md:py-8">
  <PageHeader
    icon="bell"
    title={m.common_notifications()}
    back="/app"
    backInHistory
    class="mb-5" />

  <div data-tabs-bar class="mb-7 flex flex-wrap items-center gap-x-4 gap-y-2">
    <Tabs
      pills
      class="-ml-3 py-1"
      label={m.common_notifications()}
      tabs={[
        { value: "all", label: m.notif_filter_all() },
        { value: "unread", label: m.notif_filter_unread(), count: unread },
      ]}
      current={filter}
      onSelect={changeFilter} />
    {#if unread > 0}
      <div class="ml-auto">{@render readAll()}</div>
    {/if}
  </div>

  {#if requests.length > 0}
    <section class="pb-8" in:rowIn out:rowOut>
      <h2 class="mb-2 text-xl font-bold">
        {m.notif_follow_requests()}
      </h2>
      <div class="-mx-3.5">
        <FollowRequests {requests} />
      </div>
    </section>
  {/if}

  {#if history.loading && entries.length === 0}
    <CardRowSkeleton />
  {:else if history.error && entries.length === 0}
    <p class="text-danger text-sm">{history.error}</p>
  {:else if entries.length === 0}
    <div in:fade={{ duration: reduced ? 0 : 200 }}>
      <EmptyState
        art="bell"
        title={filter === "unread"
          ? m.notif_empty_unread_title()
          : m.notif_empty_title()}>
        <p class="text-sm">
          {filter === "unread" ? m.notif_empty_unread() : m.notif_empty()}
        </p>
      </EmptyState>
    </div>
  {:else}
    {#each sections as group (group.section)}
      <section class="pb-8" in:rowIn out:rowOut>
        <h2 class="mb-2 text-xl font-bold">
          {DAY_SECTION_TITLE[group.section]()}
        </h2>
        <ul class="-mx-3.5 flex flex-col gap-1">
          {#each group.entries as entry (entry.id)}
            {@const index = positions.get(entry.id) ?? 0}
            <li
              in:rowIn={{ flash: entry.createdAt > mountedAt }}
              out:rowOut={{ delay: cascade.on ? index * CASCADE_STEP_MS : 0 }}>
              <NotificationRow
                {entry}
                {index}
                onread={actions.read}
                onunread={actions.unread}
                onremove={actions.remove} />
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    {#if history.hasNextPage}
      <div class="flex justify-center">
        <LoadMoreButton query={history} />
      </div>
    {:else}
      <p class="text-dim mt-6 text-center text-sm">
        {m.notif_page_subtitle()}
      </p>
    {/if}
  {/if}
</div>

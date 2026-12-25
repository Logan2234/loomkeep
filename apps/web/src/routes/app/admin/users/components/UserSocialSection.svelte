<script lang="ts">
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import { typedEntries } from "#lib/ui/object.js";
  import { type ActivityKind } from "./activity-kind";
  import {
    getAdminUserComments,
    getAdminUserFollowers,
    getAdminUserFollowing,
    getAdminUserLists,
    getAdminUserReportsAgainst,
    getAdminUserReviews,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import UserActivityModal from "./UserActivityModal.svelte";
  import { row, panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const queryClient = useQueryClient();

  let activeModal = $state<ActivityKind | null>(null);

  const ACTIVITY = {
    reviews: {
      label: m.admin_users_reviews(),
      query: () => reviewsQuery,
      count: () => reviews.length,
      key: keys.admin.userReviews,
    },
    comments: {
      label: m.common_comments(),
      query: () => commentsQuery,
      count: () => comments.length,
      key: keys.admin.userComments,
    },
    following: {
      label: m.profile_connections_following_title(),
      query: () => followingQuery,
      count: () => following.length,
      key: keys.admin.userFollowing,
    },
    followers: {
      label: m.profile_connections_followers_title(),
      query: () => followersQuery,
      count: () => followers.length,
      key: keys.admin.userFollowers,
    },
    lists: {
      label: m.common_lists(),
      query: () => listsQuery,
      count: () => lists.length,
      key: keys.admin.userLists,
    },
    reports: {
      label: m.admin_users_reports_received(),
      query: () => reportsAgainstQuery,
      count: () => reportsAgainst.length,
      key: keys.admin.userReportsAgainst,
    },
  } satisfies Record<
    ActivityKind,
    {
      label: string;
      query: () => { data: unknown; error: string | null; loading: boolean };
      count: () => number;
      key: (id: string) => readonly unknown[];
    }
  >;

  const ACTIVITY_SECTIONS = typedEntries(ACTIVITY).map(
    ([kind, definition]) => ({ kind, label: definition.label }),
  );

  function activityCount(kind: ActivityKind) {
    return ACTIVITY[kind].count();
  }

  function activityError(kind: ActivityKind) {
    return ACTIVITY[kind].query().error;
  }

  function activityLoading(kind: ActivityKind) {
    return ACTIVITY[kind].query().loading;
  }

  function activityHasData(kind: ActivityKind) {
    return ACTIVITY[kind].query().data !== null;
  }

  function retryActivity(kind: ActivityKind) {
    void queryClient.refetchQueries({ queryKey: ACTIVITY[kind].key(user.id) });
  }

  const reviewsQuery = createApiQuery(() => ({
    key: keys.admin.userReviews(user.id),
    fetch: () => getAdminUserReviews(user.id),
    enabled: activeModal === "reviews",
  }));

  const commentsQuery = createApiQuery(() => ({
    key: keys.admin.userComments(user.id),
    fetch: () => getAdminUserComments(user.id),
    enabled: activeModal === "comments",
  }));

  const followersQuery = createApiQuery(() => ({
    key: keys.admin.userFollowers(user.id),
    fetch: () => getAdminUserFollowers(user.id),
    enabled: activeModal === "followers",
  }));

  const followingQuery = createApiQuery(() => ({
    key: keys.admin.userFollowing(user.id),
    fetch: () => getAdminUserFollowing(user.id),
    enabled: activeModal === "following",
  }));

  const listsQuery = createApiQuery(() => ({
    key: keys.admin.userLists(user.id),
    fetch: () => getAdminUserLists(user.id),
    enabled: activeModal === "lists",
  }));

  const reportsAgainstQuery = createApiQuery(() => ({
    key: keys.admin.userReportsAgainst(user.id),
    fetch: () => getAdminUserReportsAgainst(user.id),
    enabled: activeModal === "reports",
  }));

  const reviews = $derived(reviewsQuery.data ?? []);

  const comments = $derived(commentsQuery.data ?? []);

  const followers = $derived(followersQuery.data ?? []);

  const following = $derived(followingQuery.data ?? []);

  const lists = $derived(listsQuery.data ?? []);

  const reportsAgainst = $derived(reportsAgainstQuery.data ?? []);
</script>

<div class="grid gap-3 md:grid-cols-2">
  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_social_activity_title())}
    <ul class="divide-border divide-y">
      {#each ACTIVITY_SECTIONS as s (s.kind)}
        <li>
          <button
            type="button"
            disabled={activityHasData(s.kind) && activityCount(s.kind) === 0}
            onclick={() => (activeModal = s.kind)}
            class="hover:bg-surface-2 flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent">
            <span class="text-fg">{s.label}</span>
            <span class="text-dim text-xs font-semibold">
              {activityHasData(s.kind)
                ? activityCount(s.kind)
                : activityError(s.kind)
                  ? m.common_unavailable()
                  : activityLoading(s.kind)
                    ? m.common_loading()
                    : m.common_disabled()}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_engagement())}
    <dl class="divide-border divide-y">
      {#if appConfig.gamificationEnabled}
        {@render row(
          m.admin_user_achievements(),
          formatNumber(detail.engagement.achievements),
        )}
      {/if}
      {@render row(
        m.admin_user_shared_lists(),
        formatNumber(detail.engagement.sharedListMemberships),
      )}
      {@render row(
        m.admin_user_saved_views(),
        formatNumber(detail.engagement.savedViews),
      )}
    </dl>
  </div>
</div>

{#if activeModal}
  <UserActivityModal
    kind={activeModal}
    loading={activityLoading(activeModal)}
    error={activityError(activeModal)}
    {reviews}
    {comments}
    {followers}
    {following}
    {lists}
    {reportsAgainst}
    onRetry={() => activeModal && retryActivity(activeModal)}
    onClose={() => (activeModal = null)} />
{/if}

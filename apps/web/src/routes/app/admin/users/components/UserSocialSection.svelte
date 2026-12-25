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
  import Icon from "#lib/ui/Icon.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import UserActivityModal from "./UserActivityModal.svelte";
  import { PANEL, PANELS, panelTitle, row } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const queryClient = useQueryClient();

  const v2 = isUiV2();

  let activeModal = $state<ActivityKind | null>(null);

  const ACTIVITY = {
    reviews: {
      label: m.admin_users_reviews(),
      query: () => reviewsQuery,
      key: keys.admin.userReviews,
    },
    comments: {
      label: m.common_comments(),
      query: () => commentsQuery,
      key: keys.admin.userComments,
    },
    following: {
      label: m.profile_connections_following_title(),
      query: () => followingQuery,
      key: keys.admin.userFollowing,
    },
    followers: {
      label: m.profile_connections_followers_title(),
      query: () => followersQuery,
      key: keys.admin.userFollowers,
    },
    lists: {
      label: m.common_lists(),
      query: () => listsQuery,
      key: keys.admin.userLists,
    },
    reports: {
      label: m.admin_users_reports_received(),
      query: () => reportsAgainstQuery,
      key: keys.admin.userReportsAgainst,
    },
  } satisfies Record<
    ActivityKind,
    {
      label: string;
      query: () => { error: string | null; loading: boolean };
      key: (id: string) => readonly unknown[];
    }
  >;

  const ACTIVITY_SECTIONS = typedEntries(ACTIVITY).map(
    ([kind, definition]) => ({ kind, label: definition.label }),
  );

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

<div class={PANELS}>
  <div class="{PANEL} v2:md:row-span-2">
    {@render panelTitle(m.admin_social_activity_title())}
    <ul class="divide-border divide-y">
      {#each ACTIVITY_SECTIONS as s (s.kind)}
        {@const count = detail.activity[s.kind]}
        <li>
          <button
            type="button"
            disabled={count === 0}
            onclick={() => (activeModal = s.kind)}
            class="hover:bg-surface-2 v2:-mx-2.5 v2:min-h-11.5 v2:w-[calc(100%+1.25rem)] v2:rounded-[10px] v2:px-2.5 v2:text-[0.95rem] v2:font-semibold flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent">
            <span class="text-fg flex-1">{s.label}</span>
            <span
              class="text-dim v2:text-soft v2:text-[0.95rem] v2:font-normal text-xs font-semibold">
              {formatNumber(count)}
            </span>
            {#if v2}
              <span class="text-dim h-4 w-4 shrink-0">
                {#if count > 0}
                  <Icon name="chevron-right" class="h-4 w-4" />
                {/if}
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  </div>

  <div class={PANEL}>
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
    loading={ACTIVITY[activeModal].query().loading}
    error={ACTIVITY[activeModal].query().error}
    owner={user.displayName}
    count={detail.activity[activeModal]}
    {reviews}
    {comments}
    {followers}
    {following}
    {lists}
    {reportsAgainst}
    onRetry={() => activeModal && retryActivity(activeModal)}
    onClose={() => (activeModal = null)} />
{/if}

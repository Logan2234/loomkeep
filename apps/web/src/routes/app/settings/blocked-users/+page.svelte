<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type { UserSummaryDto } from "#lib/api/generated/contracts.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { getBlockedUsers, unblockUser } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { PagedResult } from "@loomkeep/shared/contracts";
  import SettingsSection from "../components/SettingsSection.svelte";

  const blockedQuery = createApiInfiniteQuery<
    PagedResult<UserSummaryDto>,
    number,
    UserSummaryDto
  >(() => ({
    key: keys.social.blockedUsers(),
    fetch: getBlockedUsers,
    getPageItems: (page) => page.items,
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.hasMore ? allPages.length + 1 : undefined,
  }));
  const blockedUsers = $derived(blockedQuery.data);

  const unblockMutation = createApiMutation<string, unknown>(() => ({
    mutate: unblockUser,
    invalidates: invalidate.blockedUsers(),
  }));
</script>

<SettingsSection slug="blocked-users">
  {#if blockedQuery.loading}
    <CardRowSkeleton count={3} />
  {:else if blockedQuery.error}
    <Banner variant="error">{blockedQuery.error}</Banner>
  {:else if blockedUsers.length === 0}
    <EmptyState art="shield" title={m.settings_blocked_users_empty_title()}>
      <p class="text-sm">{m.settings_blocked_users_empty_body()}</p>
    </EmptyState>
  {:else}
    <ul class="flex flex-col gap-2.5">
      {#each blockedUsers as user (user.id)}
        <li class="inset-card flex items-center gap-3 p-4">
          <Avatar seed={user.username} url={user.avatarUrl} size={40} />
          <a
            href={profilePath(user.username)}
            class="min-w-0 flex-1 rounded-sm focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]">
            <span class="block truncate font-semibold">{user.displayName}</span>
            <span class="text-dim block truncate text-sm">
              @{user.username}
            </span>
          </a>
          <button
            class="btn btn-ghost shrink-0"
            disabled={unblockMutation.loading}
            onclick={() => unblockMutation.mutate(user.username)}>
            {m.common_unblock()}
          </button>
        </li>
      {/each}
    </ul>

    {#if unblockMutation.error}
      <Banner variant="error" class="mt-4">{unblockMutation.error}</Banner>
    {/if}

    {#if blockedQuery.hasNextPage}
      <div class="mt-5 flex justify-center">
        <LoadMoreButton query={blockedQuery} class="btn btn-ghost" />
      </div>
    {/if}
  {/if}
</SettingsSection>

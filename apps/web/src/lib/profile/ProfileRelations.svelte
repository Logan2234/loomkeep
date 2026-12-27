<script lang="ts">
  import type {
    ConnectionDto,
    RelationshipDto,
  } from "#lib/api/generated/contracts.js";
  import { getFeed } from "#lib/api/activity.js";
  import { openConversation } from "#lib/api/chat.js";
  import {
    followUser,
    getUserFollowers,
    getUserFollowing,
    removeFollower,
    unfollowUser,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { activityPhrase } from "#lib/social/activity-phrase.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { profilePath } from "@loomkeep/shared/rules";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { flip } from "svelte/animate";
  import { SvelteSet } from "svelte/reactivity";
  import { slide } from "svelte/transition";

  type Kind = "followers" | "following";

  let {
    username,
    kind,
    manage,
    onClose,
    preview,
  }: {
    username: string;
    preview?: ProfilePreviewAudience;
    /** The count that was pressed: it comes right after the friends. */
    kind: Kind;
    /** The viewer's own profile: follow back, remove followers, unfollow. */
    manage: boolean;
    onClose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const queryClient = useQueryClient();

  let query = $state("");
  // Removed followers stay hidden, not removed, while their undo toast shows.
  const removedFollowerIds = new SvelteSet<string>();

  const listKey = (which: Kind) =>
    keys.profile.connections(username, which, preview);
  const followersQuery = createApiQuery(() => ({
    key: listKey("followers"),
    fetch: () => getUserFollowers(username, preview),
  }));
  const followingQuery = createApiQuery(() => ({
    key: listKey("following"),
    fetch: () => getUserFollowing(username, preview),
  }));
  const loading = $derived(followersQuery.loading || followingQuery.loading);
  const error = $derived(followersQuery.error ?? followingQuery.error);

  const feedQuery = createApiQuery(() => ({
    key: keys.feed.latest(),
    fetch: () => getFeed(),
    enabled: manage,
  }));
  /** What each friend did last, among the newest activity. */
  const doing = $derived.by(() => {
    const latest: Record<string, string> = {};
    for (const event of feedQuery.data?.items ?? [])
      latest[event.actor.username] ??=
        `${activityPhrase(event)} ${event.title}`;
    return latest;
  });

  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const matches = (user: ConnectionDto) =>
    normalize(`${user.displayName} ${user.username}`).includes(
      normalize(query),
    );

  // Friends are whoever is in both lists: shown once, first.
  const groups = $derived.by(() => {
    const followers = (followersQuery.data ?? []).filter(
      (user) => !removedFollowerIds.has(user.id),
    );
    const following = followingQuery.data ?? [];
    const followerIds = new Set(followers.map((user) => user.id));
    const followingIds = new Set(following.map((user) => user.id));
    const others = [
      {
        kind: "followers" as const,
        title: m.profile_connections_followers_title(),
        people: followers.filter((user) => !followingIds.has(user.id)),
      },
      {
        kind: "following" as const,
        title: m.profile_connections_following_title(),
        people: following.filter((user) => !followerIds.has(user.id)),
      },
    ];
    return [
      {
        kind: "friends" as const,
        title: m.common_friends(),
        people: following.filter((user) => followerIds.has(user.id)),
      },
      ...(kind === "followers" ? others : others.reverse()),
    ];
  });
  const empty = $derived(groups.every((group) => group.people.length === 0));
  const shown = $derived(
    groups
      .map((group) => ({ ...group, people: group.people.filter(matches) }))
      .filter((group) => group.people.length > 0),
  );

  function patch(
    which: Kind,
    update: (list: ConnectionDto[]) => ConnectionDto[],
  ) {
    queryClient.setQueryData(
      listKey(which),
      (old: ConnectionDto[] | undefined) => (old ? update(old) : old),
    );
  }

  // The row keeps its place after a follow or an unfollow, so a mis-tap is
  // one tap away from being undone.
  function applyRelationship(id: string, relationship: RelationshipDto) {
    const { following, requested, isFriend } = relationship;
    const update = (list: ConnectionDto[]) =>
      list.map((user) =>
        user.id === id ? { ...user, following, requested, isFriend } : user,
      );
    patch("followers", update);
    patch("following", update);
  }

  const followMut = createApiMutation(() => ({
    mutate: (user: ConnectionDto) =>
      user.following || user.requested
        ? unfollowUser(user.username)
        : followUser(user.username),
    onSuccess: (relationship, user) => applyRelationship(user.id, relationship),
    invalidates: invalidate.all(
      invalidate.profile(username),
      invalidate.members(),
    ),
    errorToast: true,
  }));

  const removeMut = createApiMutation(() => ({
    mutate: (user: ConnectionDto) => removeFollower(user.username),
    onSuccess: (_relationship, user) =>
      patch("followers", (list) => list.filter((u) => u.id !== user.id)),
    onError: (_err: unknown, user: ConnectionDto) =>
      removedFollowerIds.delete(user.id),
    invalidates: invalidate.profile(username),
    errorToast: true,
  }));

  const messageMut = createApiMutation(() => ({
    mutate: (user: ConnectionDto) => openConversation(user.username),
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        keys.chat.conversation(conversation.id),
        conversation,
      );
      onClose();
      chat.show(conversation.id);
    },
    errorToast: true,
  }));

  const busyId = $derived(followMut.loading ? followMut.variables?.id : null);

  function remove(user: ConnectionDto) {
    deferUndoable({
      message: m.profile_connections_removed_toast({ name: user.displayName }),
      hide: () => removedFollowerIds.add(user.id),
      restore: () => removedFollowerIds.delete(user.id),
      commit: () => removeMut.mutate(user),
    });
  }
</script>

{#snippet actions(user: ConnectionDto, group: Kind | "friends")}
  {#if group === "friends"}
    {#if appConfig.chatEnabled}
      <button
        type="button"
        class="btn-icon h-10 w-10"
        aria-label={m.chat_write_to({ name: user.displayName })}
        title={m.chat_write_to({ name: user.displayName })}
        disabled={messageMut.loading}
        onclick={() => messageMut.mutate(user)}>
        <Icon name="message" class="h-5 w-5" />
      </button>
    {/if}
  {:else}
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      disabled={busyId === user.id}
      onclick={() => followMut.mutate(user)}>
      {#if user.requested}
        {m.profile_follow_cancel_request()}
      {:else if user.following}
        {m.profile_connections_unfollow()}
      {:else}
        {group === "followers"
          ? m.profile_connections_follow_back()
          : m.common_follow()}
      {/if}
    </button>
    {#if group === "followers"}
      <button
        type="button"
        class="btn-icon hover:text-danger hover:bg-danger/10 h-10 w-10"
        aria-label={m.profile_connections_remove({ name: user.displayName })}
        title={m.profile_connections_remove({ name: user.displayName })}
        onclick={() => remove(user)}>
        <Icon name="x" class="h-4.5 w-4.5" />
      </button>
    {/if}
  {/if}
{/snippet}

<Modal title={m.profile_connections_title()} onclose={onClose}>
  {#if error}
    <p class="text-danger text-sm">{error}</p>
  {:else if loading}
    <div class="space-y-4">
      {#each { length: 4 } as _, i (i)}
        <div class="flex items-center gap-3">
          <div class="skeleton h-10 w-10 rounded-xl"></div>
          <div class="skeleton h-4 w-36 rounded"></div>
        </div>
      {/each}
    </div>
  {:else if empty}
    <p class="text-soft">
      {kind === "followers"
        ? m.profile_connections_empty_followers()
        : m.profile_connections_empty_following()}
    </p>
  {:else}
    <div class="relative">
      <Icon
        name="search"
        class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
      <input
        type="search"
        class="input bg-hover border-transparent pl-9"
        enterkeyhint="search"
        placeholder={m.profile_connections_search()}
        aria-label={m.profile_connections_search()}
        bind:value={query} />
    </div>

    {#each shown as group (group.kind)}
      <section class="mt-5" aria-labelledby="relations-{group.kind}">
        <h4 id="relations-{group.kind}" class="mb-1 font-semibold">
          {group.title}
          <span class="text-dim ml-0.5 font-normal tabular-nums">
            {group.people.length}
          </span>
        </h4>
        <ul class="-mx-2 flex flex-col">
          {#each group.people as user (user.id)}
            <li
              class="hover:bg-hover flex items-center gap-2 rounded-xl p-2 transition-colors duration-150"
              animate:flip={{ duration: reduced ? 0 : 220 }}
              out:slide={{ duration: reduced ? 0 : 200 }}>
              <a
                href={profilePath(user.username)}
                class="flex min-w-0 flex-1 items-center gap-3"
                onclick={onClose}>
                <Avatar seed={user.username} url={user.avatarUrl} size={40} />
                <span class="min-w-0">
                  <span class="block truncate font-semibold">
                    {user.displayName}
                  </span>
                  <span
                    class="text-soft block truncate text-sm {group.kind ===
                      'friends' && doing[user.username]
                      ? 'first-letter:uppercase'
                      : ''}">
                    {(group.kind === "friends" && doing[user.username]) ||
                      `@${user.username}`}
                  </span>
                </span>
              </a>
              {#if manage && user.id !== auth.user?.id}
                <div class="flex shrink-0 items-center">
                  {@render actions(user, group.kind)}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p class="text-soft mt-4">
        {m.profile_connections_no_match({ query: query.trim() })}
      </p>
    {/each}
  {/if}
</Modal>

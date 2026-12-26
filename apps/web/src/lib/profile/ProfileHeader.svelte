<script lang="ts">
  import SwapText from "#lib/ui/SwapText.svelte";
  import type {
    RelationshipDto,
    SocialProfileDto,
  } from "#lib/api/generated/contracts.js";
  import { goto } from "$app/navigation";
  import { openConversation } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import CountFlash from "#lib/ui/CountFlash.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import StreakBadge from "#lib/gamification/StreakBadge.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";

  let {
    profile,
    rel,
    selfManage,
    busy,
    followLabel,
    onToggleFollow,
    onUnfriend,
    onToggleBlock,
    onReport,
    onOpenAvatarZoom,
    onOpenAvatarModal,
    onOpenEditProfile,
    onOpenShareModal,
    onOpenConnections,
  }: {
    profile: SocialProfileDto;
    rel: RelationshipDto | null;
    selfManage: boolean | undefined;
    busy: boolean;
    followLabel: string;
    onToggleFollow: () => void;
    /** Unfollowing a friend, from the menu: it ends the friendship. */
    onUnfriend: () => void;
    onToggleBlock: () => void;
    onReport: () => void;
    onOpenAvatarZoom: () => void;
    onOpenAvatarModal: () => void;
    onOpenEditProfile: () => void;
    onOpenShareModal: () => void;
    onOpenConnections: (kind: "followers" | "following") => void;
  } = $props();

  const v2 = isUiV2();
  const queryClient = useQueryClient();

  // Unfollowing is rarer than following: once followed, it moves from the
  // header to the menu — and ends a friendship when they follow back.
  const mutualFriends = $derived(
    !!rel && !rel.isSelf && rel.following && rel.followsYou,
  );

  // Hidden rather than left to the API's rejection: nobody can follow a
  // Figurant (an admin still sees their profile in full), and a Figurant
  // can only follow public profiles. A pending request stays cancellable.
  const canFollow = $derived(
    !!rel &&
      !rel.following &&
      (rel.requested ||
        (profile.profileAccess !== "GHOST" &&
          (auth.user?.profileAccess !== "GHOST" ||
            profile.profileAccess === "PUBLIC"))),
  );

  // Messages go between accounts that follow each other; an admin can write
  // to anyone.
  const canMessage = $derived(
    appConfig.chatEnabled &&
      !!rel &&
      !rel.isSelf &&
      (auth.isAdmin ||
        (!rel.blocking &&
          rel.following &&
          rel.followsYou &&
          profile.profileAccess !== "GHOST")),
  );

  const messageMut = createApiMutation(() => ({
    mutate: () => openConversation(profile.username),
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        keys.chat.conversation(conversation.id),
        conversation,
      );
      chat.show(conversation.id);
    },
    errorToast: true,
  }));
</script>

{#snippet counter(value: number, label: string, onclick?: () => void)}
  {#if onclick}
    <button
      type="button"
      class="hover:bg-surface-2 rounded-lg px-0.5 py-1 whitespace-nowrap transition-colors sm:px-1"
      {onclick}>
      <CountFlash
        {value}
        class="font-display text-fg text-[0.875rem] font-extrabold tabular-nums sm:text-base" />
      {label}
    </button>
  {:else}
    <span class="px-0.5 py-1 whitespace-nowrap sm:px-1">
      <CountFlash
        {value}
        class="font-display text-fg text-[0.875rem] font-extrabold tabular-nums sm:text-base" />
      {label}
    </span>
  {/if}
{/snippet}

{#snippet counters()}
  {@render counter(
    profile.followerCount,
    profile.followerCount > 1
      ? m.profile_followers_plural()
      : m.profile_followers_singular(),
    () => onOpenConnections("followers"),
  )}
  {@render counter(
    profile.followingCount,
    profile.followingCount > 1
      ? m.profile_following_plural()
      : m.profile_following_singular(),
    () => onOpenConnections("following"),
  )}
  {@render counter(
    profile.reviewsCount,
    profile.reviewsCount > 1
      ? m.profile_reviews_count_plural()
      : m.profile_reviews_count_singular(),
    rel?.isSelf ? () => goto("/app/reviews") : undefined,
  )}
  {@render counter(
    profile.listsCount,
    profile.listsCount > 1
      ? m.profile_lists_count_plural()
      : m.profile_lists_count_singular(),
    rel?.isSelf ? () => goto("/app/lists") : undefined,
  )}
{/snippet}

{#snippet bond()}
  {#if !selfManage && rel?.isFriend}
    <span class="chip chip-on py-1! text-xs">
      {m.common_friends()}
    </span>
  {:else if !selfManage && rel?.followsYou}
    <span class="chip py-1! text-xs">{m.profile_follows_you()}</span>
  {/if}
{/snippet}

{#snippet ownActions()}
  <button
    type="button"
    class="btn btn-ghost min-w-0 flex-1 px-3 sm:flex-none"
    onclick={onOpenEditProfile}>
    <Icon name="edit" class="h-4 w-4" />
    <span class="truncate">{m.common_edit()}</span>
  </button>
  <button
    type="button"
    class="btn btn-ghost min-w-0 flex-1 px-3 sm:flex-none"
    onclick={onOpenShareModal}>
    <Icon name="share" class="h-4 w-4" />
    <span class="truncate">{m.common_share()}</span>
  </button>
  <a
    href="/app/settings"
    class={v2 ? "btn-icon" : "btn-icon-bordered"}
    title={m.common_settings()}
    aria-label={m.common_settings()}>
    <Icon name="gear" class="h-4 w-4" />
  </a>
{/snippet}

{#snippet memberActions(rel: RelationshipDto)}
  {#if rel.blocking}
    <button class="btn btn-ghost" disabled={busy} onclick={onToggleBlock}>
      {m.common_unblock()}
    </button>
  {:else}
    {#if canFollow}
      <button
        class="btn grow md:grow-0 {rel.following || rel.requested
          ? 'btn-ghost'
          : 'btn-primary'}"
        disabled={busy}
        onclick={onToggleFollow}>
        <SwapText
          text={followLabel}
          icon={rel.following ? "check" : undefined} />
      </button>
    {/if}
  {/if}
  {#if canMessage}
    <button
      type="button"
      class="btn grow md:grow-0 {v2 && !canFollow
        ? 'btn-primary'
        : 'btn-ghost'}"
      title={m.chat_write_to({ name: profile.displayName })}
      disabled={messageMut.loading}
      onclick={() => messageMut.mutate()}>
      <Icon name="message" class="h-4 w-4" />
      {m.profile_message()}
    </button>
  {/if}
  <Dropdown placement="bottom-end" role="menu" class="min-w-44">
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class={v2 ? "btn-icon" : "btn-icon-bordered"}
        aria-label={m.common_more_actions()}
        title={m.common_more_actions()}
        aria-haspopup="menu"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle}>
        <Icon name="dots-horizontal" class="h-4 w-4" />
      </button>
    {/snippet}
    {#snippet children({ close })}
      {#if rel?.following && !rel.blocking}
        <button
          role="menuitem"
          class="menu-item"
          disabled={busy}
          onclick={() => {
            close();
            if (mutualFriends) onUnfriend();
            else onToggleFollow();
          }}>
          <Icon name="user-minus" class="h-4 w-4" />
          {mutualFriends ? m.profile_unfriend() : m.common_unfollow()}
        </button>
      {/if}
      {#if !rel?.blocking}
        <button
          role="menuitem"
          class="menu-item"
          disabled={busy}
          onclick={() => {
            close();
            onToggleBlock();
          }}>
          <Icon name="eye-off" class="h-4 w-4" />
          {m.common_block()}
        </button>
      {/if}
      <button
        role="menuitem"
        class="menu-item menu-item-danger"
        onclick={() => {
          close();
          onReport();
        }}>
        <Icon name="flag" class="h-4 w-4" />
        {m.common_report()}
      </button>
    {/snippet}
  </Dropdown>
{/snippet}

{#if v2}
  <header
    class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4.5 gap-y-4 md:gap-x-7.5 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
    <div class="relative lg:row-span-2">
      <button
        type="button"
        class="block cursor-zoom-in"
        aria-label={m.profile_avatar_zoom()}
        onclick={onOpenAvatarZoom}>
        <Avatar
          seed={profile.username}
          url={profile.avatarUrl}
          size={layout.compact ? 92 : 128}
          class="face rounded-[18%]!" />
      </button>
      {#if selfManage}
        <button
          type="button"
          class="bg-surface-2 text-soft hover:text-fg ring-bg absolute -right-2 -bottom-2 grid h-9.5 w-9.5 place-items-center rounded-[11px] ring-4 transition-colors"
          aria-label={m.profile_avatar_change()}
          onclick={onOpenAvatarModal}>
          <Icon name="camera" class="h-4.5 w-4.5" />
        </button>
      {/if}
    </div>

    <div class="min-w-0 lg:col-span-2 lg:self-end lg:pr-14">
      <h1
        class="font-display text-[2rem] leading-[1.05] font-extrabold tracking-tight wrap-anywhere md:text-[2.75rem]">
        {profile.displayName}
      </h1>
      <p class="text-dim mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        @{profile.username}
        {@render bond()}
      </p>
    </div>

    <div class="col-span-2 min-w-0 lg:col-span-1 lg:self-start">
      {#if profile.bio}
        <p class="max-w-[62ch] leading-relaxed wrap-anywhere">{profile.bio}</p>
      {/if}
      <div
        class="text-soft -mx-1 mt-1.5 flex flex-wrap justify-between text-sm sm:justify-start sm:gap-x-2 md:gap-x-3 md:text-base">
        {@render counters()}
      </div>
    </div>

    {#if selfManage || (rel && !rel.isSelf)}
      <div class="col-span-2 flex items-center gap-2 lg:col-span-1 lg:self-end">
        {#if selfManage}
          {@render ownActions()}
        {:else if rel}
          {@render memberActions(rel)}
        {/if}
      </div>
    {/if}
  </header>
{:else}
  <section class="card relative flex flex-col p-5 md:p-6">
    <span
      aria-hidden="true"
      class="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full opacity-[0.06] dark:opacity-[0.12]"
      style="background: radial-gradient(circle, var(--accent), transparent 70%)">
    </span>

    <!-- Actions sit under the counts, as on your own profile: beside the
       identity they squeezed a long name and the counts onto two lines. -->
    <div class="relative">
      <div class="min-w-0">
        <div class="flex items-center gap-4">
          <div class="relative shrink-0">
            <button
              type="button"
              class="cursor-zoom-in"
              aria-label={m.profile_avatar_zoom()}
              onclick={onOpenAvatarZoom}>
              <Avatar
                seed={profile.username}
                url={profile.avatarUrl}
                size={88} />
            </button>
            {#if selfManage}
              <button
                type="button"
                class="bg-accent text-accent-fg border-surface absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center rounded-full border-2"
                aria-label={m.profile_avatar_change()}
                onclick={onOpenAvatarModal}>
                <Icon name="camera" class="h-3.5 w-3.5" />
              </button>
            {/if}
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1
                class="font-display text-[1.625rem] leading-tight font-extrabold wrap-anywhere md:text-[2.125rem]">
                {profile.displayName}
              </h1>
              {#if appConfig.gamificationEnabled}
                <StreakBadge
                  days={profile.activityStats.streakDays}
                  securedToday={profile.activityStats.streakSecuredToday}
                  isSelf={!!rel?.isSelf}
                  trackKey={rel?.isSelf && auth.user
                    ? `streak:${auth.user.id}`
                    : undefined} />
              {/if}
              {@render bond()}
            </div>
            <p
              class="text-dim mt-0.5 flex flex-wrap items-center gap-x-2 text-sm">
              <span class="timecode">@{profile.username}</span>
            </p>
            {#if selfManage && auth.user}
              <p class="text-dim truncate text-sm">{auth.user.email}</p>
            {/if}
          </div>
        </div>

        {#if profile.bio}
          <p class="mt-3 max-w-[62ch] text-sm leading-relaxed">
            {profile.bio}
          </p>
        {/if}

        <!-- One line down to a 360 dp phone: four short counts, no wrap. -->
        <div
          class="text-dim -mx-0.5 mt-3 flex flex-wrap justify-between text-[0.78125rem] sm:-mx-1 sm:justify-start sm:gap-x-2 sm:text-sm">
          {@render counters()}
        </div>

        {#if selfManage}
          <div class="mt-4 flex items-center gap-2">
            {@render ownActions()}
          </div>
        {/if}
      </div>

      {#if rel && !rel.isSelf}
        <div class="mt-4 flex items-center gap-2">
          {@render memberActions(rel)}
        </div>
      {/if}
    </div>
  </section>
{/if}

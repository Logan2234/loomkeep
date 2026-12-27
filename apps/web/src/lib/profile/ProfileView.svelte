<script lang="ts">
  import type {
    RelationshipDto,
    SocialProfileDto,
  } from "#lib/api/generated/contracts.js";
  import { type ListTile } from "#lib/profile/list-tile.js";

  import {
    blockUser,
    followUser,
    getMyProfile,
    getProfile,
    getUserLists,
    reportUser,
    unblockUser,
    unfollowUser,
  } from "#lib/api/client.js";
  import { ApiError } from "#lib/api/core.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import AvatarLightbox from "#lib/ui/AvatarLightbox.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import EditAvatarModal from "#lib/profile/EditAvatarModal.svelte";
  import EditProfileModal from "#lib/profile/EditProfileModal.svelte";
  import ProfileEditor from "#lib/profile/ProfileEditor.svelte";
  import ListFormModal from "#lib/lists/ListFormModal.svelte";
  import ProfileDomains from "#lib/profile/ProfileDomains.svelte";
  import ProfileLevel from "#lib/profile/ProfileLevel.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ProfileActivity from "#lib/profile/ProfileActivity.svelte";
  import ProfileRelations from "#lib/profile/ProfileRelations.svelte";
  import ProfileConnectionsModal from "#lib/profile/ProfileConnectionsModal.svelte";
  import ProfileFiguresSection from "#lib/profile/ProfileFiguresSection.svelte";
  import ProfileHeader from "#lib/profile/ProfileHeader.svelte";
  import ProfileLibrarySection from "#lib/profile/ProfileLibrarySection.svelte";
  import ProfileListsSection from "#lib/profile/ProfileListsSection.svelte";
  import ProfilePreviewBar from "#lib/profile/ProfilePreviewBar.svelte";
  import ProfileReviews from "#lib/profile/ProfileReviews.svelte";
  import ReportModal from "#lib/reports/ReportModal.svelte";
  import ShareProfileModal from "#lib/profile/ShareProfileModal.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatDate, MONTH_YEAR_OPTIONS } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { useQueryClient } from "@tanstack/svelte-query";
  import LevelCard from "../gamification/LevelCard.svelte";
  import XpHistoryModal from "../gamification/XpHistoryModal.svelte";
  import BadgeShowcase from "../gamification/BadgeShowcase.svelte";

  // Shared body for both /u/[username] (any profile, including your own —
  // read-only there even for yourself) and /profile (your own, with the
  // self-management actions). Same data either way; `publicView` is what
  // tells them apart when `rel.isSelf` is true. On your own /u/[username],
  // `previewAudiences` turns it into a preview: the API answers as `preview`
  // would see the profile.
  let {
    username,
    publicView = false,
    preview,
    previewAudiences,
  }: {
    username: string;
    publicView?: boolean;
    preview?: ProfilePreviewAudience;
    previewAudiences?: ProfilePreviewAudience[];
  } = $props();
  const view = $derived(preview ?? "self");

  const v2 = isUiV2();
  const queryClient = useQueryClient();

  // notFound is set from the query's onError, and cleared once a fetch for
  // the (possibly new) username actually lands — see the $effect below.
  let notFound = $state(false);

  // Your own profile has its own endpoint outside the social module, which
  // is the only one reachable when SOCIAL_ENABLED is off. Same payload, so
  // nothing below this line needs to know which one answered.
  const isOwnProfile = $derived(auth.user?.username === username);

  const profileQuery = createApiQuery(() => ({
    key: keys.profile.detail(username, view),
    fetch: () =>
      isOwnProfile && !appConfig.socialEnabled
        ? getMyProfile()
        : getProfile(username, preview),
    onError: (err) => {
      notFound = err instanceof ApiError && err.status === 404;
    },
  }));
  $effect(() => {
    if (profileQuery.data) notFound = false;
  });
  const profile = $derived(profileQuery.data);
  const loading = $derived(profileQuery.loading);

  let rel = $derived<RelationshipDto | null>(profile?.relationship ?? null);

  // True only on /profile viewing yourself — /u/[username] never shows
  // self-management, even for your own username (see `publicView`).
  let selfManage = $derived(rel?.isSelf && !publicView);

  // Shared/public lists visible to the viewer — social-gated (own-visibility
  // per list, see ListService.listForUser), so only fetched when enabled.
  const listsQuery = createApiQuery(() => ({
    key: keys.lists.forUser(username, view),
    fetch: () => getUserLists(username, preview),
    enabled: appConfig.socialEnabled,
  }));
  const lists = $derived(listsQuery.data ?? []);

  // Shown once the lists are in: alone at first, the create tile would stay
  // the one in view, and the strip open at its end.
  //
  // Own view: a "+" create tile always trails the list — a stranger only
  // ever sees the plain list previews (or nothing, hiding the section). The
  // "Tout voir" tile isn't part of this scrollable set at all: on desktop
  // it's rendered as a fixed element to the left of the carousel, on mobile
  // it's replaced by a "Gérer" link next to the section heading.
  const listTiles = $derived<ListTile[]>(
    selfManage
      ? [
          ...lists.map((l): ListTile => ({ kind: "list", key: l.id, list: l })),
          { kind: "create", key: "create" },
        ]
      : lists.map((l): ListTile => ({ kind: "list", key: l.id, list: l })),
  );

  let creatingList = $state(false);
  function handleListCreated() {
    void queryClient.invalidateQueries({
      queryKey: keys.lists.forUser(username),
    });
  }

  let memberSince = $derived(
    profile ? formatDate(profile.createdAt, MONTH_YEAR_OPTIONS) : "",
  );

  // The primary action label reflects the relationship + the target's access.
  let followLabel = $derived.by(() => {
    if (!rel || !profile) return "";
    if (rel.following) return m.profile_follow_following();
    if (rel.requested) return m.profile_follow_requested();
    return profile.profileAccess === "PRIVATE"
      ? m.profile_follow_request()
      : m.common_follow();
  });

  // Patches the cached profile in place with a fresh relationship — the
  // mutations below return it directly, so there's no need to refetch.
  function applyRelationship(next: RelationshipDto) {
    queryClient.setQueryData(
      keys.profile.detail(username),
      (old: SocialProfileDto | undefined) => {
        if (!old) return old;
        // Keep follower count roughly in sync for the common accepted-follow case.
        const wasFollowing = old.relationship.following;
        return {
          ...old,
          relationship: next,
          followerCount:
            old.followerCount +
            (next.following && !wasFollowing
              ? 1
              : !next.following && wasFollowing
                ? -1
                : 0),
        };
      },
    );
  }

  const followMut = createApiMutation(() => ({
    mutate: () =>
      rel?.following || rel?.requested
        ? unfollowUser(profile!.username)
        : followUser(profile!.username),
    onSuccess: applyRelationship,
    invalidates: invalidate.members(),
  }));

  let confirmBlock = $state(false);
  let confirmUnfriend = $state(false);
  let avatarZoomed = $state(false);

  const unblockMut = createApiMutation(() => ({
    mutate: () => unblockUser(profile!.username),
    onSuccess: applyRelationship,
    invalidates: invalidate.members(),
  }));

  const blockMut = createApiMutation(() => ({
    mutate: () => blockUser(profile!.username),
    onSuccess: (next: RelationshipDto) => {
      applyRelationship(next);
      confirmBlock = false;
    },
    invalidates: invalidate.members(),
  }));

  const busy = $derived(
    followMut.loading || unblockMut.loading || blockMut.loading,
  );

  let reporting = $state(false);
  const reportMut = createApiMutation(() => ({
    mutate: (report: Parameters<typeof reportUser>[1]) =>
      reportUser(profile!.username, report),
    successToast: m.profile_reported(),
    errorToast: true,
    onSuccess: () => (reporting = false),
  }));

  function toggleFollow() {
    if (!profile) return;
    followMut.mutate();
  }

  function toggleBlock() {
    if (!profile) return;
    // Blocking is consequential (cuts the relationship both ways) — confirm
    // first. Unblocking just restores access, no confirmation needed.
    if (!rel?.blocking) {
      confirmBlock = true;
      return;
    }
    unblockMut.mutate();
  }

  function confirmBlockUser() {
    if (!profile) return;
    blockMut.mutate();
  }

  let shareModalOpen = $state(false);
  let avatarModalOpen = $state(false);
  let editProfileModalOpen = $state(false);
  let xpHistoryOpen = $state(false);

  function applyAvatar(url: string | null) {
    queryClient.setQueryData(
      keys.profile.detail(username),
      (old: SocialProfileDto | undefined) =>
        old ? { ...old, avatarUrl: url } : old,
    );
  }

  function applyProfileEdit(user: { displayName: string; bio: string | null }) {
    queryClient.setQueryData(
      keys.profile.detail(username),
      (old: SocialProfileDto | undefined) =>
        old ? { ...old, displayName: user.displayName, bio: user.bio } : old,
    );
  }

  // Followers/following modal, opened from the counts below.
  let connectionsKind = $state<"followers" | "following" | null>(null);

  function openConnections(kind: "followers" | "following") {
    connectionsKind = kind;
  }
</script>

{#snippet header(profile: SocialProfileDto)}
  <ProfileHeader
    {profile}
    {rel}
    {selfManage}
    {busy}
    {followLabel}
    onToggleFollow={toggleFollow}
    onUnfriend={() => (confirmUnfriend = true)}
    onToggleBlock={toggleBlock}
    onReport={() => (reporting = true)}
    onOpenAvatarZoom={() => (avatarZoomed = true)}
    onOpenAvatarModal={() => (avatarModalOpen = true)}
    onOpenEditProfile={() => (editProfileModalOpen = true)}
    onOpenShareModal={() => (shareModalOpen = true)}
    onOpenConnections={openConnections} />
{/snippet}

{#snippet status(profile: SocialProfileDto)}
  <p class="text-dim v2:mt-0 v2:text-sm mt-8 text-xs">
    {profile.profileAccess === "PUBLIC"
      ? m.profile_status_public()
      : profile.profileAccess === "PRIVATE"
        ? m.profile_status_private()
        : m.profile_ghost()}
    · {m.profile_member_since({ date: memberSince })}
  </p>
{/snippet}

<div class="mx-auto max-w-5xl px-5 py-6 md:px-8 md:py-10">
  {#if previewAudiences && preview}
    <ProfilePreviewBar
      {username}
      audiences={previewAudiences}
      current={preview} />
  {/if}
  {#if loading && v2}
    <div class="flex items-center gap-4.5 md:gap-7.5">
      <div class="skeleton h-23 w-23 rounded-2xl md:h-32 md:w-32"></div>
      <div class="flex-1 space-y-3">
        <div class="skeleton h-9 w-48 rounded-lg"></div>
        <div class="skeleton h-4 w-24 rounded"></div>
      </div>
    </div>
    <div class="skeleton mt-8.5 h-64 rounded-[20px]"></div>
  {:else if loading}
    <div class="card p-6">
      <div class="flex items-center gap-4">
        <div class="skeleton h-20 w-20 rounded-md"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-5 w-40 rounded"></div>
          <div class="skeleton h-4 w-24 rounded"></div>
        </div>
      </div>
    </div>
  {:else if notFound || !profile}
    <div
      class="card v2:border-0 v2:bg-transparent v2:pt-20 flex flex-col items-center gap-3 p-10 text-center">
      <p class="font-display text-xl font-bold">
        {m.profile_not_found_title()}
      </p>
      <p class="text-dim max-w-sm text-sm">
        {m.profile_not_found_body()}
      </p>
      <a href="/app" class="btn btn-ghost mt-2">{m.common_back_home()}</a>
    </div>
  {:else if profile.locked}
    <!-- Private profile the viewer can't see yet: identity only, under embargo.
         The server withholds bio/counts/library entirely. -->
    <section
      class="card v2:border-0 v2:bg-transparent v2:pt-20 flex flex-col items-center gap-4 p-8 text-center">
      <div class="relative">
        <div class="blur-[6px] select-none" aria-hidden="true">
          <Avatar seed={profile.username} url={profile.avatarUrl} size={88} />
        </div>
        <div
          class="absolute inset-0 flex items-center justify-center"
          aria-hidden="true">
          <svg
            class="text-dim h-8 w-8"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
      </div>
      <div>
        <h1 class="font-display text-2xl font-extrabold md:text-3xl">
          {profile.displayName}
        </h1>
        <p class="timecode mt-0.5 text-sm">@{profile.username}</p>
      </div>
      <p class="text-dim max-w-sm text-sm leading-relaxed">
        {m.profile_locked_message({ name: profile.displayName })}
      </p>
      {#if rel && (!rel.isSelf || preview)}
        <button
          class="btn {rel.requested ? 'btn-ghost' : 'btn-primary'}"
          disabled={busy || !!preview}
          onclick={toggleFollow}>
          {rel.requested
            ? m.profile_follow_cancel_request()
            : m.profile_follow_request()}
        </button>
      {/if}
    </section>
  {:else if v2}
    {@const xp = profile.xp}
    {@const reviewed = selfManage && profile.reviewsCount > 0}
    <div class="flex flex-col gap-11.5">
      <div class="flex flex-col gap-8.5">
        {@render header(profile)}
        {#if appConfig.gamificationEnabled && xp !== null}
          <ProfileLevel
            {profile}
            {xp}
            selfManage={!!selfManage}
            onOpenHistory={() => (xpHistoryOpen = true)} />
        {/if}
      </div>
      <ProfileDomains
        username={profile.username}
        domains={profile.domains}
        selfManage={!!selfManage}
        {preview} />
      {#if appConfig.socialEnabled && !listsQuery.loading && listTiles.length > 0}
        <ProfileListsSection
          {listTiles}
          {selfManage}
          hasOwnLists={lists.length > 0}
          onCreateList={() => (creatingList = true)} />
      {/if}
      <div
        class="grid gap-x-14 gap-y-11.5 {reviewed
          ? 'lg:grid-cols-[repeat(2,minmax(0,1fr))]'
          : ''}">
        {#if reviewed}<div><ProfileReviews /></div>{/if}
        <div>
          <ProfileActivity username={profile.username} {selfManage} {preview} />
        </div>
      </div>
      {@render status(profile)}
    </div>
  {:else}
    <!-- Identity + progression, side by side: two cards of matching chrome
         rather than one card that grows to swallow the other. No
         items-start — the row stretches both to the taller card's height
         (grid's default), so whichever one has less content (no bio, no
         equipped badges…) still reaches the same bottom edge instead of
         leaving a gap before the next section. Collapses to a single
         column — no explicit lg:grid-cols-* — whenever there's no
         progression panel to sit beside (gamification off, or xp withheld). -->
    {@const xp = profile.xp}
    <div
      class="grid gap-5 lg:gap-7 {appConfig.gamificationEnabled && xp !== null
        ? 'lg:grid-cols-[1fr_358px]'
        : ''}">
      {@render header(profile)}
      {#if appConfig.gamificationEnabled && xp !== null}
        <aside class="card self-start p-5 md:p-6">
          <LevelCard
            {xp}
            leaderboardHref={selfManage && appConfig.socialEnabled
              ? "/app/leaderboard"
              : undefined}
            achievementsHref={selfManage ? "/app/achievements" : undefined}
            onOpenHistory={selfManage
              ? () => (xpHistoryOpen = true)
              : undefined} />
          <div class="mt-6">
            <BadgeShowcase badges={profile.equippedBadges} />
          </div>
        </aside>
      {/if}
    </div>

    <!-- What the viewer produces, one section under the other. -->
    <div class="mt-8 flex flex-col gap-8">
      <!-- On a phone the figures follow the library; on a wide screen they
           sit beside it, in the level card's column. -->
      <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_358px] lg:gap-7">
        <ProfileLibrarySection domains={profile.domains} {selfManage} />
        <ProfileFiguresSection username={profile.username} {preview} />
      </div>

      {#if appConfig.socialEnabled && !listsQuery.loading && listTiles.length > 0}
        <div class="min-w-0">
          <ProfileListsSection
            {listTiles}
            {selfManage}
            hasOwnLists={lists.length > 0}
            onCreateList={() => (creatingList = true)} />
        </div>
      {/if}

      {#if selfManage}
        <ProfileReviews />
      {/if}

      <ProfileActivity username={profile.username} {selfManage} {preview} />
    </div>

    {@render status(profile)}
  {/if}
</div>

{#if connectionsKind && isUiV2()}
  <ProfileRelations
    {username}
    {preview}
    kind={connectionsKind}
    manage={!!selfManage}
    onClose={() => (connectionsKind = null)} />
{:else if connectionsKind}
  <ProfileConnectionsModal
    {username}
    {preview}
    kind={connectionsKind}
    followerCount={profile?.followerCount ?? 0}
    followingCount={profile?.followingCount ?? 0}
    manage={!!selfManage}
    onClose={() => (connectionsKind = null)} />
{/if}

{#if confirmBlock && profile}
  <ConfirmationModal
    title={m.profile_block_confirm_title({ name: profile.displayName })}
    person={{ seed: profile.username, url: profile.avatarUrl }}
    message={m.profile_block_confirm_message({ name: profile.displayName })}
    confirmLabel={m.common_block()}
    danger
    {busy}
    onConfirm={confirmBlockUser}
    onCancel={() => (confirmBlock = false)} />
{/if}

{#if confirmUnfriend && profile}
  <ConfirmationModal
    title={m.profile_unfriend_confirm_title({ name: profile.displayName })}
    person={{ seed: profile.username, url: profile.avatarUrl }}
    message={appConfig.chatEnabled
      ? m.profile_unfriend_confirm_message_chat({ name: profile.displayName })
      : m.profile_unfriend_confirm_message({ name: profile.displayName })}
    confirmLabel={m.profile_unfriend()}
    danger
    {busy}
    onConfirm={() => {
      confirmUnfriend = false;
      followMut.mutate();
    }}
    onCancel={() => (confirmUnfriend = false)} />
{/if}

{#if reporting && profile}
  <ReportModal
    title={m.profile_report_title()}
    targetType="USER"
    subject={profile
      ? {
          title: profile.displayName,
          detail: `@${profile.username}`,
          avatar: { seed: profile.username, url: profile.avatarUrl },
        }
      : undefined}
    onClose={() => (reporting = false)}
    onSubmit={(report) =>
      reportMut.mutate({ ...report, profilePart: report.profilePart! })} />
{/if}

{#if shareModalOpen && profile}
  <ShareProfileModal
    username={profile.username}
    displayName={profile.displayName}
    onclose={() => (shareModalOpen = false)} />
{/if}

{#if (avatarModalOpen || editProfileModalOpen) && profile && isUiV2()}
  <ProfileEditor
    user={profile}
    view={avatarModalOpen ? "photo" : "profile"}
    onSaved={(user) => {
      applyProfileEdit(user);
      applyAvatar(user.avatarUrl);
    }}
    onclose={() => (avatarModalOpen = editProfileModalOpen = false)} />
{:else if avatarModalOpen && profile}
  <EditAvatarModal
    seed={profile.username}
    avatarUrl={profile.avatarUrl}
    onSaved={applyAvatar}
    onclose={() => (avatarModalOpen = false)} />
{/if}

{#if xpHistoryOpen && profile && profile.xp !== null}
  <XpHistoryModal xp={profile.xp} onclose={() => (xpHistoryOpen = false)} />
{/if}

{#if editProfileModalOpen && profile && !isUiV2()}
  <EditProfileModal
    displayName={profile.displayName}
    bio={profile.bio}
    onSaved={applyProfileEdit}
    onclose={() => (editProfileModalOpen = false)} />
{/if}

{#if avatarZoomed && profile}
  <AvatarLightbox
    seed={profile.username}
    url={profile.avatarUrl}
    onClose={() => (avatarZoomed = false)} />
{/if}

{#if creatingList}
  <ListFormModal
    defaultVisibility={auth.user?.defaultListVisibility ?? "PRIVATE"}
    onClose={() => (creatingList = false)}
    onSaved={handleListCreated} />
{/if}

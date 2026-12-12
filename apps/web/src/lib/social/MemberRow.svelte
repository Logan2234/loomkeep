<script lang="ts">
  import type { MemberDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatDate, MONTH_YEAR_OPTIONS } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { ProfileAccess } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";
  import { createMemberFollow } from "./member-follow.svelte.js";
  import {
    MEMBER_BUTTON_TONE,
    memberAction,
    memberActionLabel,
    mutualLine,
  } from "./members.js";

  let {
    member,
    showFollowedSince = false,
    action: customAction,
    onnavigate,
  }: {
    member: MemberDto;
    showFollowedSince?: boolean;
    /** Replaces the follow button (Messages' "Write" for an admin). */
    action?: Snippet;
    onnavigate?: () => void;
  } = $props();

  const action = $derived(memberAction(member));
  const locked = $derived(
    member.profileAccess === ProfileAccess.PRIVATE && !member.isFriend,
  );
  const context = $derived(
    showFollowedSince && member.followedYouAt
      ? m.members_follows_you_since({
          date: formatDate(member.followedYouAt, MONTH_YEAR_OPTIONS),
        })
      : mutualLine(member),
  );

  const followMut = createMemberFollow(() => member);
</script>

<div
  class="group/member hover:bg-surface-2 flex items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150">
  <a
    href="/app/u/{member.username}"
    class="flex min-w-0 flex-1 items-center gap-3"
    onclick={onnavigate}>
    <Avatar seed={member.username} url={member.avatarUrl} size={40} />
    <span class="min-w-0">
      <span class="flex items-center gap-1.5">
        <span
          class="truncate text-sm font-semibold underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 group-hover/member:decoration-current">
          {member.displayName}
        </span>
        {#if member.isFriend}
          <span
            class="border-accent/45 bg-accent/10 text-accent shrink-0 rounded-full border px-1.5 text-[0.6rem] font-bold tracking-wide uppercase">
            {m.profile_connections_friend()}
          </span>
        {/if}
      </span>
      <span class="text-dim flex min-w-0 items-center gap-1 text-xs">
        {#if locked}
          <span class="shrink-0" title={m.profile_status_private()}>
            <Icon name="lock" class="h-3 w-3" />
            <span class="sr-only">{m.profile_status_private()}</span>
          </span>
        {/if}
        <span class="truncate">
          <span class="timecode">@{member.username}</span>
          {#if context}· {context}{/if}
        </span>
      </span>
    </span>
  </a>

  {#if customAction}
    {@render customAction()}
  {:else if action === "profile"}
    <a
      href="/app/u/{member.username}"
      class="btn btn-ghost btn-sm shrink-0"
      onclick={onnavigate}>
      {m.members_profile()}
    </a>
  {:else}
    <button
      type="button"
      class="btn btn-sm shrink-0 {MEMBER_BUTTON_TONE[action]}"
      title={action === "pending"
        ? m.profile_follow_cancel_request()
        : undefined}
      disabled={followMut.loading}
      onclick={() => followMut.mutate()}>
      {#if action === "request"}
        <Icon name="lock" class="h-3.5 w-3.5" />
      {/if}
      {memberActionLabel(action)}
    </button>
  {/if}
</div>

<script lang="ts">
  import { fly } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SwapText from "#lib/ui/SwapText.svelte";
  import { TAG_V2 } from "#lib/ui/tone.js";
  import { profilePath } from "@loomkeep/shared/rules";
  import type { MemberDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatDate, MONTH_YEAR_OPTIONS } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { ProfileAccess } from "@loomkeep/shared/enums";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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
  }: {
    member: MemberDto;
    showFollowedSince?: boolean;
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

  // A page has one yellow button at most: a list of people has none.
  const QUIET_TONE = {
    ...MEMBER_BUTTON_TONE,
    follow: "btn-ghost",
    followBack: "btn-ghost",
  };

  const followMut = createMemberFollow(() => member);
</script>

<div
  class="group/member hover:bg-surface-2 v2:-mx-2 v2:px-2 flex items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150">
  <a
    href={profilePath(member.username)}
    class="flex min-w-0 flex-1 items-center gap-3">
    <Avatar seed={member.username} url={member.avatarUrl} size={40} />
    <span class="min-w-0">
      <span class="flex items-center gap-1.5">
        <span
          class="v2:text-base truncate text-sm font-semibold underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 group-hover/member:decoration-current">
          {member.displayName}
        </span>
        {#if member.isFriend}
          <span
            class="border-accent/45 bg-accent/10 text-accent shrink-0 rounded-full border px-1.5 text-[0.6rem] font-bold tracking-wide uppercase {TAG_V2}">
            {m.profile_connections_friend()}
          </span>
        {/if}
      </span>
      <span class="text-dim v2:text-sm flex min-w-0 items-center gap-1 text-xs">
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

  {#if action === "profile"}
    <a
      href={profilePath(member.username)}
      class="btn btn-ghost btn-sm v2:h-9.5 v2:px-3.5 v2:text-sm shrink-0">
      <span in:fly={{ y: 14, duration: prefersReducedMotion() ? 0 : 200 }}>
        {m.members_profile()}
      </span>
    </a>
  {:else}
    <button
      type="button"
      class="btn btn-sm v2:h-9.5 v2:px-3.5 v2:text-sm shrink-0 {isUiV2()
        ? QUIET_TONE[action]
        : MEMBER_BUTTON_TONE[action]}"
      title={action === "pending"
        ? m.profile_follow_cancel_request()
        : undefined}
      disabled={followMut.loading}
      onclick={() => followMut.mutate()}>
      <SwapText
        text={memberActionLabel(action)}
        icon={action === "request" ? "lock" : undefined}
        iconClass="h-3.5 w-3.5" />
    </button>
  {/if}
</div>

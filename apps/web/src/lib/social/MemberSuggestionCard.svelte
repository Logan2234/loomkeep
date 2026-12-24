<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type { MemberDto } from "#lib/api/generated/contracts.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { createMemberFollow } from "./member-follow.svelte.js";
  import {
    MEMBER_BUTTON_TONE,
    memberAction,
    memberActionLabel,
    mutualLine,
  } from "./members.js";

  let { member }: { member: MemberDto } = $props();

  const action = $derived(memberAction(member));
  const followMut = createMemberFollow(() => member);
</script>

<div
  class="group/card bg-surface flex h-full flex-col items-center gap-1.5 rounded-2xl px-2 pt-3 pb-2.5 text-center">
  <a
    href={profilePath(member.username)}
    class="flex min-w-0 flex-col items-center gap-1.5">
    <span
      class="transition-[scale] duration-200 group-hover/card:scale-105 motion-reduce:transition-none">
      <Avatar seed={member.username} url={member.avatarUrl} size={44} />
    </span>
    <span
      class="max-w-full truncate text-sm font-semibold underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 group-hover/card:decoration-current">
      {member.displayName}
    </span>
  </a>
  <span class="text-dim line-clamp-2 min-h-8 text-xs leading-4">
    {mutualLine(member) ?? `@${member.username}`}
  </span>
  {#if action === "profile"}
    <a
      href={profilePath(member.username)}
      class="btn btn-sm btn-ghost mt-auto w-full">
      {memberActionLabel(action)}
    </a>
  {:else}
    <button
      type="button"
      class="btn btn-sm mt-auto w-full {MEMBER_BUTTON_TONE[action]}"
      disabled={followMut.loading}
      onclick={() => followMut.mutate()}>
      {#if action === "request"}
        <Icon name="lock" class="h-3.5 w-3.5" />
      {/if}
      {memberActionLabel(action)}
    </button>
  {/if}
</div>

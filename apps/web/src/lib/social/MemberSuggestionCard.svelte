<script lang="ts">
  import { fly } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SwapText from "#lib/ui/SwapText.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import type { MemberDto } from "#lib/api/generated/contracts.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { createMemberFollow } from "./member-follow.svelte.js";
  import {
    MEMBER_BUTTON_TONE,
    memberAction,
    memberActionLabel,
    mutualLine,
  } from "./members.js";

  let { member }: { member: MemberDto } = $props();

  const v2 = isUiV2();
  const action = $derived(memberAction(member));
  // Side by side, amber buttons outshine the feed they sit in.
  const tone = $derived(
    v2 && MEMBER_BUTTON_TONE[action] === "btn-primary"
      ? "btn-ghost"
      : MEMBER_BUTTON_TONE[action],
  );
  const followMut = createMemberFollow(() => member);
</script>

<div
  class="group/card bg-surface v2:px-3 v2:pt-4 v2:pb-3 flex h-full flex-col items-center gap-1.5 rounded-2xl px-2 pt-3 pb-2.5 text-center">
  <a
    href={profilePath(member.username)}
    class="flex min-w-0 flex-col items-center gap-1.5">
    <Avatar
      seed={member.username}
      url={member.avatarUrl}
      size={v2 ? 52 : 44}
      class={v2
        ? ""
        : "transition-[scale] duration-200 group-hover/card:scale-105 motion-reduce:transition-none"} />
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
      <span in:fly={{ y: 14, duration: prefersReducedMotion() ? 0 : 200 }}>
        {memberActionLabel(action)}
      </span>
    </a>
  {:else}
    <button
      type="button"
      class="btn btn-sm mt-auto w-full {tone}"
      disabled={followMut.loading}
      onclick={() => followMut.mutate()}>
      <SwapText
        text={memberActionLabel(action)}
        icon={action === "request" ? "lock" : undefined}
        iconClass="h-3.5 w-3.5" />
    </button>
  {/if}
</div>

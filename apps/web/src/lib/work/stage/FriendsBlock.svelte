<script lang="ts">
  import type { WorkFriendsDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { friendLine, reelMode } from "#lib/social/work-friends.js";
  import WorkFriendsStrip from "#lib/social/WorkFriendsStrip.svelte";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import type { WorkDomain } from "@loomkeep/shared/catalog";
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import { profilePath } from "@loomkeep/shared/rules";
  import SideBlock from "./SideBlock.svelte";

  // Three friends and how far they are next to the viewer; the window has
  // everyone, on the episodes or the pages. No friend, no block.
  let {
    domain,
    targetType,
    targetId,
    data,
  }: {
    domain: WorkDomain;
    targetType: ListItemTargetType;
    targetId: string;
    data: WorkFriendsDto | undefined;
  } = $props();

  const SHOWN = 3;
  let open = $state(false);
  const more = $derived(
    !!data && (data.friends.length > SHOWN || reelMode(data) !== "lanes"),
  );
</script>

{#snippet all()}
  {#if more}
    <button type="button" class="link-accent" onclick={() => (open = true)}>
      {m.common_view_all()}
    </button>
  {/if}
{/snippet}

{#if data && data.friends.length > 0}
  <SideBlock title={m.work_friends_title()} action={all}>
    <ul class="flex flex-col gap-3">
      {#each data.friends.slice(0, SHOWN) as friend (friend.user.id)}
        <li>
          <a
            href={profilePath(friend.user.username)}
            class="group flex items-center gap-3">
            <Avatar
              seed={friend.user.username}
              url={friend.user.avatarUrl}
              size={42} />
            <span class="min-w-0">
              <span
                class="group-hover:text-accent block truncate font-semibold transition-colors">
                {friend.user.displayName}
              </span>
              <span class="text-dim block text-sm">
                {friendLine(domain, data, friend)}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  </SideBlock>
{/if}

{#if open}
  <Modal title={m.work_friends_title()} wide onclose={() => (open = false)}>
    <WorkFriendsStrip {domain} {targetType} {targetId} reelOnly />
  </Modal>
{/if}

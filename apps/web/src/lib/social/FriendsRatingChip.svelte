<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getWorkFriends } from "#lib/api/social.js";
  import { m } from "#lib/paraglide/messages.js";
  import { friendsRating } from "#lib/social/work-friends.js";
  import { formatRating } from "#lib/ui/format.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import { fade } from "svelte/transition";

  // The friends' average beside the catalogue's ratings, read from the same
  // query as the friends strip below the hero: no request of its own.
  let {
    targetType,
    targetId,
    overlay = false,
  }: {
    targetType: ListItemTargetType;
    targetId: string;
    /** Sits on a backdrop image rather than the page surface. */
    overlay?: boolean;
  } = $props();

  const reduced = prefersReducedMotion();
  const query = createApiQuery(() => ({
    key: keys.social.workFriends(targetType, targetId),
    fetch: () => getWorkFriends(targetType, targetId),
  }));
  const summary = $derived(
    query.data ? friendsRating(query.data.friends) : null,
  );
</script>

{#if summary && isUiV2()}
  {@const rating = formatRating(summary.average)}
  <span
    class="stage-chip"
    role="img"
    aria-label={summary.count > 1
      ? m.work_friends_rating_label_many({ rating, count: summary.count })
      : m.work_friends_rating_label_one({ rating })}
    in:fade={{ duration: reduced ? 0 : 180 }}>
    <span class="flex">
      {#each query
        .data!.friends.filter((f) => f.rating !== null)
        .slice(0, 3) as friend (friend.user.id)}
        <Avatar
          seed={friend.user.username}
          url={friend.user.avatarUrl}
          size={20}
          class="-ml-1.5 ring-2 ring-[#15171d] first:ml-0" />
      {/each}
    </span>
    {rating}
    <span class="font-normal opacity-75">
      {summary.count > 1
        ? m.work_friends_count_many({ count: summary.count })
        : m.work_friends_count_one()}
    </span>
  </span>
{:else if summary}
  {@const rating = formatRating(summary.average)}
  <span
    class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold {overlay
      ? 'bg-white/15 text-white backdrop-blur'
      : 'bg-surface-2 text-fg'}"
    role="img"
    aria-label={summary.count > 1
      ? m.work_friends_rating_label_many({ rating, count: summary.count })
      : m.work_friends_rating_label_one({ rating })}
    in:fade={{ duration: reduced ? 0 : 180 }}>
    <Icon name="users" class="h-3.5 w-3.5" />
    <span>{m.common_friends()}</span>
    <span class="font-mono font-bold tabular-nums">
      {rating}<span class="opacity-60">/10</span>
    </span>
    <span class="font-mono tabular-nums opacity-70">· {summary.count}</span>
  </span>
{/if}

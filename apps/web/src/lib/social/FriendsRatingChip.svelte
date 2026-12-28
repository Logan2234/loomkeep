<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getWorkFriends } from "#lib/api/social.js";
  import { m } from "#lib/paraglide/messages.js";
  import { friendsRating } from "#lib/social/work-friends.js";
  import { formatRating } from "#lib/ui/format.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import { fade } from "svelte/transition";

  // The friends' average beside the catalogue's ratings, read from the same
  // query as the friends strip below the hero: no request of its own.
  let {
    targetType,
    targetId,
  }: {
    targetType: ListItemTargetType;
    targetId: string;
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

{#if summary}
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
{/if}

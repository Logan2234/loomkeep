<script lang="ts">
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import { getUserActivity } from "#lib/api/client.js";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Icon from "#lib/ui/Icon.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import FeedRow from "#lib/social/FeedRow.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import ActivityFeedSubscribeModal from "#lib/ee/social/ActivityFeedSubscribeModal.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    username,
    selfManage = false,
    preview,
  }: {
    username: string;
    selfManage?: boolean;
    preview?: ProfilePreviewAudience;
  } = $props();

  const eeLock = useEeLock();
  const feedLocked = $derived(eeLock.locked);
  let showSubscribeModal = $state(false);

  const activity = createPagedQuery(() => ({
    key: keys.profile.activity(username, preview),
    fetch: (page) => getUserActivity(username, page, preview),
  }));
</script>

{#snippet subscribe()}
  {#snippet feedButton()}
    <button
      type="button"
      class="link-accent inline-flex items-center gap-1.5"
      disabled={feedLocked}
      onclick={() => (showSubscribeModal = true)}>
      <Icon name="rss" class="h-3.5 w-3.5" />
      {m.activity_feed_subscribe_button()}
    </button>
  {/snippet}
  {#if feedLocked}
    <Tooltip text={m.premium_locked()} class="inline-flex shrink-0">
      {@render feedButton()}
      <PremiumLockBadge />
    </Tooltip>
  {:else}
    {@render feedButton()}
  {/if}
{/snippet}

{#snippet subscribeOwn()}
  {#if selfManage}{@render subscribe()}{/if}
{/snippet}

{#if activity.data.length > 0}
  <SideBlock title={m.profile_recent_activity()} action={subscribeOwn}>
    <ul>
      {#each activity.data as event (event.id)}
        <FeedRow {event} anonymous />
      {/each}
    </ul>
    {#if activity.hasNextPage}
      <LoadMoreButton query={activity} class="btn btn-ghost btn-sm mt-3" />
    {/if}
  </SideBlock>
{/if}

{#if showSubscribeModal}
  <ActivityFeedSubscribeModal onclose={() => (showSubscribeModal = false)} />
{/if}

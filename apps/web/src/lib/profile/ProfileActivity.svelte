<script lang="ts">
  import ActivityLine from "#lib/social/ActivityLine.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import Poster from "#lib/work/Poster.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import { activityTargetHue } from "#lib/constants/review-targets.js";
  import { getUserActivity } from "#lib/api/client.js";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import FeedRow from "#lib/social/FeedRow.svelte";
  import ProfileSectionHeading from "#lib/profile/ProfileSectionHeading.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import ActivityFeedSubscribeModal from "#lib/ee/social/ActivityFeedSubscribeModal.svelte";
  import ActivityReactable from "#lib/social/ActivityReactable.svelte";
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

  const v2 = isUiV2();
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
      class={v2 ? "link-accent inline-flex items-center gap-1.5" : "btn-text"}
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

{#if v2 && activity.data.length > 0}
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
{:else if !activity.loading && activity.data.length > 0}
  <section>
    <ProfileSectionHeading label={m.profile_recent_activity()}>
      {#snippet action()}
        {#if selfManage}
          {@render subscribe()}
        {/if}
      {/snippet}
    </ProfileSectionHeading>
    <ul class="border-border ml-3.5 flex flex-col border-l pl-7">
      {#each activity.data as event (event.id)}
        {@const hue = activityTargetHue(event.targetType)}
        <ActivityReactable
          {event}
          class="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5">
          {#snippet children(reactions)}
            <a
              href={profilePath(event.actor.username)}
              class="border-bg absolute -left-8.5 h-7 w-7 overflow-hidden rounded-full border-2">
              <Avatar
                seed={event.actor.username}
                url={event.actor.avatarUrl}
                size={28} />
            </a>

            <ActivityLine
              {event}
              {reactions}
              actorClass="btn-text text-fg hover:text-accent text-sm"
              titleClass="btn-text text-fg hover:text-accent text-sm" />

            {#snippet eventCoverFallback()}
              <div
                class="h-14 w-10 shrink-0 rounded-md"
                style="background: linear-gradient(155deg, color-mix(in srgb, {hue} 55%, var(--surface-2)), color-mix(in srgb, {hue} 10%, var(--surface-2)))"
                aria-hidden="true">
              </div>
            {/snippet}
            {#if event.imageUrl}
              <svelte:element
                this={event.href ? "a" : "div"}
                href={event.href ?? undefined}
                class="shrink-0">
                <Poster
                  src={event.imageUrl}
                  title={event.title}
                  alt=""
                  caption={false}
                  containerClass="h-14 w-10"
                  class="h-14 w-10 rounded-md object-cover"
                  fallback={eventCoverFallback} />
              </svelte:element>
            {:else}{@render eventCoverFallback()}{/if}
          {/snippet}
        </ActivityReactable>
      {/each}
    </ul>
    {#if activity.hasNextPage}
      <div class="mt-3 flex justify-center">
        <LoadMoreButton query={activity} class="btn btn-ghost btn-sm" />
      </div>
    {/if}
  </section>
{/if}

{#if showSubscribeModal}
  <ActivityFeedSubscribeModal onclose={() => (showSubscribeModal = false)} />
{/if}

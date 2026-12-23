<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import { formatRating } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";
  import { activityTargetHue } from "#lib/constants/review-targets.js";
  import {
    activityPhrase,
    activityRating,
  } from "#lib/social/activity-phrase.js";
  import { getUserActivity } from "#lib/api/client.js";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import ProfileSectionHeading from "#lib/profile/ProfileSectionHeading.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import ActivityFeedSubscribeModal from "#lib/ee/social/ActivityFeedSubscribeModal.svelte";
  import ActivityReactable from "#lib/social/ActivityReactable.svelte";
  import ActivityReactionChips from "#lib/social/ActivityReactionChips.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { PagedResult } from "@loomkeep/shared/contracts";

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

  const activity = createApiInfiniteQuery<
    PagedResult<ActivityEventDto>,
    number,
    ActivityEventDto
  >(() => ({
    key: keys.profile.activity(username, preview),
    fetch: (page) => getUserActivity(username, page, preview),
    getPageItems: (page) => page.items,
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.hasMore ? allPages.length + 1 : undefined,
  }));
</script>

{#if !activity.loading && activity.data.length > 0}
  <section>
    <ProfileSectionHeading label={m.profile_recent_activity()}>
      {#snippet action()}
        {#if selfManage}
          {#snippet feedButton()}
            <button
              type="button"
              class="btn-text"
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
        {/if}
      {/snippet}
    </ProfileSectionHeading>
    <ul class="border-border ml-3.5 flex flex-col border-l pl-7">
      {#each activity.data as event (event.id)}
        {@const rating = activityRating(event)}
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

            <div class="min-w-0 flex-1">
              <p class="text-sm leading-snug wrap-anywhere">
                <a
                  href={profilePath(event.actor.username)}
                  class="btn-text text-fg hover:text-accent text-sm">
                  {event.actor.displayName}
                </a>
                <span class="text-dim">{activityPhrase(event)}</span>
                {#if event.href}
                  <a
                    href={event.href}
                    class="btn-text text-fg hover:text-accent text-sm">
                    {event.title}
                  </a>
                {:else}
                  <span class="font-medium">{event.title}</span>
                {/if}
              </p>
              <p class="text-dim mt-0.5 flex items-center gap-2 text-xs">
                {#if rating !== null}
                  <span class="text-accent font-mono font-bold tabular-nums">
                    {formatRating(rating)}/10
                  </span>
                  <span aria-hidden="true">·</span>
                {/if}
                <RelativeTime iso={event.createdAt} class="timecode" />
              </p>
              <ActivityReactionChips {reactions} class="mt-1.5" />
            </div>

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

<script lang="ts">
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import {
    activityPhrase,
    activityRating,
  } from "#lib/social/activity-phrase.js";
  import ActivityReactable from "#lib/social/ActivityReactable.svelte";
  import ActivityReactionChips from "#lib/social/ActivityReactionChips.svelte";
  import Avatar from "#lib/ui/Avatar.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import { formatRating } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import { profilePath } from "@loomkeep/shared/rules";

  // One activity of the V2's feed: the sentence first, the rating in large,
  // then the cover.
  let {
    event,
    anonymous = false,
    compact = false,
  }: {
    event: ActivityEventDto;
    /** Without its author: on their own profile, every line is theirs. */
    anonymous?: boolean;
    /** In a home widget, narrower than the feed. */
    compact?: boolean;
  } = $props();

  const rating = $derived(activityRating(event));
  const square = $derived(
    event.domain !== "LISTS" && hasSquareCovers(event.domain),
  );
</script>

<ActivityReactable
  {event}
  barClass={!event.imageUrl
    ? undefined
    : anonymous || compact
      ? "right-[4.625rem]"
      : "right-[5.875rem]"}
  class="focus-within:bg-hover hover:bg-hover -mx-3 flex items-center gap-3 rounded-xl px-3 transition-colors duration-150 {compact
    ? 'py-2'
    : 'py-3 md:gap-4.5'}">
  {#snippet children(reactions)}
    {#if !anonymous}
      <a href={profilePath(event.actor.username)} class="shrink-0">
        <Avatar
          seed={event.actor.username}
          url={event.actor.avatarUrl}
          size={compact ? 38 : 44} />
      </a>
    {/if}

    <div class="min-w-0 flex-1">
      <p
        class="leading-snug wrap-anywhere {compact
          ? 'text-[0.96875rem]'
          : ''} {anonymous ? 'first-letter:uppercase' : ''}">
        {#if !anonymous}
          <a
            href={profilePath(event.actor.username)}
            class="font-bold underline-offset-4 hover:underline">
            {event.actor.displayName}
          </a>
        {/if}
        <span class="text-soft">{activityPhrase(event)}</span>
        {#if event.href}
          <a
            href={event.href}
            class="font-bold underline-offset-4 hover:underline">
            {event.title}
          </a>
        {:else}
          <span class="font-bold">{event.title}</span>
        {/if}
      </p>
      <RelativeTime iso={event.createdAt} class="text-dim text-sm" />
      <ActivityReactionChips {reactions} class="mt-2" />
    </div>

    {#if rating !== null}
      <span
        class="text-accent font-display shrink-0 text-[1.75rem] leading-none font-extrabold {compact
          ? ''
          : 'md:text-4xl'}">
        <span aria-hidden="true">{formatRating(rating)}</span>
        <span class="sr-only">{formatRating(rating)}/10</span>
      </span>
    {/if}

    {#if event.imageUrl}
      <!-- The title link above already names this target: the cover is a
           second, pointer-only way in. -->
      <svelte:element
        this={event.href ? "a" : "div"}
        href={event.href ?? undefined}
        aria-hidden={event.href ? "true" : undefined}
        tabindex={event.href ? -1 : undefined}
        class="shrink-0 {compact
          ? 'w-10.5'
          : anonymous
            ? 'w-11'
            : 'w-13 md:w-16'}">
        <Poster
          src={event.imageUrl}
          title={event.title}
          alt=""
          caption={false}
          containerClass="{square ? 'aspect-square' : 'aspect-2/3'} w-full"
          class="h-full w-full rounded-lg object-cover" />
      </svelte:element>
    {/if}
  {/snippet}
</ActivityReactable>

<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import { formatRating } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    activityPhrase,
    activityRating,
  } from "#lib/social/activity-phrase.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import ActivityReactable from "./ActivityReactable.svelte";
  import ActivityReactionChips from "./ActivityReactionChips.svelte";

  let { event }: { event: ActivityEventDto } = $props();

  const rating = $derived(activityRating(event));
</script>

<ActivityReactable {event} class="card flex items-center gap-3 p-3">
  {#snippet children(reactions)}
    <a href={profilePath(event.actor.username)} class="shrink-0">
      <Avatar
        seed={event.actor.username}
        url={event.actor.avatarUrl}
        size={36} />
    </a>

    <div class="min-w-0 flex-1">
      <p class="text-sm leading-snug wrap-anywhere">
        <a
          href={profilePath(event.actor.username)}
          class="font-semibold hover:underline">
          {event.actor.displayName}
        </a>
        <span class="text-dim">{activityPhrase(event)}</span>
        {#if event.href}
          <a href={event.href} class="hover:text-accent font-medium">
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

    {#if event.imageUrl}
      <!-- The title link above already names this target: the cover is a
         second, pointer-only way in. -->
      <svelte:element
        this={event.href ? "a" : "div"}
        href={event.href ?? undefined}
        aria-hidden={event.href ? "true" : undefined}
        tabindex={event.href ? -1 : undefined}
        class="shrink-0">
        <Poster
          src={event.imageUrl}
          title={event.title}
          alt=""
          caption={false}
          containerClass="h-14 w-10"
          class="h-14 w-10 rounded object-cover" />
      </svelte:element>
    {/if}
  {/snippet}
</ActivityReactable>

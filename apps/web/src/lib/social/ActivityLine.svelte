<script lang="ts">
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import { formatRating } from "#lib/ui/format.js";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import ActivityReactionChips from "./ActivityReactionChips.svelte";
  import { activityPhrase, activityRating } from "./activity-phrase.js";
  import type { ActivityReactionState } from "./activity-reactions.svelte.js";

  // Who did what to which work, their rating, when, and the reactions: the
  // middle of an activity, in the feed and on a profile.
  let {
    event,
    reactions,
    actorClass,
    titleClass,
  }: {
    event: ActivityEventDto;
    reactions: ActivityReactionState;
    actorClass: string;
    titleClass: string;
  } = $props();

  const rating = $derived(activityRating(event));
</script>

<div class="min-w-0 flex-1">
  <p class="text-sm leading-snug wrap-anywhere">
    <a href={profilePath(event.actor.username)} class={actorClass}>
      {event.actor.displayName}
    </a>
    <span class="text-dim">{activityPhrase(event)}</span>
    {#if event.href}
      <a href={event.href} class={titleClass}>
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

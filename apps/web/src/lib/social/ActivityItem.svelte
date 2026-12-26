<script lang="ts">
  import ActivityLine from "./ActivityLine.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import Poster from "#lib/work/Poster.svelte";
  import Avatar from "#lib/ui/Avatar.svelte";
  import ActivityReactable from "./ActivityReactable.svelte";

  let { event }: { event: ActivityEventDto } = $props();
</script>

<ActivityReactable
  {event}
  barClass={event.imageUrl ? "right-16" : undefined}
  class="card flex items-center gap-3 p-3">
  {#snippet children(reactions)}
    <a href={profilePath(event.actor.username)} class="shrink-0">
      <Avatar
        seed={event.actor.username}
        url={event.actor.avatarUrl}
        size={36} />
    </a>

    <ActivityLine
      {event}
      {reactions}
      actorClass="font-semibold hover:underline"
      titleClass="hover:text-accent font-medium" />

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

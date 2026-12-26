<script lang="ts">
  import { type ActivityEmote } from "@loomkeep/shared/catalog";
  import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
  import { doubletap } from "#lib/actions/doubletap.js";
  import { longpress } from "#lib/actions/longpress.js";
  import { reactToActivity, unreactToActivity } from "#lib/api/activity.js";
  import { openConversation } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { chat, chatDrafts } from "#lib/chat/chat.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { Snippet } from "svelte";
  import ActivityReactionBar from "./ActivityReactionBar.svelte";
  import ActivityReactionWheel from "./ActivityReactionWheel.svelte";
  import ActivityReactorsSheet from "./ActivityReactorsSheet.svelte";
  import { ActivityReactionState } from "./activity-reactions.svelte.js";

  let {
    event,
    class: className = "",
    barClass = "right-3",
    children,
  }: {
    event: ActivityEventDto;
    class?: string;
    /** V2: where the hover bar stops, clear of the cover. */
    barClass?: string;
    /** The card's content; the chips go where it renders `ActivityReactionChips`. */
    children: Snippet<[ActivityReactionState]>;
  } = $props();

  const queryClient = useQueryClient();
  let card: HTMLLIElement | undefined = $state();

  const reactMut = createApiMutation(() => ({
    mutate: ({
      eventId,
      emote,
    }: {
      eventId: string;
      emote: ActivityEmote | null;
    }) =>
      emote ? reactToActivity(eventId, emote) : unreactToActivity(eventId),
    invalidates: invalidate.all(
      invalidate.activityReactions(),
      invalidate.shown(keys.social.activityReactors(event.reactions.eventId)),
    ),
    onError: () => reactions.reset(),
    errorToast: true,
  }));

  const reactions = new ActivityReactionState(
    () => event,
    (eventId, emote) => reactMut.mutate({ eventId, emote }),
  );
  const current = $derived(reactions.current);
  const canReply = $derived(
    appConfig.chatEnabled && current.canReply && !!event.href,
  );

  // The work rides along as a link, which the conversation turns into its card.
  const replyMut = createApiMutation(() => ({
    mutate: () => openConversation(event.actor.username),
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        keys.chat.conversation(conversation.id),
        conversation,
      );
      if (!chatDrafts.get(conversation.id)) {
        chatDrafts.set(conversation.id, `${location.origin}${event.href} `);
      }
      chat.show(conversation.id);
    },
    errorToast: true,
  }));

  function reply() {
    reactions.wheelOpen = false;
    replyMut.mutate();
  }

  // Held on the chips, a press lists who reacted; anywhere else, it opens
  // the wheel.
  function pick(target: Element): HTMLElement | null {
    if (target.closest("[data-reaction-chips]")) {
      return current.counts.length > 0
        ? target.closest<HTMLElement>("[data-reaction-chips]")
        : null;
    }
    return current.canReact ? (card ?? null) : null;
  }

  function onLongPress(pressed: HTMLElement) {
    if (pressed === card) reactions.wheelOpen = true;
    else reactions.reactorsOpen = true;
  }
</script>

<li
  bind:this={card}
  class="group/activity relative {className}"
  use:longpress={{
    onLongPress,
    pick,
    enabled: layout.compact && (current.canReact || current.counts.length > 0),
  }}
  use:doubletap={{
    onDoubleTap: () => reactions.heart(),
    enabled: layout.compact && current.canReact,
  }}>
  {@render children(reactions)}

  {#if !layout.compact && current.canReact}
    <ActivityReactionBar
      {reactions}
      onreply={canReply ? reply : undefined}
      class={barClass} />
  {/if}

  {#key reactions.hearts}
    {#if reactions.hearts > 0}
      <span class="heart-burst" aria-hidden="true">❤️</span>
    {/if}
  {/key}

  {#if reactions.wheelOpen && card}
    <ActivityReactionWheel
      {reactions}
      anchor={card}
      onreply={canReply ? reply : undefined} />
  {/if}
  {#if reactions.reactorsOpen}
    <ActivityReactorsSheet
      eventId={current.eventId}
      counts={current.counts}
      onclose={() => (reactions.reactorsOpen = false)} />
  {/if}
</li>

<style>
  .heart-burst {
    position: absolute;
    left: 50%;
    top: 50%;
    font-size: 2.875rem;
    pointer-events: none;
    filter: drop-shadow(0 4px 10px rgb(0 0 0 / 0.25));
    opacity: 0;
    animation: heart-burst 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes heart-burst {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.4);
    }
    30% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1.15);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -60%) scale(1.3);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .heart-burst {
      animation: none;
    }
  }
</style>

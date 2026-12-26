<script lang="ts">
  import EmoteCount from "#lib/ui/EmoteCount.svelte";
  import type { Emote } from "@loomkeep/shared/enums";
  import { getActivityReactors } from "#lib/api/activity.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { fade } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { ActivityReactionState } from "./activity-reactions.svelte.js";

  let {
    reactions,
    class: className = "",
  }: { reactions: ActivityReactionState; class?: string } = $props();

  const NAMED = 3;
  const reduced = prefersReducedMotion();
  const current = $derived(reactions.current);

  // Names are fetched the first time a pointer comes near, not with the feed.
  let curious = $state(false);
  const reactors = createApiQuery(() => ({
    key: keys.social.activityReactors(current.eventId),
    fetch: () => getActivityReactors(current.eventId),
    enabled: curious && !layout.compact,
  }));

  function namesFor(emote: Emote): string {
    const names = (reactors.data ?? [])
      .filter((r) => r.emote === emote)
      .map((r) => r.user.displayName);
    if (names.length === 0) return "…";
    const shown = names.slice(0, NAMED).join(", ");
    return names.length > NAMED
      ? `${shown} ${m.activity_reactors_more({ count: formatNumber(names.length - NAMED) })}`
      : shown;
  }

  // Your own activity: a chip lists who reacted rather than reacting.
  function press(emote: Emote) {
    if (current.canReact) reactions.toggle(emote);
    else reactions.reactorsOpen = true;
  }
</script>

{#snippet chip(emote: Emote, count: number)}
  <button
    type="button"
    class="v2:h-7 v2:rounded-[9px] v2:border-transparent v2:px-2.5 v2:text-sm v2:font-semibold flex h-[22px] items-center gap-[3px] rounded-full border px-[7px] text-xs transition-[background-color,translate] duration-150 hover:-translate-y-px motion-reduce:transition-none
      {current.mine === emote
      ? 'bg-accent/15 text-accent border-transparent font-bold'
      : 'v2:bg-surface-2 border-border text-fg'}"
    aria-pressed={current.canReact ? current.mine === emote : undefined}
    onclick={() => press(emote)}>
    <EmoteCount
      glyph={EMOTE_GLYPHS[emote]}
      {count}
      mine={current.mine === emote} />
  </button>
{/snippet}

{#if current.counts.length > 0}
  <div
    class="v2:gap-1.5 flex flex-wrap gap-1 {className}"
    data-reaction-chips
    role="group"
    aria-label={m.activity_reactors_title()}
    onpointerenter={() => (curious = true)}
    onfocusin={() => (curious = true)}
    transition:fade={{ duration: reduced ? 0 : 150 }}>
    {#each current.counts as { emote, count } (emote)}
      {#if layout.compact}
        {@render chip(emote, count)}
      {:else}
        <Tooltip text={namesFor(emote)}>
          {@render chip(emote, count)}
        </Tooltip>
      {/if}
    {/each}
  </div>
{/if}

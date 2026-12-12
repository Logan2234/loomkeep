<script lang="ts">
  import { getMemberSuggestions } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import MemberSuggestionCard from "./MemberSuggestionCard.svelte";

  const SHOWN = 6;

  const reduced = prefersReducedMotion();
  const suggestions = createApiQuery(() => ({
    key: keys.social.memberSuggestions(),
    fetch: getMemberSuggestions,
  }));
  const members = $derived(
    suggestions.data?.friendsOfFriends.slice(0, SHOWN) ?? [],
  );
</script>

{#if members.length > 0}
  <section class="my-2" in:fade={{ duration: reduced ? 0 : 160 }}>
    <h2 class="text-dim mb-2 px-1 text-sm font-semibold">
      {m.members_you_may_know()}
    </h2>
    <ul class="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
      {#each members as member (member.id)}
        <li class="w-32 shrink-0 snap-start">
          <MemberSuggestionCard {member} />
        </li>
      {/each}
    </ul>
  </section>
{/if}

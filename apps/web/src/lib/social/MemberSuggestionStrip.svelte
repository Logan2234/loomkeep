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
  <section class="my-2 mt-0 mb-8" in:fade={{ duration: reduced ? 0 : 160 }}>
    <h2 class="text-fg mb-3 px-0 text-xl font-bold">
      {m.members_you_may_know()}
    </h2>
    <ul
      class="no-scrollbar -mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 max-lg:scroll-px-5">
      {#each members as member (member.id)}
        <li class="w-38 shrink-0 snap-start">
          <MemberSuggestionCard {member} />
        </li>
      {/each}
    </ul>
  </section>
{/if}

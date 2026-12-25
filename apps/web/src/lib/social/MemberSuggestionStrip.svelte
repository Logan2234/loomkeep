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
  <section
    class="v2:mt-0 v2:mb-8 my-2"
    in:fade={{ duration: reduced ? 0 : 160 }}>
    <h2
      class="text-dim v2:text-fg v2:mb-3 v2:px-0 v2:text-xl v2:font-bold mb-2 px-1 text-sm font-semibold">
      {m.members_you_may_know()}
    </h2>
    <ul
      class="no-scrollbar v2:-mx-5 v2:px-5 v2:gap-2.5 -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
      {#each members as member (member.id)}
        <li class="v2:w-38 w-32 shrink-0 snap-start">
          <MemberSuggestionCard {member} />
        </li>
      {/each}
    </ul>
  </section>
{/if}

<script lang="ts">
  import { getMemberSuggestions } from "#lib/api/client.js";
  import type { MemberDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import MemberRow from "./MemberRow.svelte";
  import MemberShortcuts from "./MemberShortcuts.svelte";
  import { createMemberSearch } from "./member-search.svelte.js";

  let { query }: { query: string } = $props();

  const reduced = prefersReducedMotion();
  const search = createMemberSearch(() => query);
  const suggestions = createApiQuery(() => ({
    key: keys.social.memberSuggestions(),
    fetch: getMemberSuggestions,
    enabled: search.typed === null,
  }));
</script>

{#snippet block(title: string, members: MemberDto[], followedSince = false)}
  <section in:fade={{ duration: reduced ? 0 : 160 }}>
    <h2
      class="text-dim v2:text-fg v2:font-display v2:px-0 v2:text-xl v2:font-bold mb-1.5 px-1 text-sm font-semibold">
      {title}
    </h2>
    <ul
      class="bg-surface v2:grid v2:grid-cols-[minmax(0,1fr)] v2:gap-x-12 v2:rounded-none v2:bg-transparent v2:p-0 v2:md:grid-cols-[repeat(2,minmax(0,1fr))] rounded-2xl p-1">
      {#each members as member (member.id)}
        <li>
          <MemberRow {member} showFollowedSince={followedSince} />
        </li>
      {/each}
    </ul>
  </section>
{/snippet}

<div class="v2:gap-9 flex flex-col gap-6">
  {#if search.typed === null}
    <MemberShortcuts />
    {#if suggestions.data}
      {@const { friendsOfFriends, followers } = suggestions.data}
      {#if friendsOfFriends.length > 0}
        {@render block(m.members_friends_of_friends(), friendsOfFriends)}
      {/if}
      {#if followers.length > 0}
        {@render block(m.members_follow_you(), followers, true)}
      {/if}
      {#if friendsOfFriends.length === 0 && followers.length === 0}
        <p class="text-dim px-1 text-sm">{m.members_no_suggestions()}</p>
      {/if}
    {/if}
  {:else if search.members && search.members.length > 0}
    {@render block(m.members_title(), search.members)}
  {:else if search.members}
    <p
      class="text-dim pt-2 text-center text-sm"
      in:fade={{ duration: reduced ? 0 : 160 }}>
      {m.members_no_match()}
    </p>
    <MemberShortcuts />
  {/if}
</div>

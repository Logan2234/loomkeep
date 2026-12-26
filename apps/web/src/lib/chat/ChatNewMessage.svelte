<script lang="ts">
  import { debouncedValue } from "#lib/ui/debounced-value.svelte.js";
  import { getChatFriends, openConversation } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { createMemberSearch } from "#lib/social/member-search.svelte.js";
  import MemberRow from "#lib/social/MemberRow.svelte";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import ChatSearchField from "./ChatSearchField.svelte";
  import { useQueryClient } from "@tanstack/svelte-query";

  let {
    mode,
    onopen,
    onclose,
    onback,
  }: {
    mode: "panel" | "full" | "sheet";
    onopen: (conversationId: string) => void;
    onclose?: () => void;
    onback?: () => void;
  } = $props();

  // The full-screen page keeps its list beside.
  const returns = $derived(mode !== "full" && !!onback);
  const queryClient = useQueryClient();
  let search = $state("");
  const searched = debouncedValue(() => search.trim(), 250, "");
  const query = $derived(searched.current);

  const friendsQuery = createApiQuery(() => ({
    key: keys.chat.friends(query),
    fetch: () => getChatFriends(query),
    keepPreviousData: true,
  }));

  // Writing takes a friend; the other members found are a follow away from
  // becoming one (SOC-01). An admin's search already finds everyone.
  const members = createMemberSearch(
    () => query,
    () => appConfig.socialEnabled && !auth.isAdmin,
  );
  const others = $derived.by(() => {
    if (auth.isAdmin || !members.members) return [];
    const friendIds = new Set((friendsQuery.data ?? []).map((f) => f.id));
    return members.members.filter((member) => !friendIds.has(member.id));
  });

  const openMut = createApiMutation(() => ({
    mutate: (username: string) => openConversation(username),
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        keys.chat.conversation(conversation.id),
        conversation,
      );
      onopen(conversation.id);
    },
    errorToast: true,
  }));
</script>

<header
  class="border-border v2:border-b-0 v2:py-3.5 flex shrink-0 items-center gap-2 border-b py-2.5 pr-2.5
    {returns ? 'pl-1' : 'pl-4'}">
  {#if returns}
    <button
      type="button"
      class="btn-icon {mode === 'sheet' ? 'h-11 w-11' : 'h-9 w-9'}"
      aria-label={m.common_back()}
      onclick={onback}>
      <Icon name="chevron-left" class="h-5 w-5" />
    </button>
  {/if}
  <h2
    class="v2:font-display v2:text-xl v2:font-bold min-w-0 flex-1 truncate font-semibold">
    {m.chat_new_message()}
  </h2>
  {#if mode === "panel"}
    <button
      type="button"
      class="btn-icon"
      aria-label={m.common_close()}
      onclick={onclose}>
      <Icon name="x" class="h-4.5 w-4.5" />
    </button>
  {/if}
</header>

<div class="px-4 pt-3 pb-1">
  <ChatSearchField bind:value={search} height="v2:h-11.5 h-10" />
  <p class="text-dim mt-2 text-xs">
    {auth.isAdmin ? m.chat_friends_only_admin() : m.chat_friends_only()}
  </p>
</div>

<div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
  {#if others.length > 0 && (friendsQuery.data ?? []).length > 0}
    <h3 class="text-dim px-3 pt-2 pb-1 text-xs font-semibold">
      {m.members_your_friends()}
    </h3>
  {/if}
  <ul>
    {#each friendsQuery.data ?? [] as friend (friend.id)}
      <li>
        <button
          type="button"
          class="hover:bg-surface-2 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150"
          disabled={openMut.loading}
          onclick={() => openMut.mutate(friend.username)}>
          <Avatar seed={friend.username} url={friend.avatarUrl} size={40} />
          <span class="min-w-0">
            <span class="block truncate font-semibold">
              {friend.displayName}
            </span>
            <span class="text-dim block truncate text-xs">
              @{friend.username}
            </span>
          </span>
        </button>
      </li>
    {:else}
      {#if !friendsQuery.loading && others.length === 0}
        <li class="text-dim px-3 py-6 text-center text-sm">
          {query ? m.common_no_results() : m.chat_no_friends()}
        </li>
      {/if}
    {/each}
  </ul>
  {#if others.length > 0}
    <h3 class="text-dim px-3 pt-4 pb-1 text-xs font-semibold">
      {m.members_others()}
    </h3>
    <ul>
      {#each others as member (member.id)}
        <li><MemberRow {member} /></li>
      {/each}
    </ul>
  {/if}
</div>

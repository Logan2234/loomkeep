<script lang="ts">
  import type { UserSummaryDto } from "#lib/api/generated/contracts.js";
  import {
    addListMember,
    getListMemberCandidates,
    getListMembers,
    removeListMember,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import {
    DATE_MEDIUM_OPTIONS,
    compareText,
    formatDate,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";

  // Only the owner opens it, and only friends may edit a list.
  let {
    listId,
    owner,
    onClose,
  }: { listId: string; owner: UserSummaryDto; onClose: () => void } = $props();

  let search = $state("");

  const membersQuery = createApiQuery(() => ({
    key: keys.lists.members(listId),
    fetch: () => getListMembers(listId),
  }));
  const candidatesQuery = createApiQuery(() => ({
    key: keys.lists.memberCandidates(listId),
    fetch: () => getListMemberCandidates(listId),
  }));
  const since = $derived(
    new Map(
      (membersQuery.data ?? []).map((member) => [
        member.user.id,
        member.createdAt,
      ]),
    ),
  );

  // Who could already edit comes first, as the window opened: a row pressed
  // stays where it is, one press away from being put back.
  let editorsAtFirst: Set<string> | null = null;
  const friends = $derived.by(() => {
    if (!membersQuery.data || !candidatesQuery.data) return [];
    editorsAtFirst ??= new Set(since.keys());
    const first = editorsAtFirst;
    const people = new Map(
      [
        ...membersQuery.data.map((member) => member.user),
        ...candidatesQuery.data,
      ].map((friend) => [friend.id, friend]),
    );
    return [...people.values()].sort(
      (a, b) =>
        Number(first.has(b.id)) - Number(first.has(a.id)) ||
        compareText(a.displayName, b.displayName),
    );
  });
  const found = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return friends.filter((friend) =>
      `${friend.displayName} ${friend.username}`.toLowerCase().includes(q),
    );
  });

  // Pressed, and not in the refetched list yet.
  const added = new SvelteSet<string>();
  /** What takes each removal back, null once it is sent. */
  const removals = new SvelteMap<string, (() => void) | null>();

  // The list page underneath shows whether the list has editors (its mute
  // toggle and the per-item authors), so it refetches too.
  const addMut = createApiMutation(() => ({
    mutate: (friend: UserSummaryDto) =>
      addListMember(listId, { username: friend.username }),
    invalidates: invalidate.listMembers(listId),
    onError: (_err: unknown, friend: UserSummaryDto) => added.delete(friend.id),
    errorToast: true,
  }));
  const removeMut = createApiMutation(() => ({
    mutate: (friend: UserSummaryDto) => removeListMember(listId, friend.id),
    invalidates: invalidate.listMembers(listId),
    onError: (_err: unknown, friend: UserSummaryDto) =>
      removals.delete(friend.id),
    errorToast: true,
  }));

  const canEdit = ({ id }: UserSummaryDto) =>
    since.has(id) ? !removals.has(id) : added.has(id);

  function toggle(friend: UserSummaryDto) {
    const { id, displayName: name } = friend;
    if (!since.has(id)) {
      if (added.has(id)) return;
      removals.delete(id);
      added.add(id);
      addMut.mutate(friend);
      return;
    }
    added.delete(id);
    if (removals.has(id)) {
      const takeBack = removals.get(id);
      if (!takeBack) return;
      takeBack();
      removals.delete(id);
      return;
    }
    const removal = deferUndoable({
      message: m.list_editors_removed_toast({ name }),
      hide: () => removals.set(id, null),
      restore: () => removals.delete(id),
      commit: () => {
        removals.set(id, null);
        removeMut.mutate(friend);
      },
    });
    removals.set(id, removal.cancel);
  }

  const loading = $derived(membersQuery.loading || candidatesQuery.loading);
  const error = $derived(membersQuery.error ?? candidatesQuery.error);
</script>

<Modal
  title={m.list_editors_title()}
  description={m.list_editors_hint()}
  onclose={onClose}>
  {#if error}
    <p class="text-danger text-sm">{error}</p>
  {:else if loading}
    <div class="space-y-4">
      {#each { length: 3 } as _, i (i)}
        <div class="flex items-center gap-3">
          <div class="skeleton h-10 w-10 rounded-xl"></div>
          <div class="skeleton h-4 w-36 rounded"></div>
        </div>
      {/each}
    </div>
  {:else}
    {#if friends.length > 0}
      <div class="relative mb-2">
        <Icon
          name="search"
          class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
        <input
          type="search"
          class="input bg-hover border-transparent pl-9"
          enterkeyhint="search"
          aria-label={m.list_members_search()}
          placeholder={m.list_members_search()}
          bind:value={search} />
      </div>
    {/if}
    <ul class="-mx-2 flex flex-col">
      {#if !search.trim()}
        <li class="flex items-center gap-3 p-2">
          <Avatar seed={owner.username} url={owner.avatarUrl} size={40} />
          <span class="min-w-0">
            <span class="block truncate font-semibold">
              {owner.displayName}
            </span>
            <span class="text-soft block text-sm">
              {m.list_editors_owner()}
            </span>
          </span>
        </li>
      {/if}
      {#each found as friend (friend.id)}
        {@const picked = canEdit(friend)}
        {@const joined = since.get(friend.id)}
        <li>
          <button
            type="button"
            aria-pressed={picked}
            class="hover:bg-hover flex w-full items-center gap-3 rounded-xl p-2 text-left transition-[background-color,scale] duration-150 active:scale-99"
            onclick={() => toggle(friend)}>
            <Avatar seed={friend.username} url={friend.avatarUrl} size={40} />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">
                {friend.displayName}
              </span>
              <span class="text-soft block truncate text-sm">
                {picked && joined
                  ? m.list_editors_since({
                      date: formatDate(joined, DATE_MEDIUM_OPTIONS),
                    })
                  : picked
                    ? m.list_editors_can_edit()
                    : `@${friend.username}`}
              </span>
            </span>
            <span
              class="grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors duration-200 {picked
                ? 'bg-accent border-accent text-btn-fg'
                : 'border-(--field) text-transparent'}">
              <Icon
                name="check"
                class="h-4 w-4 transition-[scale,opacity] duration-200 motion-reduce:transition-none {picked
                  ? ''
                  : 'scale-50 opacity-0'}" />
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if found.length === 0}
      <p class="text-soft mt-2">
        {friends.length > 0
          ? m.list_members_no_match()
          : m.list_members_no_friends()}
      </p>
    {/if}
  {/if}
</Modal>

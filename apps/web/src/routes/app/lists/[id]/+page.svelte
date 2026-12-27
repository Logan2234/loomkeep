<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type { ListDto, ListItemDto } from "#lib/api/generated/contracts.js";
  import {
    LIST_KIND_LABEL,
    LIST_VISIBILITY_LABEL,
  } from "#lib/constants/list-labels.js";

  import { page } from "$app/state";
  import { longpress } from "#lib/actions/longpress.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import {
    ApiError,
    deleteList,
    getList,
    getMyList,
    setListMuted,
    removeListItem,
    removeListMember,
    reorderListItems,
    reportList,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import PageError from "#lib/ui/PageError.svelte";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ListAddWorkButton from "#lib/lists/ListAddWorkButton.svelte";
  import ListFormModal from "#lib/lists/ListFormModal.svelte";
  import ListEditorsModal from "#lib/lists/ListEditorsModal.svelte";
  import ListMembersModal from "#lib/lists/ListMembersModal.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import ReportModal from "#lib/reports/ReportModal.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import {
    isDomainEnabled,
    targetDomain,
  } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinRealtimeRoom, onRealtimeEvent } from "#lib/realtime/socket.js";
  import { RealtimeCommand } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import StageSkeleton from "#lib/work/stage/StageSkeleton.svelte";
  import ListStage from "./components/ListStage.svelte";
  import ListWorks from "./components/ListWorks.svelte";
  import ListItemNoteModal from "./components/ListItemNoteModal.svelte";
  import ArrFeedModal from "#lib/ee/arr/ArrFeedModal.svelte";
  import { arrDomains, arrToolNames } from "#lib/ee/arr/arr-tools.js";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import { dndzone } from "svelte-dnd-action";
  import { SvelteSet } from "svelte/reactivity";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { removedListIds } from "#lib/lists/removed-lists.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { goto } from "$app/navigation";

  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.lists.detail(id));
  const queryClient = useQueryClient();

  // Pushed live by EventsGateway (see ListService's update/addItem/removeItem/
  // reorder/addMember/removeMember) — the server only lets an owner or editor
  // actually join the room, so a plain viewer's join is a silent no-op. This
  // is what turns a concurrent editor's reorder from "you find out via a 409
  // the next time you try to save" into "the list just updates under you".
  $effect(() => {
    if (!id) return;
    const leave = joinRealtimeRoom(
      RealtimeCommand.JOIN_LIST,
      RealtimeCommand.LEAVE_LIST,
      id,
    );
    const off = onRealtimeEvent("list-updated", () => {
      void queryClient.invalidateQueries({ queryKey: keys.lists.detail(id) });
    });
    return () => {
      off();
      leave();
    };
  });

  let editing = $state(false);
  let managingMembers = $state(false);
  let conflictNotice = $state(false);
  // A phone reads the list: long-pressing a work opens what the pencil, the
  // bin and the grip do on desktop.
  let actionsItemId = $state<string | null>(null);
  let arranging = $state(false);
  const LONG_PRESS_HINT_KEY = "lk-list-longpress-seen";
  let longPressKnown = $state(readLongPressKnown());

  function readLongPressKnown(): boolean {
    try {
      return localStorage.getItem(LONG_PRESS_HINT_KEY) === "1";
    } catch {
      return false;
    }
  }

  function openItemActions(itemId: string) {
    actionsItemId = itemId;
    longPressKnown = true;
    try {
      localStorage.setItem(LONG_PRESS_HINT_KEY, "1");
    } catch {
      // Only a hint shown again next time.
    }
  }

  // Set only when getMyList's 403/404 fallback (getList, for a shared/public
  // list the viewer doesn't own) also fails — the query's own resolved error
  // otherwise covers every other failure.
  let notFoundAfterFallback = $state(false);

  const listQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: async () => {
      try {
        return await getMyList(id);
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.status === 403 || err.status === 404)
        ) {
          try {
            return await getList(id);
          } catch {
            notFoundAfterFallback = true;
            throw err;
          }
        }
        throw err;
      }
    },
    enabled: !!id,
  }));
  $effect(() => {
    if (listQuery.data) notFoundAfterFallback = false;
  });
  const list = $derived(listQuery.data);
  const loading = $derived(listQuery.loading);
  const error = $derived(
    notFoundAfterFallback ? m.list_unavailable() : listQuery.error,
  );

  const role = $derived(list?.viewerRole ?? "VIEWER");
  const canEditList = $derived(role !== "VIEWER");
  const isOwner = $derived(role === "OWNER");
  const eeLock = useEeLock();
  let sendingToArr = $state(false);
  const isModerator = $derived(role === "MODERATOR");
  // Moderation removes what a list shouldn't hold; it never adds to it.
  const canAdd = $derived(role === "OWNER" || role === "EDITOR");
  const inList = $derived(
    new Set(
      (list?.items ?? []).flatMap((item) =>
        item.target?.href ? [item.target.href] : [],
      ),
    ),
  );

  let reporting = $state(false);
  const reportMut = createApiMutation(() => ({
    mutate: (report: Parameters<typeof reportList>[1]) =>
      reportList(list!.id, report),
    successToast: m.list_reported(),
    errorToast: true,
    onSuccess: () => (reporting = false),
  }));

  // Removed items stay hidden, not deleted, while their undo toast shows.
  const removedItemIds = new SvelteSet<string>();
  // Local, reorderable copy of the items — svelte-dnd-action mutates this
  // directly during a drag; resets to the query's own items whenever those
  // change underneath (a refetch, a reorder-conflict reload, …).
  let dragItems: ListItemDto[] = $derived(
    (list?.items ?? []).filter((item) => !removedItemIds.has(item.id)),
  );

  const actionsItem = $derived(
    dragItems.find((i) => i.id === actionsItemId) ?? null,
  );

  // Writing why an item is here is adding to the list — not moderation's job.
  let notingItemId = $state<string | null>(null);
  const notingItem = $derived(
    dragItems.find((i) => i.id === notingItemId) ?? null,
  );

  function handleNoteSaved(saved: ListItemDto) {
    if (list)
      patchList({
        items: list.items.map((item) =>
          item.id === saved.id ? { ...item, note: saved.note } : item,
        ),
      });
  }

  function patchList(patch: Partial<NonNullable<typeof list>>) {
    queryClient.setQueryData(detailKey, (old: typeof list) =>
      old ? { ...old, ...patch } : old,
    );
  }

  function handleSaved(updated: ListDto) {
    patchList(updated);
  }

  // Back to the lists at once; the call goes out when the toast leaves.
  function dropList(message: string, commit: (listId: string) => void) {
    if (!list) return;
    const listId = list.id;
    deferUndoable({
      message,
      hide: () => {
        removedListIds.add(listId);
        void goto("/app/lists");
      },
      restore: () => removedListIds.delete(listId),
      commit: () => commit(listId),
    });
  }

  const deleteMut = createApiMutation(() => ({
    mutate: (listId: string) => deleteList(listId),
    onError: (_err: unknown, listId: string) => removedListIds.delete(listId),
    invalidates: invalidate.lists(),
    errorToast: true,
  }));

  const leaveMut = createApiMutation(() => ({
    mutate: (listId: string) => removeListMember(listId, auth.user!.id),
    onError: (_err: unknown, listId: string) => removedListIds.delete(listId),
    invalidates: invalidate.lists(),
    errorToast: true,
  }));

  const muteMut = createApiMutation(() => ({
    mutate: (muted: boolean) => setListMuted(list!.id, muted),
    onSuccess: (_: void, muted: boolean) =>
      patchList({ notificationsMuted: muted }),
  }));

  function leaveList() {
    if (!auth.user) return;
    dropList(m.list_left_toast(), (listId) => leaveMut.mutate(listId));
  }

  const removeMut = createApiMutation(() => ({
    mutate: (itemId: string) => removeListItem(id, itemId),
    onSuccess: (_: void, itemId: string) => {
      if (list)
        patchList({ items: list.items.filter((item) => item.id !== itemId) });
      // A removal moves the list's updatedAt, the reorder's optimistic lock:
      // without the fresh one, the next drag would be refused as stale.
      void queryClient.invalidateQueries({ queryKey: detailKey });
    },
    onError: (_err: unknown, itemId: string) => removedItemIds.delete(itemId),
    errorToast: true,
  }));

  function removeItem(itemId: string) {
    if (!list) return;
    deferUndoable({
      message: m.list_item_removed_toast(),
      hide: () => removedItemIds.add(itemId),
      restore: () => removedItemIds.delete(itemId),
      commit: () => removeMut.mutate(itemId),
    });
  }

  function handleDndConsider(e: CustomEvent<{ items: ListItemDto[] }>) {
    dragItems = e.detail.items;
  }

  const reorderMut = createApiMutation(() => ({
    mutate: ({
      listId,
      orderedItemIds,
      expectedUpdatedAt,
    }: {
      listId: string;
      orderedItemIds: string[];
      expectedUpdatedAt: string;
    }) => reorderListItems(listId, orderedItemIds, expectedUpdatedAt),
    onSuccess: () => {
      void queryClient.refetchQueries({ queryKey: detailKey });
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) conflictNotice = true;
      void queryClient.refetchQueries({ queryKey: detailKey });
    },
    errorToast: true,
  }));
  const reordering = $derived(reorderMut.loading);

  function handleDndFinalize(e: CustomEvent<{ items: ListItemDto[] }>) {
    dragItems = e.detail.items;
    if (!list || reordering) return;
    const listId = list.id;
    const expectedUpdatedAt = list.updatedAt;
    conflictNotice = false;
    // The reorder names every item: those whose removal can still be undone
    // go last, where "Undo" brings them back.
    const ordered = [
      ...dragItems,
      ...list.items.filter((item) => removedItemIds.has(item.id)),
    ];
    patchList({ items: ordered });
    reorderMut.mutate({
      listId,
      orderedItemIds: ordered.map((item) => item.id),
      expectedUpdatedAt,
    });
  }

  const v2 = isUiV2();
  const canSendToArr = $derived(
    isOwner && !eeLock.locked && (arrDomains().media || arrDomains().music),
  );
  const stageMenu = $derived([
    ...(canSendToArr
      ? [
          {
            label: m.settings_arr_send({ tools: arrToolNames("disjunction") }),
            icon: "download" as const,
            onSelect: () => (sendingToArr = true),
          },
        ]
      : []),
    ...(role === "EDITOR"
      ? [
          {
            label: m.list_leave(),
            icon: "logout" as const,
            danger: true,
            onSelect: leaveList,
          },
        ]
      : []),
    ...(role === "VIEWER" && appConfig.socialEnabled
      ? [
          {
            label: m.common_report(),
            icon: "flag" as const,
            danger: true,
            onSelect: () => (reporting = true),
          },
        ]
      : []),
  ]);

  // A work of a domain the viewer can't open stays listed — it's still part
  // of the list — but with a warning instead of a link to its page.
  function itemHref(item: ListItemDto): string | null {
    if (!isDomainEnabled(targetDomain(item.targetType))) return null;
    return item.target?.href ?? null;
  }
</script>

<svelte:head>
  <title
    >{list
      ? `${list.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

<!-- Who added the item: only on a list shared with editors, and only its
     collaborators ever receive `addedBy`. -->
{#snippet addedByMark(item: ListItemDto, size: number, cls = "")}
  {#if list?.collaborative && item.addedBy !== undefined}
    {@const label = item.addedBy
      ? m.list_added_by({ name: item.addedBy.displayName })
      : m.list_added_by_former_member()}
    <span
      class="flex shrink-0 rounded-full {cls}"
      title={label}
      aria-label={label}
      role="img">
      {#if item.addedBy}
        <Avatar
          seed={item.addedBy.username}
          url={item.addedBy.avatarUrl}
          {size} />
      {:else}
        <span
          class="bg-surface-2 text-dim grid place-items-center rounded-full"
          style:width="{size}px"
          style:height="{size}px">
          <Icon name="user" class="h-3/5 w-3/5" />
        </span>
      {/if}
    </span>
  {/if}
{/snippet}

{#snippet gridItem(item: ListItemDto)}
  {@const domain = targetDomain(item.targetType)}
  {@const off = !isDomainEnabled(domain)}
  {@const href = itemHref(item)}
  <svelte:element this={href ? "a" : "div"} href={href ?? undefined}>
    <div
      class="card overflow-hidden transition-[border-color,opacity] {off
        ? 'opacity-70'
        : 'group-hover:border-accent'}">
      <Poster
        src={item.target?.imageUrl ?? null}
        title={item.target?.title ?? "?"}
        alt="" />
    </div>
    {@render addedByMark(item, 24, "ring-bg absolute top-2 left-2 ring-2")}
    <p class="mt-1.5 flex items-center gap-1 text-sm font-semibold">
      <span class="min-w-0 {layout.compact ? '' : 'truncate'}">
        {item.target?.title ?? m.common_work()}
      </span>
      {#if off}
        <DomainOffMark {domain} class="-my-1.5 shrink-0" />
      {/if}
    </p>
    {#if item.note}
      <p class="text-dim mt-0.5 line-clamp-2 text-xs">{item.note}</p>
    {/if}
  </svelte:element>
  {#if !layout.compact}
    {#if canAdd}
      <button
        class="bg-bg/80 text-dim hover:bg-surface-2 hover:text-fg absolute top-2 right-11 grid h-8 w-8 place-items-center rounded-md opacity-0 backdrop-blur transition-all group-hover:opacity-100 group-hover:shadow-md focus-visible:opacity-100"
        aria-label={item.note
          ? m.list_item_note_edit()
          : m.list_item_note_add()}
        title={item.note ? m.list_item_note_edit() : m.list_item_note_add()}
        onclick={() => (notingItemId = item.id)}>
        <Icon name="edit" class="h-4 w-4" />
      </button>
    {/if}
    {#if canEditList}
      <button
        class="bg-bg/80 text-dim hover:bg-danger absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-md opacity-0 backdrop-blur transition-all group-hover:opacity-100 group-hover:shadow-md hover:text-white"
        aria-label={m.list_item_remove()}
        title={m.list_item_remove()}
        onclick={() => removeItem(item.id)}>
        <Icon name="trash" class="h-4 w-4" />
      </button>
    {/if}
  {/if}
{/snippet}

{#snippet moderationNotice(cls: string)}
  <Banner variant="info" class={cls}>
    {m.list_moderating()}
    <a href="/app/admin/reports" class="link-accent">
      {m.list_moderating_back()}
    </a>
  </Banner>
{/snippet}

<!-- Holding a finger on a work isn't guessed: said until it was done once. -->
{#snippet longPressHint()}
  {#if layout.compact && canEditList && dragItems.length > 0 && !longPressKnown}
    <p class="text-dim mt-6 text-xs">{m.list_item_longpress_hint()}</p>
  {/if}
{/snippet}

{#snippet emptyList()}
  <EmptyState
    class="mt-6"
    art="list"
    title={canEditList ? m.list_empty_title() : m.list_empty()}>
    {#if canEditList}
      <p class="text-sm">{m.list_empty_hint()}</p>
    {/if}
  </EmptyState>
{/snippet}

{#snippet arrangeBar()}
  {#if arranging}
    <div
      class="card bg-surface sticky top-2 z-10 mt-6 flex items-center justify-between gap-3 p-3">
      <p class="text-dim text-sm">{m.list_item_arrange_hint()}</p>
      <button
        type="button"
        class="btn btn-primary btn-sm shrink-0"
        onclick={() => (arranging = false)}>
        {m.list_item_arrange_done()}
      </button>
    </div>
  {/if}
{/snippet}

{#if conflictNotice}
  <div class="mx-auto max-w-3xl px-4 pt-6 md:pt-8">
    <Banner variant="error">{m.list_reorder_conflict()}</Banner>
  </div>
{/if}

{#if error}
  <PageError
    message={error}
    icon="list"
    title={m.list_error_title()}
    backHref="/app/lists"
    backLabel={m.lists_title()} />
{:else if loading && v2}
  <StageSkeleton backHref="/app/lists" backLabel={m.lists_title()} portrait />
{:else if loading}
  <div class="mx-auto max-w-3xl px-4 py-6 md:py-8">
    <div class="skeleton h-8 w-48 rounded"></div>
    <div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {#each Array(4) as _, i (i)}
        <div class="skeleton aspect-2/3 w-full rounded-xl"></div>
      {/each}
    </div>
  </div>
{:else if list && v2}
  <ListStage
    {list}
    covers={dragItems.map((item) => item.target?.imageUrl ?? null)}
    {inList}
    muting={muteMut.loading}
    onMembers={isOwner && appConfig.socialEnabled
      ? () => (managingMembers = true)
      : undefined}
    onMute={canAdd && list.collaborative && appConfig.socialEnabled
      ? () => muteMut.mutate(!list.notificationsMuted)
      : undefined}
    onEdit={canEditList ? () => (editing = true) : undefined}
    menu={stageMenu} />
  <div class="mx-auto max-w-6xl px-5 pb-14 md:px-8">
    {#if isModerator}{@render moderationNotice("mt-7")}{/if}
    {@render longPressHint()}
    {#if dragItems.length === 0}
      {@render emptyList()}
    {:else}
      {#if list.kind === "RANKED"}{@render arrangeBar()}{/if}
      <ListWorks
        items={dragItems}
        kind={list.kind}
        canEdit={canEditList}
        canNote={canAdd}
        {arranging}
        {reordering}
        {itemHref}
        {addedByMark}
        onconsider={handleDndConsider}
        onfinalize={handleDndFinalize}
        onNote={(itemId) => (notingItemId = itemId)}
        onRemove={removeItem}
        onActions={openItemActions} />
    {/if}
  </div>
{:else if list}
  <div class="mx-auto max-w-3xl px-4 py-6 md:py-8">
    {#if isModerator}{@render moderationNotice("mb-5")}{/if}
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        <div class="flex items-start gap-2 text-3xl">
          <a
            href="/app/lists"
            class="text-dim hover:text-fg -ml-1 flex h-lh shrink-0 items-center transition-all hover:-translate-x-0.5 hover:scale-105 active:scale-90"
            aria-label={m.common_back()}>
            <Icon name="chevron-left" class="h-6 w-6" />
          </a>
          <h1 class="font-display min-w-0 font-extrabold tracking-tight">
            {list.title}
          </h1>
        </div>
        <p class="text-dim mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          <span class="timecode uppercase">{LIST_KIND_LABEL[list.kind]}</span>
          {#if appConfig.socialEnabled}
            <span aria-hidden="true">·</span>
            <span>{LIST_VISIBILITY_LABEL[list.visibility]}</span>
          {/if}
          {#if role !== "OWNER"}
            <span aria-hidden="true">·</span>
            <a
              href={profilePath(list.author.username)}
              class="hover:text-fg inline-flex items-center gap-1.5">
              <Avatar
                seed={list.author.username}
                url={list.author.avatarUrl}
                size={18} />
              {role === "EDITOR"
                ? m.list_owned_by_editor({ name: list.author.displayName })
                : list.author.displayName}
            </a>
          {/if}
        </p>
        {#if list.description}
          <p class="mt-3 max-w-xl">{list.description}</p>
        {/if}
      </div>
      <div class="flex flex-wrap gap-2">
        {#if canAdd}
          <ListAddWorkButton listId={list.id} title={list.title} {inList} />
        {/if}
        {#if isOwner && appConfig.socialEnabled}
          <button
            class="btn btn-ghost"
            onclick={() => (managingMembers = true)}>
            {m.list_members_title()}
          </button>
        {/if}
        {#if (role === "OWNER" || role === "EDITOR") && list.collaborative && appConfig.socialEnabled}
          {@const label = list.notificationsMuted
            ? m.list_unmute()
            : m.list_mute()}
          <button
            class="btn btn-ghost px-3"
            aria-label={label}
            aria-pressed={list.notificationsMuted}
            title={label}
            disabled={muteMut.loading}
            onclick={() => muteMut.mutate(!list.notificationsMuted)}>
            <Icon
              name={list.notificationsMuted ? "bell-off" : "bell"}
              class="h-4 w-4" />
          </button>
        {/if}
        {#if canEditList}
          <button class="btn btn-ghost" onclick={() => (editing = true)}>
            {m.common_edit()}
          </button>
        {/if}
        {#if role === "EDITOR"}
          <button class="btn btn-ghost" onclick={leaveList}>
            {m.list_leave()}
          </button>
        {/if}
        {#if canSendToArr}
          <Dropdown placement="bottom-end" role="menu" class="min-w-52">
            {#snippet trigger({ open, toggle, onkeydown })}
              <button
                type="button"
                class="btn btn-ghost px-3"
                aria-label={m.common_more_actions()}
                title={m.common_more_actions()}
                aria-haspopup="menu"
                aria-expanded={open}
                {onkeydown}
                onclick={toggle}>
                <Icon name="dots-horizontal" class="h-4 w-4" />
              </button>
            {/snippet}
            {#snippet children({ close })}
              <button
                role="menuitem"
                class="menu-item"
                onclick={() => {
                  close();
                  sendingToArr = true;
                }}>
                <Icon name="download" class="h-4 w-4" />
                {m.settings_arr_send({ tools: arrToolNames("disjunction") })}
              </button>
            {/snippet}
          </Dropdown>
        {/if}
        {#if role === "VIEWER" && appConfig.socialEnabled}
          <Dropdown placement="bottom-end" role="menu" class="min-w-44">
            {#snippet trigger({ open, toggle, onkeydown })}
              <button
                type="button"
                class="btn btn-ghost px-3"
                aria-label={m.common_more_actions()}
                title={m.common_more_actions()}
                aria-haspopup="menu"
                aria-expanded={open}
                {onkeydown}
                onclick={toggle}>
                <Icon name="dots-horizontal" class="h-4 w-4" />
              </button>
            {/snippet}
            {#snippet children({ close })}
              <button
                role="menuitem"
                class="menu-item menu-item-danger"
                onclick={() => {
                  close();
                  reporting = true;
                }}>
                <Icon name="flag" class="h-4 w-4" />
                {m.common_report()}
              </button>
            {/snippet}
          </Dropdown>
        {/if}
      </div>
    </div>

    <hr class="border-border mt-5" />

    {@render longPressHint()}

    {#if dragItems.length === 0}
      {@render emptyList()}
    {:else if list.kind === "RANKED"}
      {@render arrangeBar()}
      <ol
        class="mt-6 flex flex-col gap-2"
        use:dndzone={{
          items: dragItems,
          dragDisabled:
            !canEditList || reordering || (layout.compact && !arranging),
          flipDurationMs: 150,
        }}
        onconsider={handleDndConsider}
        onfinalize={handleDndFinalize}>
        {#each dragItems as item, i (item.id)}
          {@const domain = targetDomain(item.targetType)}
          {@const off = !isDomainEnabled(domain)}
          {@const href = itemHref(item)}
          <li
            class="card flex items-center gap-3 p-3"
            use:longpress={{
              onLongPress: () => openItemActions(item.id),
              enabled: layout.compact && canEditList && !arranging,
            }}>
            {#if canEditList && (!layout.compact || arranging)}
              <Icon name="grip" class="text-dim h-4 w-4 shrink-0 cursor-grab" />
            {/if}
            <span class="timecode text-accent w-7 shrink-0 text-lg font-bold">
              {String(i + 1).padStart(2, "0")}
            </span>
            <svelte:element
              this={href ? "a" : "div"}
              href={href ?? undefined}
              class="flex min-w-0 flex-1 items-center gap-3">
              <div
                class="h-16 w-11 shrink-0 overflow-hidden rounded {off
                  ? 'opacity-70'
                  : ''}">
                <Poster
                  src={item.target?.imageUrl ?? null}
                  title={item.target?.title ?? "?"}
                  alt="" />
              </div>
              <div class="min-w-0">
                <p class="font-semibold {layout.compact ? '' : 'truncate'}">
                  {item.target?.title ?? m.common_work()}
                </p>
                {#if item.note}
                  <p class="text-dim line-clamp-2 text-xs">{item.note}</p>
                {/if}
              </div>
              {#if off}
                <DomainOffMark {domain} class="shrink-0" />
              {/if}
            </svelte:element>
            {@render addedByMark(item, 22)}
            {#if canAdd && !layout.compact}
              <button
                class="text-dim hover:text-fg hover:bg-surface-2 grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors"
                aria-label={item.note
                  ? m.list_item_note_edit()
                  : m.list_item_note_add()}
                title={item.note
                  ? m.list_item_note_edit()
                  : m.list_item_note_add()}
                onclick={() => (notingItemId = item.id)}>
                <Icon name="edit" class="h-4 w-4" />
              </button>
            {/if}
            {#if canEditList && !layout.compact}
              <button
                class="text-dim hover:text-danger hover:bg-danger/10 mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors"
                aria-label={m.list_item_remove()}
                title={m.list_item_remove()}
                onclick={() => removeItem(item.id)}>
                <Icon name="trash" class="h-4 w-4" />
              </button>
            {/if}
          </li>
        {/each}
      </ol>
    {:else}
      <div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {#each dragItems as item (item.id)}
          <div
            class="group relative"
            role="presentation"
            use:longpress={{
              onLongPress: () => openItemActions(item.id),
              enabled: layout.compact && canEditList,
            }}>
            {@render gridItem(item)}
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/if}

{#if editing && list}
  <ListFormModal
    {list}
    defaultVisibility={auth.user?.defaultListVisibility ?? "PRIVATE"}
    canManage={isOwner || isModerator}
    canDelete={isOwner}
    onClose={() => (editing = false)}
    onSaved={handleSaved}
    onDelete={() =>
      dropList(m.list_deleted_toast(), (listId) => deleteMut.mutate(listId))} />
{/if}

{#if reporting && list}
  <ReportModal
    title={m.list_report_title()}
    targetType="LIST"
    subject={{
      title: list.title,
      detail: m.list_owned_by_editor({ name: list.author.displayName }),
    }}
    onClose={() => (reporting = false)}
    onSubmit={(report) => reportMut.mutate(report)} />
{/if}

{#if managingMembers && list && isUiV2()}
  <ListEditorsModal
    listId={list.id}
    owner={list.author}
    onClose={() => (managingMembers = false)} />
{:else if managingMembers && list}
  <ListMembersModal
    listId={list.id}
    owner={list.author}
    onClose={() => (managingMembers = false)} />
{/if}

{#if actionsItem}
  {@const closeActions = () => (actionsItemId = null)}
  <Drawer onclose={closeActions}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      <div class="flex items-center gap-3 px-5 pb-1">
        <div class="w-10 shrink-0 overflow-hidden rounded">
          <Poster
            src={actionsItem.target?.imageUrl ?? null}
            title={actionsItem.target?.title ?? "?"}
            alt="" />
        </div>
        <p class="min-w-0 font-semibold">
          {actionsItem.target?.title ?? m.common_work()}
        </p>
      </div>
      <div class="flex flex-col" data-menu-sheet role="menu">
        {#if canAdd}
          <button
            role="menuitem"
            class="menu-item"
            onclick={() => {
              notingItemId = actionsItem.id;
              closeActions();
            }}>
            <Icon name="edit" class="h-4 w-4" />
            {actionsItem.note
              ? m.list_item_note_edit()
              : m.list_item_note_add()}
          </button>
        {/if}
        {#if list?.kind === "RANKED"}
          <button
            role="menuitem"
            class="menu-item"
            onclick={() => {
              arranging = true;
              closeActions();
            }}>
            <Icon name="grip" class="h-4 w-4" />
            {m.list_item_arrange()}
          </button>
        {/if}
        <button
          role="menuitem"
          class="menu-item menu-item-danger"
          onclick={() => {
            removeItem(actionsItem.id);
            closeActions();
          }}>
          <Icon name="trash" class="h-4 w-4" />
          {m.list_item_remove()}
        </button>
      </div>
    </div>
  </Drawer>
{/if}

{#if sendingToArr && list}
  <ArrFeedModal
    list={{ id: list.id, title: list.title }}
    onclose={() => (sendingToArr = false)} />
{/if}

{#if notingItem && list}
  <ListItemNoteModal
    listId={list.id}
    listTitle={list.title}
    item={notingItem}
    onSaved={handleNoteSaved}
    onclose={() => (notingItemId = null)} />
{/if}

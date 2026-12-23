<script lang="ts">
  import type { MyListDto } from "#lib/api/generated/contracts.js";
  import {
    LIST_VISIBILITY_LABEL,
    workCountLabel,
  } from "#lib/constants/list-labels.js";

  import {
    addListItem,
    addWorkToList,
    createList,
    getEditableLists,
    getListMembership,
    removeListItem,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { fade, slide } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import SelectionTick from "#lib/library/SelectionTick.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import CoverFan from "./CoverFan.svelte";
  import ListCoverGrid from "./ListCoverGrid.svelte";
  import Modal from "../ui/Modal.svelte";
  import Switch from "../ui/Switch.svelte";

  // Toggles one work in and out of the lists the viewer can edit — same props
  // shape as ReviewsSection/CommentThread (targetType/targetId). The search
  // doubles as the way to start a new list.
  let {
    targetType,
    targetId,
    href,
    onListed,
    onClose,
  }: {
    targetType: ListItemTargetType;
    /** Null for a work the instance doesn't hold yet: it is on no list. */
    targetId: string | null;
    /** The work's page: what a work without an id is added by. */
    href?: string;
    /** The id a work without one got with its first list. */
    onListed?: (id: string) => void;
    onClose: () => void;
  } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();

  let query = $state("");

  const membershipKey = $derived(
    keys.lists.membership(targetType, targetId ?? href ?? ""),
  );

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const membershipQuery = createApiQuery(() => ({
    key: membershipKey,
    fetch: () => getListMembership(targetType, targetId!),
    enabled: targetId !== null,
  }));

  const lists = $derived(listsQuery.data ?? []);
  const itemIdByList = $derived(membershipQuery.data ?? {});
  const loading = $derived(
    listsQuery.loading || (targetId !== null && membershipQuery.loading),
  );
  const error = $derived(listsQuery.error ?? membershipQuery.error);

  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  // The lists already holding the work come first: the picker doubles as a
  // summary of where it sits.
  const byMembership = (a: MyListDto, b: MyListDto) =>
    Number(!!itemIdByList[b.id]) - Number(!!itemIdByList[a.id]);

  const matching = $derived(
    lists.filter((list) => normalize(list.title).includes(normalize(query))),
  );
  const mine = $derived(
    matching.filter((list) => list.role === "OWNER").sort(byMembership),
  );
  const shared = $derived(
    matching.filter((list) => list.role === "EDITOR").sort(byMembership),
  );
  const newTitle = $derived(query.trim());
  const canCreate = $derived(
    newTitle.length > 0 &&
      !lists.some((list) => normalize(list.title) === normalize(newTitle)),
  );

  async function add(listId: string) {
    if (targetId !== null) {
      await addListItem(listId, targetType, targetId);
    } else if (href) {
      onListed?.((await addWorkToList(listId, href)).targetId);
    }
  }

  const toggleMut = createApiMutation(() => ({
    mutate: async ({ list }: { list: MyListDto }) => {
      const existingItemId = itemIdByList[list.id];

      if (existingItemId) {
        await removeListItem(list.id, existingItemId);
        return;
      }

      await add(list.id);
    },
    invalidates: invalidate.listMembership(membershipKey),
    errorToast: true,
  }));

  const busyId = $derived(
    toggleMut.loading ? (toggleMut.variables?.list.id ?? null) : null,
  );

  const createMut = createApiMutation(() => ({
    mutate: async (title: string) => {
      // No visibility: the API applies the account's default list visibility.
      const list = await createList({ title, kind: "COLLECTION" });
      await add(list.id);
    },
    invalidates: invalidate.listMembership(membershipKey),
    errorToast: true,
    onSuccess: () => (query = ""),
  }));

  function create() {
    if (canCreate) createMut.mutate(newTitle);
  }
</script>

{#snippet stageRow(list: MyListDto)}
  {@const checked = !!itemIdByList[list.id]}
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={list.title}
    class="-mx-2.5 flex w-[calc(100%+1.25rem)] items-center gap-3.5 rounded-xl px-2.5 py-2 text-left transition-[background-color,opacity] duration-150 disabled:opacity-50 {checked
      ? 'bg-btn/12'
      : 'hover:bg-surface-2'}"
    disabled={busyId === list.id}
    onclick={() => toggleMut.mutate({ list })}>
    <CoverFan covers={list.previewImageUrls} title={list.title} />
    <span class="min-w-0 flex-1">
      <span class="block truncate font-semibold">{list.title}</span>
      <span class="text-dim block truncate text-sm">
        {[
          list.role === "EDITOR" &&
            m.list_owned_by_editor({ name: list.author.displayName }),
          workCountLabel(list.itemCount),
          LIST_VISIBILITY_LABEL[list.visibility].toLowerCase(),
        ]
          .filter(Boolean)
          .join(", ")}
      </span>
    </span>
    {#if checked}
      <SelectionTick on class="h-7 w-7" />
    {:else}
      <span
        class="h-7 w-7 rounded-full border-2 border-(--field)"
        aria-hidden="true"></span>
    {/if}
  </button>
{/snippet}

{#snippet row(list: MyListDto)}
  {@const checked = !!itemIdByList[list.id]}
  <div
    class="flex items-center gap-3 rounded-lg px-2 py-2 transition-opacity {busyId ===
    list.id
      ? 'opacity-50'
      : ''}">
    <span class="w-9 shrink-0 overflow-hidden rounded-md">
      <ListCoverGrid images={list.previewImageUrls} title={list.title} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="block truncate font-semibold">{list.title}</span>
      <span class="timecode block truncate text-xs">
        {#if list.role === "EDITOR"}
          {m.list_owned_by_editor({ name: list.author.displayName })} ·
        {/if}
        {workCountLabel(list.itemCount)} · {LIST_VISIBILITY_LABEL[
          list.visibility
        ]}
      </span>
    </span>
    <Switch
      {checked}
      label={list.title}
      disabled={busyId === list.id}
      onChange={() => toggleMut.mutate({ list })} />
  </div>
{/snippet}

{#snippet group(title: string, items: MyListDto[])}
  <section in:fade={{ duration: reduced ? 0 : 160 }}>
    <h3
      class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case v2:px-0 v2:pt-1 v2:font-semibold px-2 pt-3 pb-1 tracking-wide uppercase">
      {title}
    </h3>
    {#each items as list (list.id)}
      <div animate:flip={{ duration: reduced ? 0 : 240 }}>
        {#if v2}{@render stageRow(list)}{:else}{@render row(list)}{/if}
      </div>
    {/each}
  </section>
{/snippet}

<Modal title={m.add_to_list_button()} onclose={onClose}>
  <div class="flex flex-col gap-4">
    <div class="relative">
      <Icon
        name="search"
        class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
      <input
        type="search"
        class="input pl-9"
        maxlength={100}
        enterkeyhint="done"
        placeholder={m.add_to_list_search()}
        aria-label={m.add_to_list_search()}
        bind:value={query}
        onkeydown={(event) => event.key === "Enter" && create()} />
    </div>

    {#if loading}
      <div class="space-y-2 pt-2">
        {#each Array(3) as _, i (i)}
          <div class="skeleton h-12 w-full rounded-lg"></div>
        {/each}
      </div>
    {:else if error}
      <p class="text-danger text-sm">{error}</p>
    {:else}
      {#if canCreate}
        <button
          type="button"
          class="bg-accent/8 hover:bg-accent/14 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left font-semibold transition-colors"
          disabled={createMut.loading}
          in:slide={{ duration: reduced ? 0 : 180 }}
          onclick={create}>
          <span
            class="bg-accent text-accent-fg grid h-9 w-9 shrink-0 place-items-center rounded-md">
            <Icon name="plus" class="h-4 w-4" />
          </span>
          <span class="min-w-0 truncate">
            {m.add_to_list_create({ title: newTitle })}
          </span>
        </button>
      {/if}

      {#if mine.length > 0}
        {@render group(m.lists_title(), mine)}
      {/if}
      {#if shared.length > 0}
        {@render group(m.add_to_list_shared(), shared)}
      {/if}

      {#if lists.length === 0 && !canCreate}
        <p class="text-dim px-2 py-3 text-sm">{m.add_to_list_empty()}</p>
      {/if}
    {/if}
  </div>
</Modal>

<script lang="ts">
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { targetDomain } from "#lib/work/domain-availability.js";
  import { parseWorkPath } from "@loomkeep/shared/rules";
  import { recordFrom } from "#lib/ui/object.js";

  import {
    addListItem,
    getEditableLists,
    getListMembership,
    removeListItem,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { quickAddDomain } from "#lib/library/quick-add.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { scale } from "svelte/transition";
  import Banner from "../ui/Banner.svelte";
  import Combobox from "../ui/Combobox.svelte";
  import Icon from "../ui/Icon.svelte";
  import Poster from "../work/Poster.svelte";
  import SegmentedStatusControl from "./SegmentedStatusControl.svelte";

  let {
    href,
    link,
    shared = false,
  }: {
    /** The work page a resolved link points to. */
    href: string;
    /** The link as shared or pasted, for its site name. */
    link: string;
    /** Opened from another app's share sheet, which Back returns to. */
    shared?: boolean;
  } = $props();

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
  /** The V2's share screen: a page of its own, lit by the cover. */
  const stage = $derived(v2 && shared);
  /** Beyond that, a menu holds them better than chips. */
  const CHIP_LISTS = 6;
  const domain = $derived(quickAddDomain(parseWorkPath(href)!));
  const square = $derived(hasSquareCovers(targetDomain(domain.listType)));
  const host = $derived.by(() => {
    try {
      return new URL(link).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  });

  const detailQuery = createApiQuery(() => ({
    key: domain.key,
    fetch: domain.fetch,
  }));
  const view = $derived(
    detailQuery.data ? domain.view(detailQuery.data) : null,
  );

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const membershipQuery = createApiQuery(() => ({
    key: keys.lists.membership(domain.listType, view?.itemId ?? ""),
    fetch: () => getListMembership(domain.listType, view!.itemId!),
    enabled: !!view?.itemId,
  }));
  const itemIdByList = $derived<Record<string, string>>(
    membershipQuery.data ?? {},
  );
  const lists = $derived(listsQuery.data ?? []);

  let pickedStatus = $state<string | null>(null);
  let pickedLists = $state<string[] | null>(null);

  const offered = $derived(
    domain.statuses
      // An unreleased work can only wait in the domain's to-do status, listed first.
      .filter((s) => !view?.upcoming || s.value === domain.statuses[0]?.value)
      .map((s) => s.value),
  );
  const status = $derived(
    pickedStatus ??
      (view?.entryId
        ? offered.includes(view.status ?? "")
          ? view.status
          : null
        : offered[0]),
  );
  const listIds = $derived(pickedLists ?? Object.keys(itemIdByList));
  const changed = $derived(
    !view?.entryId ||
      (status !== null && status !== view.status) ||
      listIds.length !== Object.keys(itemIdByList).length ||
      listIds.some((id) => !itemIdByList[id]),
  );

  interface Saved {
    entryId: string;
    added: boolean;
    listItems: { listId: string; itemId: string }[];
  }
  let saved = $state<Saved | null>(null);

  const invalidates = $derived(invalidate.quickAdd([domain.key[0]]));

  const saveMut = createApiMutation(() => ({
    mutate: async (): Promise<Saved> => {
      const current = view!;
      let { entryId, itemId } = current;
      const added = !entryId;
      if (!entryId || !itemId) {
        ({ entryId, itemId } = await domain.add(detailQuery.data, status!));
      } else if (status && status !== current.status) {
        await domain.setStatus(entryId, status);
      }

      const listItems: Saved["listItems"] = [];
      for (const listId of listIds) {
        if (itemIdByList[listId]) continue;
        const item = await addListItem(listId, domain.listType, itemId);
        listItems.push({ listId, itemId: item.id });
      }
      for (const [listId, listItemId] of Object.entries(itemIdByList)) {
        if (!listIds.includes(listId)) await removeListItem(listId, listItemId);
      }
      return { entryId, added, listItems };
    },
    onSuccess: (result) => (saved = result),
    invalidates,
    errorToast: true,
  }));

  // The lists it was just added to go too: undoing leaves no trace.
  const undoMut = createApiMutation(() => ({
    mutate: async (done: Saved) => {
      for (const { listId, itemId } of done.listItems)
        await removeListItem(listId, itemId);
      await domain.remove(done.entryId);
    },
    onSuccess: () => {
      saved = null;
      pickedStatus = null;
      pickedLists = null;
    },
    successToast: m.quick_add_undone(),
    invalidates,
    errorToast: true,
  }));

  function toggleList(id: string) {
    pickedLists = listIds.includes(id)
      ? listIds.filter((picked) => picked !== id)
      : [...listIds, id];
  }

  const labelOf = (value: string | null) =>
    domain.statuses.find((s) => s.value === value)?.label ?? "";
  const savedLists = $derived(
    lists.filter((l) => listIds.includes(l.id)).map((l) => l.title),
  );
</script>

{#snippet statusPicker()}
  <SegmentedStatusControl
    statuses={offered}
    current={status ?? ""}
    disabled={saveMut.loading}
    meta={recordFrom(
      domain.statuses.map((s) => s.value),
      (_, index) => ({ label: domain.statuses[index].label }),
    )}
    desc={recordFrom(
      domain.statuses.map((s) => s.value),
      (_, index) => domain.statuses[index].label,
    )}
    activeClass={recordFrom(offered, () =>
      v2 ? "bg-fg text-bg" : "bg-surface text-fg shadow-sm",
    )}
    onSelect={(next) => (pickedStatus = next)} />
  {#if domain.completedHint && status === "COMPLETED" && view?.status !== "COMPLETED"}
    <Banner variant="info">{domain.completedHint}</Banner>
  {/if}
{/snippet}

{#snippet listPicker()}
  {#if v2 && lists.length <= CHIP_LISTS}
    <div class="flex flex-wrap gap-2">
      {#each lists as list (list.id)}
        {@const on = listIds.includes(list.id)}
        <button
          type="button"
          aria-pressed={on}
          disabled={saveMut.loading}
          onclick={() => toggleList(list.id)}
          class="flex min-h-10.5 max-w-full items-center gap-1.5 rounded-[11px] px-3.5 text-[0.9375rem] font-semibold transition-[background-color,color,scale] duration-150 active:scale-[0.96] disabled:opacity-50 {on
            ? 'bg-fg text-bg'
            : 'bg-surface-2'}">
          <Icon name={on ? "check" : "plus"} class="h-4 w-4 shrink-0" />
          <span class="truncate">{list.title}</span>
        </button>
      {/each}
    </div>
  {:else}
    <Combobox
      label={m.common_lists()}
      emptySelection={m.quick_add_no_list()}
      multiselect
      searchable={lists.length > 7}
      options={lists.map((l) => ({ label: l.title, value: l.id }))}
      values={listIds}
      disabled={saveMut.loading}
      onChange={(next) => (pickedLists = next)} />
  {/if}
{/snippet}

{#snippet saveButton(cls: string)}
  <button
    type="button"
    class="btn btn-primary {cls}"
    disabled={saveMut.loading || !changed || status === null}
    onclick={() => saveMut.mutate()}>
    {view?.entryId ? m.common_save() : m.library_add()}
  </button>
{/snippet}

{#snippet undoButton(done: Saved, cls: string)}
  <button
    type="button"
    class="btn btn-ghost {cls}"
    disabled={undoMut.loading}
    onclick={() => undoMut.mutate(done)}>
    {m.quick_add_undo()}
  </button>
{/snippet}

{#snippet tracked()}
  {#if view?.entryId}
    <p
      class="bg-accent/10 text-accent rounded-lg px-3 py-2.5 text-sm font-semibold">
      {m.quick_add_tracked({
        status: domain.labels[view.status ?? ""] ?? "",
      })}{view.progress ? ` · ${view.progress}` : ""}
    </p>
  {/if}
{/snippet}

{#if stage}
  <section class="relative isolate" aria-live="polite">
    {#if view?.coverUrl}
      <!-- As behind a work's page: its cover, out of focus. -->
      <div
        class="glow pointer-events-none absolute -inset-x-20 -top-20 -z-10 h-110 overflow-hidden md:-inset-x-60"
        aria-hidden="true">
        <img
          src={view.coverUrl}
          alt=""
          decoding="async"
          class="h-full w-full scale-125 object-cover opacity-60 blur-[44px]" />
      </div>
    {/if}
    {#if detailQuery.error}
      <div class="flex flex-col items-center gap-4 py-16 text-center">
        <p class="text-danger">{detailQuery.error}</p>
        <a class="btn btn-ghost" {href}>{m.quick_add_open()}</a>
      </div>
    {:else if !view}
      <div class="flex flex-col items-center gap-3 pt-2" aria-busy="true">
        <div
          class="skeleton w-37.5 rounded-[14px] {square
            ? 'aspect-square'
            : 'aspect-2/3'}">
        </div>
        <div class="skeleton mt-3 h-8 w-44 rounded-lg"></div>
        <div class="skeleton h-4 w-56 rounded"></div>
      </div>
    {:else}
      <div class="flex flex-col items-center text-center">
        <div class="relative w-37.5">
          <Poster
            src={view.coverUrl}
            title={view.title}
            alt=""
            caption={false}
            {square}
            class="rounded-[14px] shadow-2xl shadow-black/50" />
          {#if saved}
            <span
              class="bg-success text-bg ring-bg absolute -right-5 -bottom-4 grid h-13 w-13 place-items-center rounded-full ring-5"
              in:scale={{ start: 0.4, duration: reduced ? 0 : 350 }}>
              <Icon name="check" class="h-6.5 w-6.5" />
            </span>
          {/if}
        </div>
        <h1
          class="font-display mt-6 text-[2rem] leading-tight font-extrabold tracking-tight wrap-anywhere">
          {view.title}
        </h1>
        <p class="text-soft mt-1 first-letter:uppercase">
          {view.meta.join(" · ")}
        </p>
      </div>

      {#if saved}
        <div class="mt-6 text-center">
          <h2 class="text-lg font-semibold">
            {saved.added ? m.library_added_title() : m.quick_add_saved_title()}
          </h2>
          <p class="text-soft text-[0.9375rem]">
            {savedLists.length > 0
              ? m.quick_add_done_status_lists({
                  status: labelOf(status),
                  lists: savedLists.join(", "),
                })
              : m.quick_add_done_status({ status: labelOf(status) })}
          </p>
        </div>
        <div class="mt-7 flex flex-col gap-2.5">
          <a class="btn btn-primary" {href}>{m.quick_add_open()}</a>
          {#if saved.added}{@render undoButton(saved, "")}{/if}
        </div>
        <p class="text-dim mt-6 text-center text-sm text-balance">
          {m.quick_add_back_hint()}
        </p>
      {:else}
        <div class="mt-7 flex flex-col gap-6">
          {@render tracked()}
          <div
            class="flex flex-col gap-1.5 [&_button]:py-2.5 [&_button]:text-sm [&_button]:font-semibold">
            {@render statusPicker()}
          </div>
          {#if lists.length > 0}
            <div class="flex flex-col items-start gap-2.5">
              <h2 class="text-soft text-[0.9375rem] font-semibold">
                {m.quick_add_lists_question()}
              </h2>
              {@render listPicker()}
            </div>
          {/if}
          <div class="flex flex-col gap-2">
            {@render saveButton("")}
            <a class="btn btn-ghost bg-transparent" {href}>
              {m.quick_add_open()}
            </a>
          </div>
          {#if host}
            <p class="text-dim text-center text-sm">
              {m.quick_add_recognized({ site: host })}
            </p>
          {/if}
        </div>
      {/if}
    {/if}
  </section>
{:else}
  <!-- Buttons stack by the card's own width: narrow on the share screen, wide in search. -->
  <section
    class="card @container flex flex-col gap-5 p-4 md:p-5"
    aria-live="polite">
    {#if saved}
      <div class="flex flex-col items-center gap-2 py-6 text-center">
        <span
          class="bg-success text-surface mb-1 grid h-14 w-14 place-items-center rounded-full"
          in:scale={{ start: 0.4, duration: reduced ? 0 : 350 }}>
          <Icon name="check" class="h-7 w-7" />
        </span>
        <h2 class="font-display text-xl font-bold text-balance">
          {saved.added
            ? m.quick_add_done_title({ title: view?.title ?? "" })
            : m.quick_add_saved_title()}
        </h2>
        <p class="text-dim max-w-xs text-sm">
          {savedLists.length > 0
            ? m.quick_add_done_status_lists({
                status: labelOf(status),
                lists: savedLists.join(", "),
              })
            : m.quick_add_done_status({ status: labelOf(status) })}
        </p>
        {#if shared}
          <p class="text-micro text-dim mt-2 max-w-xs">
            {m.quick_add_back_hint()}
          </p>
        {/if}
      </div>
      <div class="flex flex-col gap-2 @md:flex-row">
        <a class="btn btn-primary flex-1" {href}>{m.quick_add_open()}</a>
        {#if saved.added}
          {@render undoButton(saved, "flex-1")}
        {/if}
      </div>
    {:else if detailQuery.error}
      <p class="text-danger text-sm">{detailQuery.error}</p>
      <a class="btn btn-ghost self-start" {href}>{m.quick_add_open()}</a>
    {:else if !view}
      <div class="flex animate-pulse gap-4" aria-busy="true">
        <div
          class="bg-surface-2 {square
            ? 'aspect-square'
            : 'aspect-2/3'} w-22 shrink-0 rounded-lg">
        </div>
        <div class="flex flex-1 flex-col justify-end gap-2">
          <div class="bg-surface-2 h-5 w-3/4 rounded"></div>
          <div class="bg-surface-2 h-3 w-1/2 rounded"></div>
        </div>
      </div>
    {:else}
      <div class="flex items-end gap-4">
        <div class="w-22 shrink-0">
          <Poster
            src={view.coverUrl}
            title={view.title}
            alt=""
            caption={false}
            {square}
            class="rounded-lg shadow-lg" />
        </div>
        <div class="min-w-0">
          <div>
            {#if host}
              <p
                class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case tracking-wide uppercase">
                {m.quick_add_from_link({ site: host })}
              </p>
            {/if}
          </div>
          <h2 class="font-display mt-1 text-2xl leading-tight font-bold">
            {view.title}
          </h2>
          <p
            class="timecode text-micro v2:text-soft v2:text-[0.9375rem] v2:tracking-normal v2:normal-case v2:first-letter:uppercase mt-1 tracking-wide uppercase">
            {view.meta.join(" · ")}
          </p>
        </div>
      </div>

      {@render tracked()}

      <div class="flex flex-col gap-1.5">
        <span class="text-dim text-xs font-semibold">{m.common_status()}</span>
        {@render statusPicker()}
      </div>

      {#if lists.length > 0}
        <div class="flex flex-col items-start gap-1.5">
          <span class="text-dim text-xs font-semibold">
            {m.quick_add_lists_hint()}
          </span>
          {@render listPicker()}
        </div>
      {/if}

      <div class="flex flex-col gap-2 @md:flex-row">
        {@render saveButton("flex-1")}
        <a class="btn btn-ghost flex-1" {href}>{m.quick_add_open()}</a>
      </div>
    {/if}
  </section>
{/if}

<style>
  .glow {
    mask-image:
      linear-gradient(#000 20%, transparent),
      linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent);
    mask-composite: intersect;
  }
</style>

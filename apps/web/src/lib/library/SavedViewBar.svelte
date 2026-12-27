<script lang="ts">
  // The chips above a library's filters: one per saved view of that library,
  // applied on click. The view in use stays marked while the filters match
  // it, and offers to update it — or save a new one — once they don't.
  import type {
    SavedViewDto,
    SavedViewFiltersDto,
    UpdateSavedViewBody,
  } from "#lib/api/generated/contracts.js";
  import {
    createSavedView,
    deleteSavedView,
    getSavedViews,
    updateSavedView,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { sameFilters } from "#lib/library/saved-views.js";
  import {
    SAVED_VIEW_LIMITS,
    type SavedViewDomain,
  } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { SvelteSet } from "svelte/reactivity";
  import { deferUndoable } from "#lib/ui/deferred-action.js";

  let {
    domain,
    current,
    kept = [],
    keptSort = null,
    defaultSort,
    activeId = $bindable(),
    onApply,
    heading,
  }: {
    domain: SavedViewDomain;
    /** The library's filters as they stand. */
    current: SavedViewFiltersDto;
    /** Those filters in words: "To watch", "Films". */
    kept?: string[];
    /** The sort's name, when it isn't the page's own. */
    keptSort?: string | null;
    defaultSort: string;
    /** The view in use, if any. */
    activeId: string | null;
    onApply: (filters: SavedViewFiltersDto) => void;
    /** A section title above the chips, shown only when they are. */
    heading?: string;
  } = $props();

  const queryClient = useQueryClient();

  const viewsQuery = createApiQuery(() => ({
    key: keys.savedViews.all(),
    fetch: getSavedViews,
  }));
  // Deleted views stay hidden, not deleted, while their undo toast shows.
  const removedViewIds = new SvelteSet<string>();
  const views = $derived(
    (viewsQuery.data ?? []).filter(
      (view) => view.domain === domain && !removedViewIds.has(view.id),
    ),
  );
  const active = $derived(views.find((view) => view.id === activeId));
  const modified = $derived(
    !!active && !sameFilters(active.filters, current, defaultSort),
  );
  const pristine = $derived(sameFilters(current, {}, defaultSort));

  // A view deleted elsewhere, or a stale `view` in the address.
  $effect(() => {
    if (viewsQuery.data && activeId && !active) activeId = null;
  });

  /** The name dialog: a new view from the current filters, or a rename. */
  let naming = $state<{ view: SavedViewDto | null } | null>(null);
  let name = $state("");
  let nameInput = $state<HTMLInputElement>();
  const KEPT_CLASS = "rounded-[10px] px-3 py-1.5 text-sm font-semibold";

  const createMut = createApiMutation(() => ({
    mutate: (viewName: string) =>
      createSavedView({ name: viewName, domain, filters: current }),
    invalidates: invalidate.savedViews(),
    successToast: m.saved_view_created(),
    onSuccess: (view) => {
      // Into the cached list before it's marked in use: the stale-view
      // effect above would otherwise drop it against the pre-save list,
      // before the invalidation's refetch lands.
      queryClient.setQueryData<SavedViewDto[]>(keys.savedViews.all(), (old) => [
        ...(old ?? []),
        view,
      ]);
      activeId = view.id;
      naming = null;
    },
  }));

  const updateMut = createApiMutation(() => ({
    mutate: (args: { id: string; body: UpdateSavedViewBody }) =>
      updateSavedView(args.id, args.body),
    invalidates: invalidate.savedViews(),
    successToast: m.saved_view_updated(),
    errorToast: true,
    onSuccess: () => (naming = null),
  }));

  const deleteMut = createApiMutation(() => ({
    mutate: (id: string) => deleteSavedView(id),
    invalidates: invalidate.savedViews(),
    errorToast: true,
    onError: (_err: unknown, id: string) => removedViewIds.delete(id),
  }));

  // Its filters stay applied; "Undo" makes it the active view again.
  function remove(view: SavedViewDto) {
    const wasActive = activeId === view.id;
    deferUndoable({
      message: m.saved_view_deleted(),
      hide: () => {
        removedViewIds.add(view.id);
        if (wasActive) activeId = null;
      },
      restore: () => {
        removedViewIds.delete(view.id);
        if (wasActive) activeId = view.id;
      },
      commit: () => deleteMut.mutate(view.id),
    });
  }

  function toggle(view: SavedViewDto) {
    if (view.id === activeId) {
      activeId = null;
      onApply({});
    } else {
      activeId = view.id;
      onApply(view.filters);
    }
  }

  function openNaming(view: SavedViewDto | null) {
    createMut.reset();
    updateMut.reset();
    name =
      view?.name ??
      (isUiV2() ? kept.join(", ").slice(0, SAVED_VIEW_LIMITS.nameLength) : "");
    naming = { view };
  }

  function submitName(e: SubmitEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !naming) return;
    if (naming.view) {
      updateMut.mutate({ id: naming.view.id, body: { name: trimmed } });
    } else {
      createMut.mutate(trimmed);
    }
  }

  const namingBusy = $derived(createMut.loading || updateMut.loading);
</script>

{#if views.length > 0 || !pristine}
  {#if heading}
    <h3
      class="text-dim text-micro mt-2 mb-2.5 flex items-center gap-3 font-mono font-bold tracking-[0.14em] uppercase">
      {heading}<span class="bg-border h-px flex-1"></span>
    </h3>
  {/if}
  <div
    class="{heading
      ? 'mb-4'
      : 'md:mb-2 md:-ml-3.5'} max-md:v2:no-scrollbar max-md:v2:flex-nowrap max-md:v2:-mx-5 max-md:v2:px-2 max-md:v2:overflow-x-auto flex flex-wrap items-center gap-2"
    role="group"
    aria-label={m.saved_views_label()}>
    {#each views as view (view.id)}
      {@const on = view.id === activeId}
      <button
        type="button"
        class="chip inline-flex items-center gap-1.5"
        class:chip-on={on}
        aria-pressed={on}
        onclick={() => toggle(view)}>
        <Icon name="star" class="v2:block hidden h-4 w-4 shrink-0" />
        {view.name}
        {#if on && modified}
          <span class="italic opacity-80">· {m.saved_view_modified()}</span>
        {/if}
      </button>
    {/each}

    {#if active}
      {#if modified}
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          disabled={updateMut.loading}
          onclick={() =>
            updateMut.mutate({ id: active.id, body: { filters: current } })}>
          {m.saved_view_update()}
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          onclick={() => openNaming(null)}>
          {m.saved_view_save_as_new()}
        </button>
      {/if}
      <Dropdown placement="bottom-end" role="menu" class="min-w-40">
        {#snippet trigger({ open, toggle: toggleMenu, onkeydown })}
          <button
            type="button"
            class="btn-icon"
            aria-label={m.common_more_actions()}
            aria-haspopup="menu"
            aria-expanded={open}
            {onkeydown}
            onclick={toggleMenu}>
            <Icon name="dots-horizontal" class="h-4 w-4" />
          </button>
        {/snippet}
        {#snippet children({ close })}
          <button
            role="menuitem"
            class="menu-item"
            onclick={() => {
              close();
              openNaming(active);
            }}>
            <Icon name="edit" class="h-4 w-4" />
            {m.common_rename()}
          </button>
          <button
            role="menuitem"
            class="menu-item menu-item-danger"
            onclick={() => {
              close();
              if (active) remove(active);
            }}>
            <Icon name="trash" class="h-4 w-4" />
            {m.common_delete()}
          </button>
        {/snippet}
      </Dropdown>
    {:else if !pristine}
      <button
        type="button"
        class="btn btn-ghost btn-sm inline-flex items-center gap-1.5"
        onclick={() => openNaming(null)}>
        <Icon name="plus" class="h-4 w-4" />
        {isUiV2() ? m.saved_view_save_this() : m.saved_view_save()}
      </button>
    {/if}
  </div>
{/if}

{#if naming}
  <Modal
    title={naming.view ? m.saved_view_rename_title() : m.saved_view_save()}
    initialFocus={isUiV2() ? nameInput : undefined}
    onclose={() => (naming = null)}>
    <form id="saved-view-name" class="space-y-3" onsubmit={submitName}>
      {#if createMut.error ?? updateMut.error}
        <Banner variant="error">{createMut.error ?? updateMut.error}</Banner>
      {/if}
      <label
        for="saved-view-name-input"
        class={isUiV2()
          ? "mb-1.5 block text-sm font-semibold"
          : "timecode text-micro mb-1 block tracking-[0.18em] uppercase"}>
        {isUiV2() ? m.saved_view_name_short() : m.saved_view_name_label()}
      </label>
      <input
        bind:this={nameInput}
        id="saved-view-name-input"
        type="text"
        name="name"
        class="input"
        required
        maxlength={SAVED_VIEW_LIMITS.nameLength}
        placeholder={m.saved_view_name_placeholder()}
        bind:value={name} />
      {#if isUiV2() && !naming.view && (kept.length > 0 || keptSort)}
        <div class="pt-2">
          <p class="mb-2 text-sm font-semibold">{m.saved_view_keeps()}</p>
          <ul class="flex flex-wrap gap-1.5">
            {#each kept as label (label)}
              <li class="bg-surface-2 text-soft {KEPT_CLASS}">{label}</li>
            {/each}
            {#if keptSort}
              <li class="text-dim {KEPT_CLASS} px-1">
                {m.saved_view_keeps_sort({ sort: keptSort })}
              </li>
            {/if}
          </ul>
        </div>
      {/if}
    </form>
    {#snippet actions()}
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          onclick={() => (naming = null)}>
          {m.common_cancel()}
        </button>
        <button
          type="submit"
          form="saved-view-name"
          class="btn btn-primary"
          disabled={namingBusy || !name.trim()}>
          {m.common_save()}
        </button>
      </div>
    {/snippet}
  </Modal>
{/if}

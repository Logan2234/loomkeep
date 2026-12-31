<script lang="ts">
  // Floating bar of a library's selection mode (UX-04): the count, then one
  // menu per bulk action. A floating bar in the page's own theme, like the
  // search page's.
  import { getEditableLists } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import type {
    LibraryBulkActions,
    LibraryItemView,
  } from "#lib/library/library-view.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { BulkUpdateEntries } from "#lib/library/library-view.js";
  import type { Snippet } from "svelte";
  import { fly } from "svelte/transition";
  import Dropdown from "../ui/Dropdown.svelte";
  import Icon from "../ui/Icon.svelte";
  import OwnershipMenuItems from "./OwnershipMenuItems.svelte";
  import type { IconName } from "#lib/types/icon-name.js";

  let {
    count,
    picked,
    bulk,
    busy,
    onUpdate,
    onRemove,
    onExit,
    selectAll,
  }: {
    count: number;
    /** Null when some aren't loaded. */
    picked: LibraryItemView[] | null;
    bulk: LibraryBulkActions;
    busy: boolean;
    onUpdate: (action: Omit<BulkUpdateEntries, "ids" | "filters">) => void;
    onRemove: () => void;
    onExit: () => void;
    /** What "Select all" does next, the bar then showing at zero too. */
    selectAll?: { label: string; onclick: () => void };
  } = $props();

  const reduced = prefersReducedMotion();

  // Named under its icon on a phone; the bar only spans the page beside the
  // menu, too short for the names until it's wide.
  const ACTION =
    "hover:bg-(--surface-2-hover) flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl pt-2 pb-1.5 text-[0.8125rem] font-semibold whitespace-nowrap transition-[background-color,transform] active:scale-95 disabled:pointer-events-none disabled:opacity-40 md:h-10.5 md:flex-none md:flex-row md:justify-center md:gap-2 md:px-3 md:py-0 md:text-[0.9375rem]";

  // The works already there have nothing to change.
  const eligibleFor = (target: string) =>
    picked?.filter(
      ({ status, statusChoices }) =>
        status.value !== target &&
        (!statusChoices || statusChoices.some(({ value }) => value === target)),
    ).length ?? null;

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
</script>

{#snippet action(icon: IconName, label: string, items: Snippet<[() => void]>)}
  <Dropdown placement="bottom-start" role="menu" class="min-w-48">
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class={ACTION}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy || count === 0}
        {onkeydown}
        onclick={toggle}>
        <Icon name={icon} class="h-5 w-5 md:h-4.5 md:w-4.5" />
        <span class="md:max-xl:hidden">{label}</span>
      </button>
    {/snippet}
    {#snippet children({ close })}
      {@render items(close)}
    {/snippet}
  </Dropdown>
{/snippet}

{#snippet exit()}
  <button
    type="button"
    class="text-dim hover:text-fg grid h-10 w-10 place-items-center rounded-xl transition-[background-color,color,transform] hover:bg-(--surface-2-hover) active:scale-95"
    aria-label={m.library_bulk_exit()}
    onclick={onExit}>
    <Icon name="x" class="h-4.5 w-4.5" />
  </button>
{/snippet}

{#snippet statusItems(close: () => void)}
  {#each bulk.statusOptions as option (option.value)}
    {@const eligible = option.hint ? eligibleFor(option.value) : null}
    <button
      role="menuitem"
      class="menu-item"
      disabled={eligible === 0}
      onclick={() => {
        close();
        onUpdate({ status: option.value });
      }}>
      {#if option.hint && eligible !== count}
        <span class="min-w-0 text-left">
          {option.label}
          <span class="text-dim block text-sm font-normal text-pretty">
            {option.hint(eligible === null ? null : { eligible, count })}
          </span>
        </span>
      {:else}
        {option.label}
      {/if}
    </button>
  {/each}
{/snippet}

{#snippet ownershipItems(close: () => void)}
  <OwnershipMenuItems
    options={bulk.ownershipOptions}
    sourcesByStatus={bulk.ownershipSources}
    onPick={(ownershipStatus, ownershipSource) => {
      close();
      onUpdate({ ownershipStatus, ownershipSource });
    }} />
{/snippet}

{#snippet favoriteItems(close: () => void)}
  {#each [true, false] as favorite (favorite)}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        onUpdate({ favorite });
      }}>
      <Icon
        name="star"
        class="h-4 w-4 {favorite ? 'fill-accent text-accent' : ''}" />
      {favorite ? m.common_favorite_add() : m.common_favorite_remove()}
    </button>
  {/each}
{/snippet}

{#snippet listItems(close: () => void)}
  {#each listsQuery.data ?? [] as list (list.id)}
    <button
      role="menuitem"
      class="menu-item"
      onclick={() => {
        close();
        onUpdate({ listId: list.id });
      }}>
      <Icon name="list" class="text-dim h-4 w-4" />
      <span class="truncate">{list.title}</span>
    </button>
  {:else}
    <p class="text-dim px-3 py-2 text-sm">
      {listsQuery.loading ? m.common_loading() : m.library_bulk_no_lists()}
    </p>
  {/each}
{/snippet}

<div
  class="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex justify-center md:max-lg:right-8 md:max-lg:bottom-22 md:max-lg:left-[calc(var(--menu-width)+2rem)] lg:inset-x-auto lg:bottom-6">
  <div
    role="toolbar"
    aria-label={m.library_bulk_toolbar()}
    class="bg-surface-2 pointer-events-auto w-full rounded-[18px] p-1.5 shadow-2xl shadow-black/45 md:flex md:w-auto md:items-center md:max-lg:max-w-full md:max-lg:flex-wrap md:max-lg:justify-center"
    in:fly|global={{ y: 24, duration: reduced ? 0 : 260 }}
    out:fly={{ y: 24, duration: reduced ? 0 : 180 }}>
    <div class="flex items-center max-md:pt-1 max-md:pl-2.5">
      <span
        aria-live="polite"
        class="font-semibold whitespace-nowrap tabular-nums max-md:flex-1 md:pl-3">
        {count === 1
          ? m.library_bulk_count_one({ count })
          : m.library_bulk_count_many({ count })}
      </span>
      {#if selectAll}
        <button
          type="button"
          class="text-accent h-10 rounded-xl px-3 text-[0.9375rem] font-semibold whitespace-nowrap transition-[background-color,transform] hover:bg-(--surface-2-hover) active:scale-95"
          onclick={selectAll.onclick}>
          {selectAll.label}
        </button>
      {/if}
      <span class="md:hidden">{@render exit()}</span>
    </div>
    <span class="bg-fg/13 mx-1.5 h-6 w-px max-lg:hidden" aria-hidden="true"
    ></span>
    <div class="flex md:items-center">
      {@render action("flag", m.common_status(), statusItems)}
      {#if bulk.ownershipOptions.length > 0}
        {@render action("archive", m.ownership_title(), ownershipItems)}
      {/if}
      {@render action("star", m.common_favorite(), favoriteItems)}
      {@render action("list-plus", m.library_bulk_list(), listItems)}
      <span class="bg-fg/13 mx-1.5 h-6 w-px max-md:hidden" aria-hidden="true"
      ></span>
      <button
        type="button"
        class="text-[color-mix(in_srgb,var(--danger)_75%,var(--fg))] {ACTION}"
        aria-label={m.common_remove()}
        title={m.common_remove()}
        disabled={busy || count === 0}
        onclick={onRemove}>
        <Icon name="trash" class="h-5 w-5 md:h-4.5 md:w-4.5" />
        <span class="md:max-xl:hidden">{m.common_remove()}</span>
      </button>
    </div>
    <span class="bg-fg/13 mx-1.5 h-6 w-px max-md:hidden" aria-hidden="true"
    ></span>
    <span class="max-md:hidden">{@render exit()}</span>
  </div>
</div>

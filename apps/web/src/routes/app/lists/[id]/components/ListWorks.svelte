<script lang="ts">
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { longpress } from "#lib/actions/longpress.js";
  import type { ListItemDto } from "#lib/api/generated/contracts.js";
  import { REVIEW_TARGET_LABEL } from "#lib/constants/review-targets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import {
    isDomainEnabled,
    targetDomain,
  } from "#lib/work/domain-availability.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import type { ListKind } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";
  import { type DndEvent, dndzone } from "svelte-dnd-action";

  // A list's works in the V2: numbered rows to reorder, or covers side by side.
  // Pointing at one shows what can be done with it; a phone holds a finger on it.
  let {
    items,
    kind,
    canEdit,
    canNote,
    arranging,
    reordering,
    itemHref,
    addedByMark,
    onconsider,
    onfinalize,
    onNote,
    onRemove,
    onActions,
  }: {
    items: ListItemDto[];
    kind: ListKind;
    canEdit: boolean;
    canNote: boolean;
    /** A phone only drags once asked to. */
    arranging: boolean;
    reordering: boolean;
    itemHref: (item: ListItemDto) => string | null;
    addedByMark: Snippet<[ListItemDto, number, string?]>;
    onconsider: (event: CustomEvent<DndEvent<ListItemDto>>) => void;
    onfinalize: (event: CustomEvent<DndEvent<ListItemDto>>) => void;
    onNote: (itemId: string) => void;
    onRemove: (itemId: string) => void;
    onActions: (itemId: string) => void;
  } = $props();

  const TOP = 3;
  // A list of films only needn't say so on each line.
  const mixed = $derived(
    new Set(items.map((item) => targetDomain(item.targetType))).size > 1,
  );
  const press = (item: ListItemDto) => ({
    onLongPress: () => onActions(item.id),
    enabled: layout.compact && canEdit && !arranging,
  });
  const isOff = (item: ListItemDto) =>
    !isDomainEnabled(targetDomain(item.targetType));
  const isSquare = (item: ListItemDto) =>
    hasSquareCovers(targetDomain(item.targetType));
</script>

{#snippet cover(item: ListItemDto)}
  <Poster
    src={item.target?.imageUrl ?? null}
    title={item.target?.title ?? "?"}
    alt=""
    caption={false}
    square={isSquare(item)} />
{/snippet}

<!-- Stretched over the row or the tile, which is the link. -->
{#snippet name(item: ListItemDto)}
  {@const href = itemHref(item)}
  {@const title = item.target?.title ?? m.common_work()}
  {#if href}
    <a
      {href}
      class="focus-visible:after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2">
      {title}
    </a>
  {:else}
    {title}
  {/if}
  {#if isOff(item)}
    <DomainOffMark
      domain={targetDomain(item.targetType)}
      class="relative z-1 -my-1.5 inline-flex align-middle" />
  {/if}
{/snippet}

{#snippet tools(item: ListItemDto, look: string)}
  {#if canNote}
    {@const label = item.note
      ? m.list_item_note_edit()
      : m.list_item_note_add()}
    <button
      type="button"
      class={look}
      aria-label={label}
      title={label}
      onclick={() => onNote(item.id)}>
      <Icon name="edit" class="h-4.5 w-4.5" />
    </button>
  {/if}
  <button
    type="button"
    class="{look} hover:text-danger"
    aria-label={m.list_item_remove()}
    title={m.list_item_remove()}
    onclick={() => onRemove(item.id)}>
    <Icon name="trash" class="h-4.5 w-4.5" />
  </button>
{/snippet}

{#if kind === "RANKED"}
  <ol
    class="mt-7 flex flex-col"
    use:dndzone={{
      items,
      dragDisabled: !canEdit || reordering || (layout.compact && !arranging),
      flipDurationMs: 150,
      dropTargetStyle: {},
    }}
    {onconsider}
    {onfinalize}>
    {#each items as item, i (item.id)}
      <li
        class="group hover:bg-hover relative -mx-3 grid grid-cols-[2.5rem_3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-3 py-2 transition-colors duration-150 md:grid-cols-[3.5rem_3.75rem_minmax(0,1fr)_auto] md:gap-x-4.5"
        use:longpress={press(item)}>
        <span
          class="font-display text-center text-3xl leading-none font-extrabold tabular-nums md:text-4xl {i ===
          0
            ? 'text-accent'
            : i < TOP
              ? ''
              : 'text-dim'}">
          {i + 1}
        </span>
        <span
          class="overflow-hidden rounded-lg {isOff(item) ? 'opacity-70' : ''}">
          {@render cover(item)}
        </span>
        <span class="min-w-0">
          <b class="leading-snug font-semibold wrap-anywhere md:text-lg">
            {@render name(item)}
          </b>
          {#if mixed}
            <span class="text-dim block text-sm">
              {REVIEW_TARGET_LABEL[item.targetType]}
            </span>
          {/if}
          {#if item.note}
            <span class="text-soft mt-0.5 line-clamp-3 text-sm">
              {item.note}
            </span>
          {/if}
        </span>
        <span class="relative z-1 flex items-center gap-1">
          {@render addedByMark(item, 24)}
          {#if canEdit && !layout.compact}
            <span
              class="flex items-center opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
              {@render tools(item, "btn-icon h-10 w-10")}
              <span
                class="text-dim grid h-10 w-8 cursor-grab place-items-center">
                <Icon name="grip" class="h-4.5 w-4.5" />
              </span>
            </span>
          {:else if arranging}
            <Icon name="grip" class="text-dim h-5 w-5" />
          {/if}
        </span>
      </li>
    {/each}
  </ol>
{:else}
  <ul
    class="mt-9 grid grid-cols-2 items-end gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 md:gap-x-4.5 lg:grid-cols-6 [&>li]:self-start">
    {#each items as item (item.id)}
      <li class="group relative isolate min-w-0" use:longpress={press(item)}>
        <div class="relative {isOff(item) ? 'opacity-70' : ''}">
          <CoverFrame src={item.target?.imageUrl ?? null}>
            {@render cover(item)}
          </CoverFrame>
          {@render addedByMark(
            item,
            26,
            "ring-bg absolute bottom-2 left-2 z-1 ring-2",
          )}
        </div>
        <p class="mt-2 text-sm leading-snug font-semibold wrap-anywhere">
          {@render name(item)}
        </p>
        {#if mixed}
          <p class="text-dim text-sm">{REVIEW_TARGET_LABEL[item.targetType]}</p>
        {/if}
        {#if item.note}
          <p class="text-soft mt-0.5 line-clamp-3 text-sm">{item.note}</p>
        {/if}
        {#if canEdit && !layout.compact}
          <div
            class="absolute top-2 right-2 z-1 flex gap-1 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
            {@render tools(item, "stage-button h-9 w-9 justify-center")}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

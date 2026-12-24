<script lang="ts">
  import AddToListButton from "#lib/lists/AddToListButton.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";
  import { scale } from "svelte/transition";
  import type { WorkAction } from "./work-action";

  // Everything a work's page lets one do, in one row: the next step in amber,
  // then icons. The same row, icons only, lives in the bar of a scrolled page.
  let {
    bar,
    primary,
    primaryInBar = true,
    secondary,
    listTarget,
    listInFull = false,
    favorite,
    saving = false,
    onToggleFavorite,
    onTrailer,
    onShare,
    discussion,
    menu = [],
  }: {
    bar: boolean;
    primary?: WorkAction | null;
    /** Off when a bar at the bottom already carries the main action. */
    primaryInBar?: boolean;
    secondary?: Snippet<[{ bar: boolean }]>;
    listTarget: { type: ListItemTargetType; id: string | null; href: string };
    /** "Add to a list" in words, where the row has the room for it. */
    listInFull?: boolean;
    /** Undefined when the work isn't tracked: there is nothing to star. */
    favorite?: boolean;
    saving?: boolean;
    onToggleFavorite: () => void;
    onTrailer?: () => void;
    onShare: () => void;
    discussion?: Snippet;
    menu?: WorkAction[];
  } = $props();

  const reduced = prefersReducedMotion();
  const phone = $derived(layout.compact);
  // The bar of a phone has room for the essential only: the rest joins "…".
  const tight = $derived(bar && phone);
  const lines = $derived<WorkAction[]>([
    ...(tight
      ? [{ label: m.common_share(), icon: "share", onSelect: onShare } as const]
      : []),
    ...menu,
  ]);
</script>

{#snippet main(action: WorkAction)}
  <button
    type="button"
    class="btn gap-2 {action.quiet ? 'btn-ghost' : 'btn-primary'} {bar
      ? 'min-h-10 px-3 py-0'
      : 'h-12 px-5 max-md:flex-1'}"
    disabled={saving || action.disabled}
    aria-pressed={action.pressed}
    aria-label={tight ? action.label : undefined}
    title={action.hint ?? (tight ? action.label : undefined)}
    onclick={action.onSelect}>
    <Icon name={action.icon} class="h-5 w-5 shrink-0" />
    {#if !tight}<span class="truncate">{action.label}</span>{/if}
  </button>
{/snippet}

{#snippet icons()}
  <AddToListButton
    targetType={listTarget.type}
    targetId={listTarget.id}
    href={listTarget.href}
    look={listInFull && !bar && !phone ? "button" : "icon"} />
  {#if onTrailer && !bar}
    <button
      type="button"
      class="stage-icon"
      aria-label={m.media_watch_trailer()}
      title={m.media_watch_trailer()}
      onclick={onTrailer}>
      <Icon name="play" class="h-5 w-5" />
    </button>
  {/if}
  {#if favorite !== undefined}
    {@const label = favorite
      ? m.common_favorite_remove()
      : m.common_favorite_add()}
    <button
      type="button"
      class="stage-icon {favorite ? 'text-accent' : ''}"
      aria-pressed={favorite}
      aria-label={label}
      title={label}
      disabled={saving}
      onclick={onToggleFavorite}>
      {#key favorite}
        <span in:scale|global={{ duration: reduced ? 0 : 200, start: 0.5 }}>
          <Icon name="star" class="h-5 w-5 {favorite ? 'fill-accent' : ''}" />
        </span>
      {/key}
    </button>
  {/if}
  {@render discussion?.()}
  {#if !tight}
    <button
      type="button"
      class="stage-icon"
      aria-label={m.common_share()}
      title={m.common_share()}
      onclick={onShare}>
      <Icon name="share" class="h-5 w-5" />
    </button>
  {/if}
  {#if lines.length > 0}
    <Dropdown placement="bottom-end" class="min-w-64">
      {#snippet trigger({ open, toggle, onkeydown })}
        <button
          type="button"
          class="stage-icon"
          aria-haspopup="menu"
          aria-expanded={open}
          {onkeydown}
          aria-label={m.common_more_actions()}
          title={m.common_more_actions()}
          onclick={toggle}>
          <Icon name="dots-horizontal" class="h-5 w-5" />
        </button>
      {/snippet}
      {#snippet children({ close })}
        {#each lines as line (line.label)}
          {#snippet item()}
            <button
              role="menuitem"
              type="button"
              class="menu-item {line.danger
                ? 'menu-item-danger border-border border-t'
                : ''}"
              disabled={line.disabled}
              onclick={() => {
                close();
                line.onSelect();
              }}>
              <Icon name={line.icon} class="h-4 w-4" />
              {line.label}
            </button>
          {/snippet}
          {#if line.hint}
            <Tooltip text={line.hint} class="block w-full">
              {@render item()}
            </Tooltip>
          {:else}
            {@render item()}
          {/if}
        {/each}
      {/snippet}
    </Dropdown>
  {/if}
{/snippet}

{#if bar}
  <div class="flex shrink-0 items-center md:gap-0.5">
    {#if primary && primaryInBar}
      <span class="mr-1.5 flex gap-2">
        {@render main(primary)}
        {@render secondary?.({ bar })}
      </span>
    {/if}
    {@render icons()}
  </div>
{:else}
  <div class="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center">
    {#if primary || secondary}
      <div class="flex gap-2.5">
        {#if primary}{@render main(primary)}{/if}
        {@render secondary?.({ bar })}
      </div>
    {/if}
    <div class="-ml-2.5 flex items-center gap-1 md:ml-0">
      {@render icons()}
    </div>
  </div>
{/if}

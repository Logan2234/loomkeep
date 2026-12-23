<script lang="ts">
  // A game's expansions, DLCs and packs (CRE-10): they have no page of their
  // own, so "I have it" and "Finished" are ticked here, on the game's entry.
  import type {
    GameAddonDto,
    GameEntryAddonDto,
  } from "#lib/api/generated/contracts.js";
  import {
    getGameAddons,
    removeGameAddon,
    setGameAddon,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import type { GameAddonKind } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { scale, slide } from "svelte/transition";
  import { canFinish, splitAddons } from "./game-addons";

  let {
    addons,
    entryId,
  }: {
    addons: GameAddonDto[];
    /** Null while the game isn't in the library: nothing to tick yet. */
    entryId: string | null;
  } = $props();

  const reduced = prefersReducedMotion();
  const queryClient = useQueryClient();
  const ownedKey = $derived(keys.games.addons(entryId ?? ""));

  const ownedQuery = createApiQuery(() => ({
    key: ownedKey,
    fetch: () => getGameAddons(entryId!),
    enabled: entryId !== null,
  }));

  type Owned = { owned: boolean; finished: boolean };
  // A tick shows at once; the server's answer then replaces it.
  let pending = $state<Record<string, Owned>>({});

  const stateOf = (sourceId: string): Owned => {
    if (pending[sourceId]) return pending[sourceId];
    const row = ownedQuery.data?.find((a) => a.sourceId === sourceId);
    return { owned: !!row, finished: row?.finished ?? false };
  };

  const settle = (sourceId: string, row: GameEntryAddonDto | null) => {
    queryClient.setQueryData<GameEntryAddonDto[]>(ownedKey, (rows = []) => [
      ...rows.filter((r) => r.sourceId !== sourceId),
      ...(row ? [row] : []),
    ]);
    delete pending[sourceId];
  };

  const setMut = createApiMutation(() => ({
    mutate: (x: { addon: GameAddonDto; finished: boolean }) =>
      setGameAddon(entryId!, x.addon.sourceId, {
        title: x.addon.title,
        finished: x.finished,
      }),
    onSuccess: (row, x) => settle(x.addon.sourceId, row),
    onError: (_err, x) => delete pending[x.addon.sourceId],
    invalidates: invalidate.gameAddons(entryId ?? ""),
    errorToast: true,
  }));

  const removeMut = createApiMutation(() => ({
    mutate: (addon: GameAddonDto) => removeGameAddon(entryId!, addon.sourceId),
    onSuccess: (_data, addon) => settle(addon.sourceId, null),
    onError: (_err, addon) => delete pending[addon.sourceId],
    invalidates: invalidate.gameAddons(entryId ?? ""),
    errorToast: true,
  }));

  function toggleOwned(addon: GameAddonDto) {
    const { owned } = stateOf(addon.sourceId);
    pending[addon.sourceId] = { owned: !owned, finished: false };
    if (owned) removeMut.mutate(addon);
    else setMut.mutate({ addon, finished: false });
  }

  function toggleFinished(addon: GameAddonDto) {
    const finished = !stateOf(addon.sourceId).finished;
    pending[addon.sourceId] = { owned: true, finished };
    setMut.mutate({ addon, finished });
  }

  const KIND_LABEL: Record<GameAddonKind, () => string> = {
    EXPANSION: () => m.game_addon_kind_expansion(),
    DLC: () => m.game_addon_kind_dlc(),
    PACK: () => m.game_addon_kind_pack(),
  };

  const split = $derived(splitAddons(addons));
  let unfolded = $state(false);
</script>

{#snippet row(addon: GameAddonDto)}
  {@const state = stateOf(addon.sourceId)}
  <li
    class="border-border v2:grid-cols-[2.5rem_minmax(0,1fr)_auto] v2:border-t-0 v2:px-0 v2:py-2 grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t px-3 py-2.5 first:border-t-0 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto]">
    <Poster
      src={addon.coverUrl}
      title={addon.title}
      alt=""
      caption={false}
      class="v2:rounded-md w-10 rounded" />
    <div class="min-w-0">
      <p
        class="v2:text-base truncate text-sm font-semibold"
        title={addon.title}>
        {addon.title}
      </p>
      <p class="text-dim text-micro v2:text-sm">
        {KIND_LABEL[addon.kind]()}{#if addon.year}&nbsp;·&nbsp;<span
            class="timecode">
            {addon.year}
          </span>{/if}
      </p>
    </div>
    <div
      class="v2:col-start-3 v2:max-sm:flex-col v2:max-sm:items-end col-start-2 flex flex-wrap gap-1.5 sm:col-start-3 sm:justify-end">
      {#if addon.upcoming}
        <span
          class="timecode border-border rounded-full border border-dashed px-2.5 py-1 text-xs">
          {addon.year
            ? m.game_addon_release_year({ year: addon.year })
            : m.common_coming_soon()}
        </span>
      {:else if entryId}
        <button
          type="button"
          class="addon-toggle"
          aria-pressed={state.owned}
          aria-label={m.game_addon_owned_label({ title: addon.title })}
          onclick={() => toggleOwned(addon)}>
          {state.owned ? "✓ " : ""}{m.game_addon_owned()}
        </button>
        {#if state.owned && canFinish(addon.kind)}
          <button
            type="button"
            class="addon-toggle addon-finished"
            aria-pressed={state.finished}
            aria-label={m.game_addon_finished_label({ title: addon.title })}
            onclick={() => toggleFinished(addon)}
            in:scale={{ start: 0.95, duration: reduced ? 0 : 180 }}>
            {state.finished ? "✓ " : ""}{m.game_addon_finished()}
          </button>
        {/if}
      {/if}
    </div>
  </li>
{/snippet}

{#if addons.length > 0}
  <section class="v2:mt-0 mt-10" aria-labelledby="game-addons-title">
    <div class="mb-3 flex items-baseline gap-2.5">
      <h2 id="game-addons-title" class="font-display text-xl font-bold">
        {m.game_addons_title()}
        {#if !isUiV2() && isFeatureNew("game-addons")}<NewBadge />{/if}
      </h2>
      <span class="timecode text-sm">{addons.length}</span>
    </div>
    <div class="inset-card v2:rounded-none v2:border-0 v2:bg-transparent">
      <ul>
        {#each split.shown as addon (addon.sourceId)}
          {@render row(addon)}
        {/each}
      </ul>
      {#if unfolded}
        <ul
          class="border-border v2:border-t-0 border-t"
          transition:slide={{ duration: reduced ? 0 : 220 }}>
          {#each split.folded as addon (addon.sourceId)}
            {@render row(addon)}
          {/each}
        </ul>
      {/if}
    </div>
    {#if split.folded.length > 0}
      <SeeMore
        class="mt-3"
        ruled
        expanded={unfolded}
        more={m.game_addons_show_more({ count: split.folded.length })}
        onclick={() => (unfolded = !unfolded)} />
    {/if}
  </section>
{/if}

<style>
  .addon-toggle {
    min-height: 2.25rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.35rem 0.8rem;
    color: var(--dim);
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease,
      transform 0.15s ease;
  }

  @media (hover: hover) {
    .addon-toggle:hover {
      border-color: var(--accent);
      color: var(--fg);
    }
  }

  :global([data-ui="v2"]) .addon-toggle {
    min-height: 2.5rem;
    border: 0;
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--fg);
    font-size: 0.875rem;
  }

  :global([data-ui="v2"]) .addon-toggle[aria-pressed="true"] {
    background: var(--fg);
    color: var(--bg);
  }

  :global([data-ui="v2"]) .addon-finished[aria-pressed="true"] {
    background: color-mix(in srgb, var(--success) 18%, transparent);
    color: var(--success);
  }

  .addon-toggle:active {
    transform: scale(0.96);
  }

  .addon-toggle[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-fg);
  }

  .addon-finished[aria-pressed="true"] {
    border-color: var(--success);
    background: var(--success);
    color: var(--bg);
  }
</style>

<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import SettingsSection from "../components/SettingsSection.svelte";

  import { page } from "$app/state";
  import { getLibraryDomainCounts, updateMe } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import EarlyAccessBadge from "#lib/premium/EarlyAccessBadge.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { createDomainToggle } from "#lib/work/domain-toggle.svelte.js";
  import {
    isDomainOffered,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain, PREMIUM_DOMAINS } from "@loomkeep/shared/enums";
  import { dragHandle, dragHandleZone } from "svelte-dnd-action";
  import { flip } from "svelte/animate";
  import { cubicOut } from "svelte/easing";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";

  const premiumLocked = $derived(auth.isPremiumLocked);
  const reduced = prefersReducedMotion();
  const flipDurationMs = $derived(reduced ? 0 : 220);

  // What switching a domain off would take out of the navigation. Best
  // effort: a failed count leaves the tiles as they were rather than
  // blocking the toggles behind an error.
  const countsQuery = createApiQuery(() => ({
    key: keys.library.domainCounts(),
    fetch: getLibraryDomainCounts,
  }));
  const counts = $derived(countsQuery.data ?? {});

  const DOMAIN_ACCENT: Record<Domain, string> = {
    [Domain.MEDIA]: "var(--stat-media)",
    [Domain.GAMES]: "var(--stat-games)",
    [Domain.BOOKS]: "var(--stat-books)",
    [Domain.MUSIC]: "var(--stat-music)",
    [Domain.PODCASTS]: "var(--stat-podcasts)",
    [Domain.BOARDGAMES]: "var(--dim)",
  };

  const DOMAIN_DESCRIPTIONS: Record<Domain, string> = {
    [Domain.MEDIA]: m.settings_domain_media_description(),
    [Domain.GAMES]: m.settings_domain_games_description(),
    [Domain.BOOKS]: m.settings_domain_books_description(),
    [Domain.MUSIC]: m.settings_domain_music_description(),
    [Domain.PODCASTS]: m.settings_domain_podcasts_description(),
    [Domain.BOARDGAMES]: m.settings_domain_boardgames_description(),
  };

  function trackedLabel(count: number): string {
    return count > 1
      ? m.settings_domain_tracked_many({ count })
      : m.settings_domain_tracked_one({ count });
  }

  const domainToggle = createDomainToggle();

  // Tile order: settings tiles and the desktop rail's Library section both
  // read this. Drag-reordering doesn't touch enabledDomains — that array
  // stays in canonical order on purpose (toggleDomainSelection rebuilds it),
  // so this is a separate preference rather than repurposing it.
  interface DomainItem {
    id: string;
    // The drag placeholder replaces id; keep the domain to render its tile.
    domain: Domain;
  }
  // A domain the instance doesn't offer has no tile: it's gone, not locked.
  const items = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter(isDomainOffered)
      .map((domain) => ({ id: domain, domain })),
  );
  const offeredOn = $derived(
    (auth.user?.enabledDomains ?? []).filter(isDomainOffered),
  );
  // Writable derived: svelte-dnd-action reassigns it mid-drag, and it
  // otherwise tracks `items` (e.g. after a save from another tab).
  let dragItems: DomainItem[] = $derived(items);

  const reorderMut = createApiMutation(() => ({
    mutate: (domainOrder: Domain[]) => updateMe({ domainOrder }),
  }));

  function handleDndConsider(e: CustomEvent<{ items: DomainItem[] }>) {
    dragItems = e.detail.items;
  }

  function handleDndFinalize(e: CustomEvent<{ items: DomainItem[] }>) {
    dragItems = e.detail.items;
    reorderMut.mutate(dragItems.map((d) => d.domain));
  }

  function highlightDraggedTile(element: HTMLElement | undefined) {
    const tile = element?.querySelector<HTMLElement>(
      ".domain-tile, .domain-row",
    );
    if (tile) tile.dataset.dragging = "true";
  }
</script>

<SettingsSection slug="domains">
  {#if auth.user}
    <div
      class="setting-rows"
      use:dragHandleZone={{
        items: dragItems,
        dragDisabled: reorderMut.loading,
        flipDurationMs,
        dropTargetStyle: {},
        transformDraggedElement: highlightDraggedTile,
        type: "domain-tiles",
      }}
      onconsider={handleDndConsider}
      onfinalize={handleDndFinalize}>
      {#each dragItems as item (item.id)}
        {@const id = item.domain}
        {@const d = DOMAINS[id]}
        {@const domain = id}
        {@const on = auth.user.enabledDomains.includes(id)}
        {@const isLast = on && offeredOn.length === 1}
        {@const showLock = !on && premiumLocked && PREMIUM_DOMAINS.includes(id)}
        <div
          class="min-w-0"
          animate:flip={{ duration: flipDurationMs, easing: cubicOut }}>
          {#snippet domainRow()}
            <div
              id={`domain-${id}`}
              use:flashAnchor={{ anchor: `domain-${id}`, hash: page.url.hash }}
              style:--domain-color={DOMAIN_ACCENT[domain]}
              style:--drag-scale={reduced ? 1 : 1.02}
              style:--drag-duration={reduced ? "0ms" : "150ms"}
              data-dragging="false"
              class="domain-row bg-surface flex items-center gap-3 rounded-xl md:gap-4">
              <span
                use:dragHandle
                aria-label={m.common_reorder()}
                class="btn-icon -ml-2 shrink-0 cursor-grab touch-none active:cursor-grabbing">
                <Icon name="grip" class="h-4 w-4" />
              </span>
              <span
                class="domain-mark grid h-11 w-11 shrink-0 place-items-center rounded-[13px]"
                class:off={!on}>
                <Icon name={d.icon} class="h-5.5 w-5.5" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-x-2 font-semibold">
                  {d.label}
                  {#if d.comingSoon}
                    <Pill tone="neutral">
                      {m.common_coming_soon()}
                    </Pill>
                  {:else if d.earlyAccess}
                    <EarlyAccessBadge />
                  {/if}
                </p>
                <p class="text-soft text-sm">
                  {DOMAIN_DESCRIPTIONS[domain]}{(counts[id] ?? 0) > 0
                    ? `, ${trackedLabel(counts[id] ?? 0)}`
                    : ""}
                </p>
              </div>
              <span
                title={isLast ? m.settings_domain_last_required() : undefined}>
                <Switch
                  label={d.label}
                  checked={on}
                  disabled={isLast || showLock}
                  onChange={() => domainToggle.toggle(id)} />
              </span>
            </div>
          {/snippet}
          {#if showLock}
            <Tooltip text={m.premium_locked()}>
              {@render domainRow()}
              <PremiumLockBadge />
            </Tooltip>
          {:else}
            {@render domainRow()}
          {/if}
        </div>
      {/each}
    </div>
    {#if domainToggle.error || reorderMut.error}
      <p class="text-danger mt-3 text-sm">
        {domainToggle.error || reorderMut.error}
      </p>
    {/if}
  {/if}

  <style>
    .domain-mark {
      background: color-mix(in srgb, var(--domain-color) 18%, transparent);
      color: var(--domain-color);
      transition:
        background-color 0.2s,
        color 0.2s;
    }

    .domain-mark.off {
      background: var(--hover);
      color: var(--dim);
    }

    :is(.domain-tile, .domain-row):global([data-dragging="true"]) {
      box-shadow: 0 8px 24px color-mix(in srgb, var(--fg) 18%, transparent);
      animation: drag-lift var(--drag-duration) ease-out both;
    }

    @keyframes drag-lift {
      from {
        transform: scale(1);
      }
      to {
        transform: scale(var(--drag-scale));
      }
    }

    .domain-tile-selected {
      border-color: color-mix(in srgb, var(--domain-color) 60%, var(--border));
      background: color-mix(in srgb, var(--domain-color) 11%, transparent);
    }

    /* The toggle disables itself (last domain, locked); the tile
     itself never does (it's the drag item too) — read the button's state
     instead of the div's, which :disabled can never match. */
    .domain-tile:hover:has(button:not(:disabled)) {
      border-color: color-mix(in srgb, var(--domain-color) 45%, var(--border));
    }
  </style>
</SettingsSection>

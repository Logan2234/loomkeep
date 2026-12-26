<script lang="ts">
  import { page } from "$app/state";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import {
    mobileNav,
    MOBILE_NAV_SHORTCUT_LIMITS,
    REQUIRED_SHORTCUT,
  } from "#lib/shell/mobile-nav.svelte.js";
  import type { Destination } from "#lib/shell/navigation.js";
  import {
    resolveBottomShortcuts,
    resolveShortcutChoices,
  } from "#lib/shell/navigation.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { dragHandle, dragHandleZone } from "svelte-dnd-action";
  import { flip } from "svelte/animate";
  import { cubicOut } from "svelte/easing";

  // The shortcuts of a phone's bottom bar, kept on this device.
  const reduced = prefersReducedMotion();
  const flipDurationMs = $derived(reduced ? 0 : 220);

  const gate = $derived({
    isDomainEnabled,
    isAdmin: auth.isAdmin,
    socialEnabled: appConfig.socialEnabled,
    gamificationEnabled: appConfig.gamificationEnabled,
  });

  // Stored order, gated to what's visible now, with Library at the centre.
  // This is the working set every action rebuilds from.
  const selected = $derived(resolveBottomShortcuts(mobileNav.shortcuts, gate));
  const selectedIds = $derived(selected.map((d) => d.id));
  // What's stored: the bar without Library, which finds the centre again.
  const others = (ids: string[]) =>
    ids.filter((id) => id !== REQUIRED_SHORTCUT);

  // Writable derived: mirrors `selected`, but svelte-dnd-action reassigns it
  // directly mid-drag; it resets to `selected` whenever that changes
  // underneath (e.g. after a save, or a domain being disabled elsewhere).
  let dragItems: Destination[] = $derived(selected);

  // Pinnable destinations not already in the bar.
  const choices = $derived(
    resolveShortcutChoices(gate).filter((d) => !selectedIds.includes(d.id)),
  );

  const canRemove = $derived(selected.length > MOBILE_NAV_SHORTCUT_LIMITS.min);
  const canAdd = $derived(selected.length < MOBILE_NAV_SHORTCUT_LIMITS.max);

  function save(next: string[]) {
    mobileNav.save(next);
  }

  function handleDndConsider(e: CustomEvent<{ items: Destination[] }>) {
    dragItems = e.detail.items;
  }

  function handleDndFinalize(e: CustomEvent<{ items: Destination[] }>) {
    dragItems = e.detail.items;
    void save(others(dragItems.map((d) => d.id)));
  }

  function highlightDraggedShortcut(element: HTMLElement | undefined) {
    const row = element?.querySelector<HTMLElement>(".mobile-shortcut");
    if (row) row.dataset.dragging = "true";
  }

  function remove(id: string) {
    if (!canRemove || id === REQUIRED_SHORTCUT) return;
    void save(others(selectedIds).filter((x) => x !== id));
  }

  function add(id: string) {
    if (!canAdd) return;
    void save([...others(selectedIds), id]);
  }
</script>

<section
  id="mobile-nav"
  use:flashAnchor={{ anchor: "mobile-nav", hash: page.url.hash }}
  class="setting-block">
  <h2 class="setting-title mb-2">{m.settings_mobile_nav_bar_label()}</h2>
  <p class="text-dim v2:text-soft v2:mb-3 v2:text-[0.9375rem] text-sm">
    {m.settings_mobile_nav_bar_description({
      min: MOBILE_NAV_SHORTCUT_LIMITS.min,
      max: MOBILE_NAV_SHORTCUT_LIMITS.max,
    })}
  </p>

  <ul
    class="setting-rows"
    use:dragHandleZone={{
      items: dragItems,
      flipDurationMs,
      dropTargetStyle: {},
      transformDraggedElement: highlightDraggedShortcut,
      type: "mobile-shortcuts",
    }}
    onconsider={handleDndConsider}
    onfinalize={handleDndFinalize}>
    {#each dragItems as item (item.id)}
      {@const locked = item.id === REQUIRED_SHORTCUT}
      <li
        aria-label={item.label}
        class="py-1"
        animate:flip={{ duration: flipDurationMs, easing: cubicOut }}>
        <div
          class="mobile-shortcut v2:p-0 flex items-center gap-3 rounded-lg px-2 py-1.5"
          style:--drag-scale={reduced ? 1 : 1.02}
          style:--drag-duration={reduced ? "0ms" : "150ms"}
          data-dragging="false">
          {#if locked}
            <span class="btn-icon shrink-0" aria-hidden="true"></span>
          {:else}
            <span
              use:dragHandle
              aria-label={m.common_reorder()}
              class="btn-icon text-dim shrink-0 cursor-grab touch-none active:cursor-grabbing">
              <Icon name="grip" class="h-4 w-4" />
            </span>
          {/if}
          <Icon
            name={item.icon}
            class="v2:text-soft text-accent h-5 w-5 shrink-0" />
          <span class="min-w-0 flex-1 truncate font-semibold">
            {item.label}
            {#if locked}
              <span class="text-dim ml-1 text-xs font-normal">
                · {m.settings_nav_always_centered()}
              </span>
            {/if}
          </span>

          <button
            type="button"
            class="hover:bg-danger/10 hover:text-danger text-dim grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-30"
            aria-label={m.common_remove()}
            disabled={locked || !canRemove}
            title={locked
              ? m.settings_nav_library_cannot_remove()
              : !canRemove
                ? m.settings_nav_min_shortcuts({
                    min: MOBILE_NAV_SHORTCUT_LIMITS.min,
                  })
                : undefined}
            onclick={() => remove(item.id)}>
            <Icon name="x" class="h-4 w-4" />
          </button>
        </div>
      </li>
    {/each}
  </ul>

  {#if choices.length > 0}
    <div class="border-border v2:border-t-0 border-t pt-4">
      <p
        class="text-dim v2:text-sm v2:tracking-normal v2:normal-case mb-2 text-xs font-semibold tracking-wide uppercase">
        {m.common_add()}
      </p>
      <div class="flex flex-wrap gap-2">
        {#each choices as c (c.id)}
          <button
            type="button"
            class="chip inline-flex items-center gap-1.5 disabled:pointer-events-none disabled:opacity-40"
            disabled={!canAdd}
            title={!canAdd
              ? m.settings_nav_max_shortcuts({
                  max: MOBILE_NAV_SHORTCUT_LIMITS.max,
                })
              : undefined}
            onclick={() => add(c.id)}>
            <Icon name={c.icon} class="h-3.5 w-3.5" />
            {c.label}
          </button>
        {/each}
      </div>
      {#if !canAdd}
        <p class="text-dim mt-2 text-xs">
          {m.settings_nav_max_reached()}
        </p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .mobile-shortcut:global([data-dragging="true"]) {
    background: var(--surface);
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
</style>

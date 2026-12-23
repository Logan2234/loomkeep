<script lang="ts">
  import { type SelectOption } from "#lib/types/select-option.js";

  import { page } from "$app/state";
  import {
    accessibility,
    type ContrastPreference,
    type DensityPreference,
    type MotionPreference,
  } from "#lib/ui/accessibility.svelte.js";
  import { updateMe } from "#lib/api/auth.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import ThemePreview from "#lib/shell/ThemePreview.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { THEME_DEFINITIONS } from "#lib/constants/theme-definitions.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { languageOptions } from "#lib/shell/locales.js";
  import type { MobileDestination } from "#lib/shell/navigation.js";
  import {
    resolveBottomShortcuts,
    resolveShortcutChoices,
  } from "#lib/shell/navigation.js";
  import {
    NAV_STYLE_META,
    navStyle,
    type NavStyle,
  } from "#lib/shell/nav-style.svelte.js";
  import { mobileNav } from "#lib/shell/mobile-nav.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import {
    chatBubble,
    chatBubbleSettingShown,
  } from "#lib/shell/corner-launchers.svelte.js";
  import Switch from "#lib/ui/Switch.svelte";
  import SettingRow from "./SettingRow.svelte";
  import { getLocale, setLocale } from "#lib/paraglide/runtime.js";
  import {
    MOBILE_NAV_SHORTCUT_LIMITS,
    REQUIRED_SHORTCUT,
  } from "@loomkeep/shared/contracts";
  import { type Locale } from "@loomkeep/shared/catalog";
  import { dragHandle, dragHandleZone } from "svelte-dnd-action";
  import { flip } from "svelte/animate";
  import { cubicOut } from "svelte/easing";

  const eeLock = useEeLock();
  const navStyleLocked = $derived(eeLock.locked);
  const reduced = prefersReducedMotion();
  const flipDurationMs = $derived(reduced ? 0 : 220);

  const LOCALE_OPTIONS = languageOptions();

  const MOTION_OPTIONS: SelectOption<MotionPreference>[] = [
    { label: m.common_system(), value: "system" },
    { label: m.settings_accessibility_reduced_motion(), value: "reduce" },
  ];
  const CONTRAST_OPTIONS: SelectOption<ContrastPreference>[] = [
    { label: m.common_default(), value: "default" },
    { label: m.settings_accessibility_high_contrast(), value: "high" },
  ];
  const DENSITY_OPTIONS: SelectOption<DensityPreference>[] = [
    { label: m.settings_accessibility_density_compact(), value: "compact" },
    { label: m.common_default(), value: "default" },
    {
      label: m.settings_accessibility_density_comfortable(),
      value: "comfortable",
    },
  ];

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
  let dragItems: MobileDestination[] = $derived(selected);

  // Pinnable destinations not already in the bar.
  const choices = $derived(
    resolveShortcutChoices(gate).filter((d) => !selectedIds.includes(d.id)),
  );

  const canRemove = $derived(selected.length > MOBILE_NAV_SHORTCUT_LIMITS.min);
  const canAdd = $derived(selected.length < MOBILE_NAV_SHORTCUT_LIMITS.max);

  function save(next: string[]) {
    mobileNav.save(next);
  }

  // No error UI here: reload on success (setLocale's default) makes an
  // inline error dead on arrival anyway, and a failed save just leaves the
  // toggle showing the still-current (unsaved) locale.
  const saveLocaleMut = createApiMutation(() => ({
    mutate: (next: Locale) => updateMe({ locale: next }),
    onSuccess: (_data, next) => setLocale(next),
  }));

  function saveLocale(next: Locale) {
    if (saveLocaleMut.loading || auth.user?.locale === next) return;
    saveLocaleMut.mutate(next);
  }

  function handleDndConsider(e: CustomEvent<{ items: MobileDestination[] }>) {
    dragItems = e.detail.items;
  }

  function handleDndFinalize(e: CustomEvent<{ items: MobileDestination[] }>) {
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

<div class="space-y-4">
  <section class="inset-card divide-border divide-y">
    <div
      id="theme"
      use:flashAnchor={{ anchor: "theme", hash: page.url.hash }}
      class="p-5 md:p-6">
      <p class="font-semibold">
        {m.common_theme()}
      </p>
      <p class="text-dim mt-1 mb-3 text-sm">
        {m.settings_theme_description()}
      </p>
      <div class="flex gap-2">
        {#each THEME_DEFINITIONS as theme (theme.mode)}
          <ThemePreview {theme} />
        {/each}
      </div>
    </div>

    <div class="p-5 md:p-6">
      <SettingRow
        label={m.common_language()}
        description={m.settings_language_description()}
        anchor="language"
        mutation={saveLocaleMut}>
        {#snippet control()}
          <Combobox
            label={m.common_language()}
            options={LOCALE_OPTIONS}
            values={[auth.user?.locale ?? getLocale()]}
            disabled={saveLocaleMut.loading}
            onChange={([next]) => saveLocale(next as Locale)} />
        {/snippet}
      </SettingRow>
    </div>

    <div
      id="accessibility"
      use:flashAnchor={{ anchor: "accessibility", hash: page.url.hash }}
      class="p-5 md:p-6">
      <p class="font-semibold">{m.settings_accessibility_title()}</p>
      <p class="text-dim mt-1 text-sm">
        {m.settings_accessibility_description()}
      </p>

      <div class="mt-5 space-y-5">
        <div class="gap-3 sm:flex sm:items-center sm:justify-between">
          <div>
            <p class="font-semibold">
              {m.settings_accessibility_motion_title()}
            </p>
            <p class="text-dim mt-1 text-sm">
              {m.settings_accessibility_motion_description()}
            </p>
          </div>
          <div class="mt-3 sm:mt-0">
            <SegmentedControl
              label={m.settings_accessibility_motion_title()}
              options={MOTION_OPTIONS}
              value={accessibility.motion}
              onChange={(value) => accessibility.setMotion(value)} />
          </div>
        </div>

        <div class="gap-3 sm:flex sm:items-center sm:justify-between">
          <div>
            <p class="font-semibold">
              {m.settings_accessibility_contrast_title()}
            </p>
            <p class="text-dim mt-1 text-sm">
              {m.settings_accessibility_contrast_description()}
            </p>
          </div>
          <div class="mt-3 sm:mt-0">
            <SegmentedControl
              label={m.settings_accessibility_contrast_title()}
              options={CONTRAST_OPTIONS}
              value={accessibility.contrast}
              onChange={(value) => accessibility.setContrast(value)} />
          </div>
        </div>

        <div class="gap-3 sm:flex sm:items-center sm:justify-between">
          <div>
            <p class="font-semibold">
              {m.settings_accessibility_density_title()}
            </p>
            <p class="text-dim mt-1 text-sm">
              {m.settings_accessibility_density_description()}
            </p>
          </div>
          <div class="mt-3 sm:mt-0">
            <SegmentedControl
              label={m.settings_accessibility_density_title()}
              options={DENSITY_OPTIONS}
              value={accessibility.density}
              onChange={(value) => accessibility.setDensity(value)} />
          </div>
        </div>
      </div>
    </div>
  </section>

  <section
    id="home-layout"
    use:flashAnchor={{ anchor: "home-layout", hash: page.url.hash }}
    class="inset-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center md:p-6">
    <div class="min-w-0 flex-1">
      <p class="mb-2 font-semibold">
        {m.settings_home_layout_title()}
      </p>
      <p class="text-dim text-sm">{m.settings_home_layout_description()}</p>
    </div>
    <a
      href={isUiV2() ? "/app?customize" : "/app/settings/appearance/home"}
      class="btn btn-primary group shrink-0 gap-1.5 self-start sm:self-center">
      <Icon
        name="layout"
        class="h-4 w-4 transition-transform group-hover:scale-110" />
      {m.settings_home_layout_open()}
    </a>
  </section>

  <section
    id="nav-style"
    use:flashAnchor={{ anchor: "nav-style", hash: page.url.hash }}
    class="inset-card p-5 md:p-6">
    <p class="mb-2 font-semibold">
      {m.settings_nav_style_label()}
    </p>
    <p class="text-dim mb-3 text-sm">
      {m.settings_nav_style_description()}
    </p>
    <div class="grid gap-2 sm:grid-cols-3">
      {#each Object.entries(NAV_STYLE_META) as [id, meta] (id)}
        {@const locked = meta.premium && navStyleLocked}
        {#snippet styleButton()}
          <button
            type="button"
            disabled={locked}
            onclick={() => navStyle.set(id as NavStyle)}
            class="relative w-full rounded-xl border p-3 text-left transition-colors disabled:pointer-events-none disabled:opacity-50 {navStyle.choice ===
            id
              ? 'border-accent bg-accent/10 text-fg'
              : 'text-dim hover:bg-surface-2 border-border'}">
            <span class="text-fg text-sm font-semibold">{meta.label}</span>
            <span class="text-dim mt-1 block text-xs">{meta.blurb}</span>
          </button>
        {/snippet}
        {#if locked}
          <Tooltip text={m.premium_locked()}>
            {@render styleButton()}
            <PremiumLockBadge />
          </Tooltip>
        {:else}
          {@render styleButton()}
        {/if}
      {/each}
    </div>
  </section>

  {#if chatBubbleSettingShown()}
    <section class="inset-card p-5 md:p-6">
      <SettingRow
        anchor="chat-bubble"
        label={m.settings_chat_bubble()}
        description={m.settings_chat_bubble_desc()}>
        {#snippet control()}
          <Switch
            label={m.settings_chat_bubble()}
            checked={!chatBubble.hidden}
            onChange={(shown) => chatBubble.setHidden(!shown)} />
        {/snippet}
      </SettingRow>
    </section>
  {/if}

  <!-- The bottom bar only exists on a phone, and is kept on this device. -->
  {#if layout.compact}
    <section
      id="mobile-nav"
      use:flashAnchor={{ anchor: "mobile-nav", hash: page.url.hash }}
      class="inset-card p-5 md:p-6">
      <p class="mb-2 font-semibold">{m.settings_mobile_nav_bar_label()}</p>
      <p class="text-dim text-sm">
        {m.settings_mobile_nav_bar_description({
          min: MOBILE_NAV_SHORTCUT_LIMITS.min,
          max: MOBILE_NAV_SHORTCUT_LIMITS.max,
        })}
      </p>

      <ul
        class="divide-border divide-y"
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
              class="mobile-shortcut flex items-center gap-3 rounded-lg px-2 py-1.5"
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
              <Icon name={item.icon} class="text-accent h-5 w-5 shrink-0" />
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
        <div class="border-border border-t pt-4">
          <p
            class="text-dim mb-2 text-xs font-semibold tracking-wide uppercase">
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
  {/if}
</div>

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

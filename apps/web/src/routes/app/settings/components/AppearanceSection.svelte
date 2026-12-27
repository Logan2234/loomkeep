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
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import NavStylePreview from "#lib/shell/NavStylePreview.svelte";
  import PickedTick from "#lib/ui/PickedTick.svelte";
  import ThemePreview from "#lib/shell/ThemePreview.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { THEME_DEFINITIONS } from "#lib/constants/theme-definitions.js";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { languageOptions } from "#lib/shell/locales.js";
  import {
    NAV_STYLE_META,
    navStyle,
    type NavStyle,
  } from "#lib/shell/nav-style.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import {
    chatBubble,
    chatBubbleSettingShown,
  } from "#lib/shell/corner-launchers.svelte.js";
  import Switch from "#lib/ui/Switch.svelte";
  import MobileBarSetting from "./MobileBarSetting.svelte";
  import SettingRow from "./SettingRow.svelte";
  import { getLocale, setLocale } from "#lib/paraglide/runtime.js";
  import { type Locale } from "@loomkeep/shared/catalog";

  const eeLock = useEeLock();
  const navStyleLocked = $derived(eeLock.locked);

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
</script>

{#snippet language()}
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
{/snippet}

{#snippet navStyles()}
  <div class="grid gap-3 sm:grid-cols-3">
    {#each Object.entries(NAV_STYLE_META) as [id, meta] (id)}
      {@const locked = meta.premium && navStyleLocked}
      {#snippet styleButton()}
        <button
          type="button"
          disabled={locked}
          onclick={() => navStyle.set(id as NavStyle)}
          class="bg-surface hover:bg-surface-2 group relative h-full w-full rounded-[14px] border-2 border-transparent p-3 px-3 pt-3 pb-3.5 text-left transition-[background-color,border-color,translate,scale] duration-200 ease-out hover:-translate-y-0.75 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 {navStyle.choice ===
          id
            ? 'border-btn! text-fg'
            : 'text-dim '}">
          <NavStylePreview style={id as NavStyle} />
          {#if navStyle.choice === id}
            <PickedTick class="absolute top-5 right-5" />
          {/if}

          <span class="text-fg px-1 text-base font-semibold">
            {meta.label}
          </span>
          <span
            class="text-soft mt-0.5 block px-1 text-xs text-[0.9375rem] leading-snug">
            {meta.blurb}
          </span>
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
{/snippet}

{#snippet bubble()}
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
{/snippet}

<div class="flex flex-col gap-10">
  <section>
    <div
      id="theme"
      use:flashAnchor={{ anchor: "theme", hash: page.url.hash }}
      class="mb-3">
      <h2 class="setting-title mb-3">{m.common_theme()}</h2>
      <div class="setting-panel flex gap-4 max-sm:gap-3">
        {#each THEME_DEFINITIONS as theme (theme.mode)}
          <ThemePreview {theme} class="flex-1" />
        {/each}
      </div>
    </div>
    <div class="setting-rows">{@render language()}</div>
  </section>

  <section>
    <div
      id="nav-style"
      use:flashAnchor={{ anchor: "nav-style", hash: page.url.hash }}>
      <h2 class="setting-title">{m.settings_navigation_title()}</h2>
      <p class="text-soft mt-0.5 mb-3.5 text-[0.9375rem]">
        {m.settings_navigation_description()}
      </p>
      {@render navStyles()}
    </div>
    <div class="setting-rows mt-3">
      <SettingRow
        anchor="home-layout"
        label={m.settings_home_layout_title()}
        description={m.settings_home_layout_description()}>
        {#snippet control()}
          <a href="/app?customize" class="btn btn-ghost">
            <Icon name="layout" class="h-4 w-4" />
            {m.settings_home_layout_open()}
          </a>
        {/snippet}
      </SettingRow>
      {#if chatBubbleSettingShown()}{@render bubble()}{/if}
    </div>
  </section>

  {#if layout.compact}<MobileBarSetting />{/if}

  <section
    id="accessibility"
    use:flashAnchor={{ anchor: "accessibility", hash: page.url.hash }}>
    <h2 class="setting-title mb-3">{m.settings_reading_comfort()}</h2>
    <div class="setting-rows">
      <SettingRow
        label={m.settings_accessibility_density_title()}
        description={m.settings_accessibility_density_description()}>
        {#snippet control()}
          <SegmentedControl
            label={m.settings_accessibility_density_title()}
            options={DENSITY_OPTIONS}
            value={accessibility.density}
            onChange={(value) => accessibility.setDensity(value)} />
        {/snippet}
      </SettingRow>
      <SettingRow
        label={m.settings_accessibility_contrast_title()}
        description={m.settings_accessibility_contrast_description()}>
        {#snippet control()}
          <SegmentedControl
            label={m.settings_accessibility_contrast_title()}
            options={CONTRAST_OPTIONS}
            value={accessibility.contrast}
            onChange={(value) => accessibility.setContrast(value)} />
        {/snippet}
      </SettingRow>
      <SettingRow
        label={m.settings_accessibility_motion_title()}
        description={m.settings_accessibility_motion_description()}>
        {#snippet control()}
          <SegmentedControl
            label={m.settings_accessibility_motion_title()}
            options={MOTION_OPTIONS}
            value={accessibility.motion}
            onChange={(value) => accessibility.setMotion(value)} />
        {/snippet}
      </SettingRow>
    </div>
  </section>
</div>

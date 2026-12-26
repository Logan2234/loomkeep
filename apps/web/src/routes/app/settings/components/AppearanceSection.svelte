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
  <div class="v2:gap-3 grid gap-2 sm:grid-cols-3">
    {#each Object.entries(NAV_STYLE_META) as [id, meta] (id)}
      {@const locked = meta.premium && navStyleLocked}
      {#snippet styleButton()}
        <button
          type="button"
          disabled={locked}
          onclick={() => navStyle.set(id as NavStyle)}
          class="v2:border-2 v2:border-transparent v2:bg-surface v2:h-full v2:rounded-[14px] v2:pt-3 v2:pb-3.5 v2:px-3 v2:transition-[background-color,border-color,translate,scale] v2:duration-200 v2:ease-out v2:hover:-translate-y-0.75 v2:hover:bg-surface-2 v2:active:scale-[0.97] group relative w-full rounded-xl border p-3 text-left transition-colors disabled:pointer-events-none disabled:opacity-50 {navStyle.choice ===
          id
            ? 'v2:border-btn! border-accent bg-accent/10 text-fg'
            : 'text-dim hover:bg-surface-2 border-border'}">
          {#if isUiV2()}
            <NavStylePreview style={id as NavStyle} />
            {#if navStyle.choice === id}
              <PickedTick class="absolute top-5 right-5" />
            {/if}
          {/if}
          <span class="text-fg v2:text-base v2:px-1 text-sm font-semibold">
            {meta.label}
          </span>
          <span
            class="text-dim v2:text-soft v2:mt-0.5 v2:px-1 v2:text-[0.9375rem] v2:leading-snug mt-1 block text-xs">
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

{#if isUiV2()}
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
{:else}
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
        {@render language()}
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
        href="/app/settings/appearance/home"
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
      class="setting-block">
      <p class="mb-2 font-semibold">
        {m.settings_nav_style_label()}
      </p>
      <p class="text-dim mb-3 text-sm">
        {m.settings_nav_style_description()}
      </p>
      {@render navStyles()}
    </section>

    {#if chatBubbleSettingShown()}
      <section class="setting-block">
        {@render bubble()}
      </section>
    {/if}

    <!-- The bottom bar only exists on a phone, and is kept on this device. -->
    {#if layout.compact}
      <MobileBarSetting />
    {/if}
  </div>
{/if}

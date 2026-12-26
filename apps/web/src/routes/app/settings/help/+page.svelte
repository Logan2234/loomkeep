<script lang="ts">
  import { updateMe } from "#lib/api/auth.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    CHANGELOG_URL,
    DOCS_URL,
    FEEDBACK_BUG_REPORTS_URL,
    FEEDBACK_FEATURE_REQUESTS_URL,
    ROADMAP_URL,
    STATUS_URL,
  } from "#lib/constants/external-links.js";
  import { onboardingReplay } from "#lib/onboarding/onboarding-replay.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { feedbackBoardUrl } from "#lib/shell/corner-launchers.svelte.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { page } from "$app/state";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SettingRow from "../components/SettingRow.svelte";
  import SettingsSection from "../components/SettingsSection.svelte";
  import HelpBlocks from "./components/HelpBlocks.svelte";

  const LINKS = $derived([
    {
      anchor: "help-idea",
      href: FEEDBACK_FEATURE_REQUESTS_URL,
      icon: "sparkles" as const,
      label: m.common_suggest_idea(),
    },
    {
      anchor: "help-bug",
      href: FEEDBACK_BUG_REPORTS_URL,
      icon: "flag" as const,
      label: m.common_report_bug(),
    },
    {
      anchor: "help-roadmap",
      href: ROADMAP_URL,
      icon: "gauge" as const,
      label: m.settings_help_roadmap(),
    },
    {
      anchor: "help-changelog",
      href: CHANGELOG_URL,
      icon: "list" as const,
      label: m.settings_help_changelog(),
    },
    {
      anchor: "help-docs",
      href: `${DOCS_URL}/guide/`,
      icon: "book-open" as const,
      label: m.settings_help_docs(),
    },
    {
      anchor: "help-faq",
      href: `${DOCS_URL}/guide/faq/`,
      icon: "question" as const,
      label: m.settings_help_faq(),
    },
    // The status page is loomkeep.app's own; a self-host has its admin.
    ...(isHostedInstance()
      ? [
          {
            anchor: "help-status",
            href: STATUS_URL,
            icon: "activity" as const,
            label: m.settings_help_status(),
          },
        ]
      : appConfig.supportEmail
        ? [
            {
              anchor: "help-contact",
              href: `mailto:${appConfig.supportEmail}`,
              icon: "message" as const,
              label: m.settings_help_contact_admin(),
            },
          ]
        : []),
  ]);

  function openChat() {
    window.Quackback?.("open");
  }

  const feedbackWidgetMut = createApiMutation(() => ({
    mutate: (feedbackWidget: boolean) => updateMe({ feedbackWidget }),
    errorToast: true,
  }));
</script>

<SettingsSection slug="help">
  {#if isUiV2()}
    <HelpBlocks />
  {:else}
    <div class="space-y-3">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {#each LINKS as link (link.href)}
          <a
            id={link.anchor}
            use:flashAnchor={{ anchor: link.anchor, hash: page.url.hash }}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            class="inset-card hover:border-accent hover:bg-surface-2 flex items-center gap-2.5 p-4 text-sm font-semibold transition-[border-color,background-color]">
            <Icon name={link.icon} class="text-accent h-4 w-4 shrink-0" />
            {link.label}
          </a>
        {/each}
      </div>

      {#if feedbackBoardUrl && auth.user}
        {@const user = auth.user}
        <div class="inset-card p-4 md:p-5">
          <SettingRow
            anchor="feedback-widget"
            label={m.settings_feedback_widget()}
            description={m.settings_feedback_widget_desc()}
            mutation={feedbackWidgetMut}>
            {#snippet control()}
              <Switch
                label={m.settings_feedback_widget()}
                checked={user.feedbackWidget}
                onChange={(value) => feedbackWidgetMut.mutate(value)} />
            {/snippet}
          </SettingRow>
        </div>
      {/if}

      <!-- The chat is the feedback board's: nothing to open without one. -->
      {#if feedbackBoardUrl}
        <section
          id="help-chat"
          use:flashAnchor={{ anchor: "help-chat", hash: page.url.hash }}
          class="setting-block">
          <h2 class="setting-title flex items-center gap-2">
            <Icon name="message" class="text-accent h-4 w-4" />
            {m.settings_help_chat_title()}
          </h2>
          <p class="text-dim mb-3 text-sm">
            {m.settings_help_chat_body()}
          </p>
          <button class="btn btn-ghost" onclick={openChat}>
            {m.settings_help_chat_title()}
          </button>
        </section>
      {/if}

      <button
        type="button"
        id="help-onboarding"
        use:flashAnchor={{ anchor: "help-onboarding", hash: page.url.hash }}
        class="inset-card hover:border-accent hover:bg-surface-2 flex w-full items-center gap-3 p-4 text-left transition-[border-color,background-color]"
        onclick={() => (onboardingReplay.active = true)}>
        <Icon name="play" class="text-accent h-4 w-4 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="text-sm font-semibold">
            {m.settings_help_onboarding_title()}
          </span>
          <span class="text-dim block text-xs">
            {m.settings_help_onboarding_hint()}
          </span>
        </span>
        <Icon name="chevron-right" class="text-dim h-4 w-4 shrink-0" />
      </button>

      <a
        id="help-shortcuts"
        use:flashAnchor={{ anchor: "help-shortcuts", hash: page.url.hash }}
        href="/app/settings/help/shortcuts"
        class="inset-card hover:border-accent hover:bg-surface-2 hidden items-center gap-3 p-4 transition-[border-color,background-color] md:flex">
        <Icon name="keyboard" class="text-accent h-4 w-4 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-semibold">
            {m.settings_shortcuts_title()}
          </span>
          <span class="text-dim block text-xs">
            {m.settings_shortcuts_link_hint()}
          </span>
        </span>
        <Icon name="chevron-right" class="text-dim h-4 w-4 shrink-0" />
      </a>
    </div>
  {/if}
</SettingsSection>

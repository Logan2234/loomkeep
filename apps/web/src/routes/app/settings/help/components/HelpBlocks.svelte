<script lang="ts">
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import { page } from "$app/state";
  import { deviceName } from "#lib/admin/device-name.js";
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
  import type { IconName } from "#lib/types/icon-name.js";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import BlockRow from "../../components/BlockRow.svelte";

  // By what one comes for: to write, to find an answer, to follow the project.
  const WRITE = $derived<
    {
      anchor: string;
      icon: IconName;
      tint: string;
      title: string;
      detail: string;
      href?: string;
      onclick?: () => void;
    }[]
  >([
    {
      anchor: "help-bug",
      icon: "flag",
      tint: "var(--danger)",
      title: m.common_report_bug(),
      detail: m.settings_help_bug_hint(),
      href: FEEDBACK_BUG_REPORTS_URL,
    },
    {
      anchor: "help-idea",
      icon: "sparkles",
      tint: "var(--accent)",
      title: m.common_suggest_idea(),
      detail: m.settings_help_idea_hint(),
      href: FEEDBACK_FEATURE_REQUESTS_URL,
    },
    // The chat is the feedback board's: nothing to open without one.
    ...(feedbackBoardUrl
      ? [
          {
            anchor: "help-chat",
            icon: "message" as const,
            tint: "var(--success)",
            title: m.settings_help_chat_title(),
            detail: m.settings_help_chat_hint(),
            onclick: () => window.Quackback?.("open"),
          },
        ]
      : []),
  ]);

  const copied = new CopyFeedback();
  $effect(() => () => copied.reset());
  const technical = $derived(
    m.settings_help_technical({
      version: appConfig.version ?? "",
      device: deviceName(navigator.userAgent),
    }),
  );

  const feedbackWidgetMut = createApiMutation(() => ({
    mutate: (feedbackWidget: boolean) => updateMe({ feedbackWidget }),
    errorToast: true,
  }));

  const BLOCK = "setting-rows";
  const TITLE = "font-display mt-9 mb-3 text-xl font-bold";
</script>

<div
  class="grid gap-3 {WRITE.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}">
  {#each WRITE as action (action.anchor)}
    <svelte:element
      this={action.href ? "a" : "button"}
      id={action.anchor}
      use:flashAnchor={{ anchor: action.anchor, hash: page.url.hash }}
      role={undefined}
      type={action.href ? undefined : "button"}
      href={action.href}
      target={action.href ? "_blank" : undefined}
      rel={action.href ? "noopener noreferrer" : undefined}
      onclick={action.onclick}
      class="group/tile bg-surface hover:bg-surface-2 flex items-center gap-4 rounded-2xl p-4.5 text-left transition-[background-color,transform] duration-150 active:scale-[0.98] motion-reduce:transition-none md:block">
      <span
        class="grid h-11.5 w-11.5 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover/tile:scale-108 group-hover/tile:-rotate-4 motion-reduce:transition-none"
        style:color={action.tint}
        style:background="color-mix(in srgb, {action.tint} 15%, transparent)">
        <Icon name={action.icon} class="h-6 w-6" />
      </span>
      <span class="min-w-0 flex-1 md:mt-4 md:block">
        <span class="flex items-center gap-2 text-[1.0625rem] font-semibold">
          <span class="flex-1">{action.title}</span>
          <Icon
            name={action.href ? "external" : "chevron-right"}
            class="text-dim h-4 w-4 shrink-0" />
        </span>
        <span class="text-soft mt-0.5 block text-[0.9375rem]">
          {action.detail}
        </span>
      </span>
    </svelte:element>
  {/each}
</div>

{#if appConfig.version}
  <p class="text-soft mt-3 flex items-center gap-4 px-1 text-[0.9375rem]">
    <span class="flex-1">
      {m.settings_help_technical_hint({ info: technical })}
    </span>
    <button
      type="button"
      class="link-accent shrink-0"
      onclick={() => copied.copy(technical, true)}>
      <CopyLabel
        copied={!!copied.value}
        label={m.common_copy()}
        copiedLabel={m.common_copied()} />
    </button>
  </p>
{/if}

<h2 class={TITLE}>{m.settings_help_answers()}</h2>
<div class={BLOCK}>
  <BlockRow
    anchor="help-docs"
    icon="book-open"
    title={m.settings_help_docs()}
    detail={m.settings_help_docs_hint()}
    href="{DOCS_URL}/guide/" />
  <BlockRow
    anchor="help-faq"
    icon="question"
    title={m.settings_help_faq()}
    detail={m.settings_help_faq_hint()}
    href="{DOCS_URL}/guide/faq/" />
  <BlockRow
    class="max-md:hidden"
    anchor="help-shortcuts"
    icon="keyboard"
    title={m.settings_shortcuts_title()}
    detail={m.settings_help_shortcuts_hint()}
    href="/app/settings/help/shortcuts" />
  <BlockRow
    anchor="help-onboarding"
    icon="play"
    title={m.settings_help_onboarding_title()}
    detail={m.settings_help_onboarding_hint()}
    onclick={() => (onboardingReplay.active = true)} />
</div>

<h2 class={TITLE}>{m.settings_help_follow()}</h2>
<div class={BLOCK}>
  <BlockRow
    anchor="help-changelog"
    icon="list"
    title={m.settings_help_changelog()}
    detail={appConfig.version
      ? m.settings_help_changelog_hint({ version: appConfig.version })
      : undefined}
    href={CHANGELOG_URL} />
  <BlockRow
    anchor="help-roadmap"
    icon="gauge"
    title={m.settings_help_roadmap()}
    detail={m.settings_help_roadmap_hint()}
    href={ROADMAP_URL} />
  <!-- The status page is loomkeep.app's own; a self-host has its admin. -->
  {#if isHostedInstance()}
    <BlockRow
      anchor="help-status"
      icon="activity"
      title={m.settings_help_status()}
      detail={m.settings_help_status_hint()}
      href={STATUS_URL} />
  {:else if appConfig.supportEmail}
    <BlockRow
      anchor="help-contact"
      icon="mail"
      title={m.settings_help_contact_admin()}
      detail={appConfig.supportEmail}
      href="mailto:{appConfig.supportEmail}" />
  {/if}
</div>

{#if feedbackBoardUrl && auth.user}
  {@const user = auth.user}
  <div class="{BLOCK} mt-3.5">
    <BlockRow
      anchor="feedback-widget"
      icon="message"
      title={m.settings_feedback_widget()}
      detail={m.settings_help_widget_hint()}>
      {#snippet aside()}
        <Switch
          label={m.settings_feedback_widget()}
          checked={user.feedbackWidget}
          onChange={(value) => feedbackWidgetMut.mutate(value)} />
      {/snippet}
    </BlockRow>
  </div>
{/if}

<script lang="ts">
  import { appConfig } from "#lib/shell/config.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { isAppleKeyboard, modKeyLabel } from "#lib/ui/mod-key.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { settingsShortcutLabel } from "../../keyboard-navigation";
  import { SETTINGS_SECTIONS } from "../../nav";
  import { isSectionVisible } from "../../section-visibility";

  interface Shortcut {
    icon?: IconName;
    label: string;
    keys: string[];
  }

  const mod = modKeyLabel();
  const alt = isAppleKeyboard() ? "⌥" : "Alt";
  const esc = m.settings_shortcuts_escape();

  const GENERAL_SHORTCUTS: Shortcut[] = [
    {
      icon: "search",
      label: m.settings_shortcuts_search(),
      keys: [`${mod} K`],
    },
    { icon: "x", label: m.settings_shortcuts_clear_search(), keys: [esc] },
  ];
  const SEARCH_SHORTCUTS: Shortcut[] = [
    {
      icon: "search",
      label: m.settings_shortcuts_search_switch_domain(),
      keys: ["Tab", "⇧ Tab"],
    },
    {
      icon: "x",
      label: m.settings_shortcuts_search_leave_field(),
      keys: [esc],
    },
  ];
  const LIBRARY_SHORTCUTS: Shortcut[] = [
    {
      icon: "rows",
      label: m.settings_shortcuts_library_move(),
      keys: ["J", "K"],
    },
    {
      icon: "chevron-right",
      label: m.settings_shortcuts_library_open(),
      keys: ["↵"],
    },
    {
      icon: "check",
      label: m.settings_shortcuts_library_select(),
      keys: ["X"],
    },
    {
      icon: "check",
      label: m.settings_shortcuts_library_range(),
      keys: ["⇧ X"],
    },
    {
      icon: "check",
      label: m.settings_shortcuts_library_select_all(),
      keys: ["⇧ A"],
    },
    { icon: "x", label: m.settings_shortcuts_library_exit(), keys: [esc] },
  ];
  const VIEWER_SHORTCUTS: Shortcut[] = [
    { icon: "chevron-left", label: m.common_image_previous(), keys: ["←"] },
    { icon: "chevron-right", label: m.common_image_next(), keys: ["→"] },
    { icon: "x", label: m.settings_shortcuts_viewer_close(), keys: [esc] },
  ];
  const MENTION_SHORTCUTS: Shortcut[] = [
    { label: m.settings_shortcuts_mentions_previous(), keys: ["↑"] },
    { label: m.settings_shortcuts_mentions_next(), keys: ["↓"] },
    { label: m.settings_shortcuts_mentions_choose(), keys: ["↵", "Tab"] },
    { label: m.settings_shortcuts_mentions_close(), keys: [esc] },
  ];
  const OVERLAY_SHORTCUTS: Shortcut[] = [
    { icon: "x", label: m.settings_shortcuts_overlays_close(), keys: [esc] },
  ];
  // Messages: what the composer and the conversation list answer to.
  const CHAT_SHORTCUTS: Shortcut[] = [
    { icon: "send", label: m.settings_shortcuts_chat_send(), keys: ["↵"] },
    {
      icon: "rows",
      label: m.settings_shortcuts_chat_newline(),
      keys: ["⇧ ↵"],
    },
    {
      icon: "edit",
      label: m.settings_shortcuts_chat_bold(),
      keys: [`${mod} B`],
    },
    {
      icon: "edit",
      label: m.settings_shortcuts_chat_italic(),
      keys: [`${mod} I`],
    },
    {
      icon: "edit",
      label: m.settings_shortcuts_chat_strike(),
      keys: [`${mod} ⇧ X`],
    },
    {
      icon: "edit",
      label: m.settings_shortcuts_chat_code(),
      keys: [`${mod} E`],
    },
    {
      icon: "eye-off",
      label: m.settings_shortcuts_chat_spoiler(),
      keys: [`${mod} ⇧ S`],
    },
    {
      icon: "book-open",
      label: m.settings_shortcuts_chat_commands(),
      keys: ["/"],
    },
    {
      icon: "search",
      label: m.settings_shortcuts_chat_mention(),
      keys: ["#"],
    },
    {
      icon: "edit",
      label: m.settings_shortcuts_chat_edit_last(),
      keys: ["↑"],
    },
    {
      icon: "search",
      label: m.chat_search_messages(),
      keys: [`${mod} F`],
    },
    {
      icon: "message",
      label: m.settings_shortcuts_chat_switch(),
      keys: [`${alt} ↑`, `${alt} ↓`],
    },
    {
      icon: "x",
      label: m.settings_shortcuts_chat_escape(),
      keys: [esc],
    },
  ];

  // Same filter as the settings layout's own Alt+N handler — a hidden
  // section (social off, or its domain off) isn't reachable by its shortcut
  // either, so it has no business appearing here.
  const visibleSections = $derived(SETTINGS_SECTIONS.filter(isSectionVisible));
  const sectionShortcuts = $derived(
    visibleSections.flatMap((section, index): Shortcut[] => {
      const shortcut = settingsShortcutLabel(index + 1);
      return shortcut
        ? [{ icon: section.icon, label: section.label, keys: [shortcut] }]
        : [];
    }),
  );
</script>

<svelte:head>
  <title>{m.settings_shortcuts_title()} · {m.common_loomkeep()}</title>
</svelte:head>

<div class="max-w-3xl">
  <PageHeader
    icon="keyboard"
    title={m.settings_shortcuts_title()}
    back="/app/settings/help"
    class="mb-6" />

  {@render list(null, GENERAL_SHORTCUTS)}
  {@render list(m.common_search(), SEARCH_SHORTCUTS)}
  {@render list(m.common_libraries(), LIBRARY_SHORTCUTS)}
  {@render list(m.settings_shortcuts_viewer_title(), VIEWER_SHORTCUTS)}
  {#if appConfig.socialEnabled}
    {@render list(m.settings_shortcuts_mentions_title(), MENTION_SHORTCUTS)}
  {/if}
  {@render list(m.settings_shortcuts_overlays_title(), OVERLAY_SHORTCUTS)}
  {#if appConfig.chatEnabled}
    {@render list(m.settings_chat_title(), CHAT_SHORTCUTS, "py-2.5")}
  {/if}
  {@render list(m.settings_shortcuts_jump_title(), sectionShortcuts, "py-2.5")}
</div>

{#snippet list(
  title: string | null,
  shortcuts: Shortcut[],
  rowPadding = "py-3",
)}
  {#if title}
    <h2
      class="text-dim v2:font-display v2:text-fg v2:mt-10 v2:text-xl v2:font-bold mb-2 text-sm font-semibold">
      {title}
    </h2>
  {/if}
  <section class="setting-block setting-rows mb-4 last:mb-0">
    {#each shortcuts as { icon, label, keys } (label)}
      <div
        class="flex items-center justify-between gap-4 first:pt-0 last:pb-0 {rowPadding}">
        <span class="flex items-center gap-3">
          {#if icon}
            <Icon name={icon} class="text-dim h-4 w-4 shrink-0" />
          {/if}
          <span class="font-semibold">{label}</span>
        </span>
        <span class="flex items-center gap-1">
          {#each keys as key (key)}
            <kbd
              class="border-border text-dim rounded border px-1.5 py-0.5 font-mono text-xs whitespace-nowrap">
              {key}
            </kbd>
          {/each}
        </span>
      </div>
    {/each}
  </section>
{/snippet}

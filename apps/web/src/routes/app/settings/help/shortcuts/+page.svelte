<script lang="ts">
  import { appConfig } from "#lib/shell/config.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import KeyCap from "#lib/ui/KeyCap.svelte";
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

  const v2 = isUiV2();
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
        ? [
            {
              icon: section.icon,
              label: section.label,
              // One cap per key: "Alt ⇧1" is three of them.
              keys: [v2 ? shortcut.replace(/⇧(?=\S)/, "⇧ ") : shortcut],
            },
          ]
        : [];
    }),
  );

  /** Two neighbours that do one thing both ways, on one line. */
  const paired = (label: string, [a, b]: Shortcut[]): Shortcut => ({
    label,
    keys: [...a.keys, ...b.keys],
  });
  const groups = $derived(
    [
      {
        title: m.settings_shortcuts_everywhere(),
        shortcuts: [...GENERAL_SHORTCUTS, ...OVERLAY_SHORTCUTS],
      },
      { title: m.common_libraries(), shortcuts: LIBRARY_SHORTCUTS },
      { title: m.common_search(), shortcuts: SEARCH_SHORTCUTS },
      {
        title: m.settings_shortcuts_viewer_title(),
        shortcuts: [
          paired(m.settings_shortcuts_viewer_move(), VIEWER_SHORTCUTS),
          ...VIEWER_SHORTCUTS.slice(2),
        ],
      },
      appConfig.chatEnabled && {
        title: m.settings_chat_title(),
        shortcuts: CHAT_SHORTCUTS,
      },
      appConfig.socialEnabled && {
        title: m.settings_shortcuts_mentions_title(),
        shortcuts: [
          paired(m.settings_shortcuts_mentions_move(), MENTION_SHORTCUTS),
          ...MENTION_SHORTCUTS.slice(2),
        ],
      },
      {
        title: m.settings_shortcuts_jump_title(),
        shortcuts: sectionShortcuts,
      },
    ].filter((group) => !!group),
  );

  // Pressing a shortcut here lights the lines it is on.
  const NAMES: Record<string, string> = {
    Escape: esc,
    Enter: "↵",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  };
  let lit = $state("");
  // It stays lit a moment once released, long enough to be found.
  let fading: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(fading));

  // The caps go down one by one, before the shortcut is whole.
  let held = $state<string[]>([]);
  const MODIFIERS: Record<string, string> = {
    Shift: "⇧",
    Control: mod,
    Meta: mod,
    Alt: alt,
  };

  function light(event: KeyboardEvent) {
    const cap =
      MODIFIERS[event.key] ??
      /^Digit(\d)$/.exec(event.code)?.[1] ??
      NAMES[event.key] ??
      (event.key === "Tab" ? "Tab" : event.key.toUpperCase());
    if (!held.includes(cap)) held = [...held, cap];
    if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
    clearTimeout(fading);
    // The digit's key rather than what it types: "&" on a French keyboard.
    const digit = /^Digit(\d)$/.exec(event.code)?.[1];
    lit = [
      (event.ctrlKey || event.metaKey) && mod,
      event.altKey && alt,
      // "/" and "#" may themselves need Shift: they are what they print.
      event.shiftKey && !["/", "#"].includes(event.key) && "⇧",
      digit ?? NAMES[event.key] ?? event.key.toUpperCase(),
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/ TAB$|^TAB$/, (tab) => tab.replace("TAB", "Tab"));
  }
</script>

<svelte:head>
  <title>{m.settings_shortcuts_title()} · {m.common_loomkeep()}</title>
</svelte:head>

<svelte:window
  onkeydown={v2 ? light : undefined}
  onkeyup={() => {
    held = [];
    fading = setTimeout(() => (lit = ""), 700);
  }}
  onblur={() => (held = [])} />

<div class="v2:max-w-4xl max-w-3xl">
  <PageHeader
    icon="keyboard"
    title={m.settings_shortcuts_title()}
    back="/app/settings/help"
    class="mb-6" />

  {#if v2}
    <p class="text-soft -mt-2 mb-7">{m.settings_shortcuts_try()}</p>
    <div class="gap-6 lg:columns-2">
      {#each groups as group (group.title)}
        <section class="mb-7 break-inside-avoid">
          <h2 class="font-display mb-2.5 text-xl font-bold">{group.title}</h2>
          <dl class="bg-surface rounded-2xl p-1">
            {#each group.shortcuts as { label, keys } (label)}
              {@const on = keys.includes(lit)}
              <div
                class="ruled-row flex min-h-11.5 items-center justify-between gap-4 px-3 py-1.5 transition-colors duration-150 {on
                  ? 'bg-surface-2'
                  : ''}">
                <dt>{label}</dt>
                <dd class="flex shrink-0 items-center gap-1.5">
                  {#each keys as combo, i (combo)}
                    {#if i > 0}
                      <span class="text-dim text-sm">{m.common_or()}</span>
                    {/if}
                    <span class="flex gap-1">
                      {#each combo.split(" ") as key (key)}
                        <KeyCap
                          label={key}
                          lit={combo === lit}
                          down={held.includes(key)} />
                      {/each}
                    </span>
                  {/each}
                </dd>
              </div>
            {/each}
          </dl>
        </section>
      {/each}
    </div>
  {:else}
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
    {@render list(
      m.settings_shortcuts_jump_title(),
      sectionShortcuts,
      "py-2.5",
    )}
  {/if}
</div>

{#snippet list(
  title: string | null,
  shortcuts: Shortcut[],
  rowPadding = "py-3",
)}
  {#if title}
    <h2 class="text-dim mb-2 text-sm font-semibold">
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

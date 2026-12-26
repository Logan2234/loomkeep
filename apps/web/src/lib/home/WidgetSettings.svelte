<script lang="ts">
  // What a widget lets one choose, beyond its size and place. Nothing is kept
  // here: each choice is applied as it is made, and undone from the editor.
  import type {
    HomeWidgetBody,
    HomeWidgetConfigBody,
  } from "#lib/api/generated/contracts.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { leaderboardPeriodOptions } from "#lib/constants/leaderboard-labels.js";
  import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";
  import { PHONE_DISPLAY_TYPES } from "#lib/home/phone-layout.js";
  import { DEFAULT_QUICK_LINKS } from "#lib/home/quick-links.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import NoteEditor from "#lib/library/NoteEditor.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import {
    HOME_LAYOUT_LIMITS,
    type HomeWidgetDisplay,
    type HomeWidgetSort,
  } from "@loomkeep/shared/contracts";
  import type { MediaType } from "@loomkeep/shared/enums";
  import { onDestroy, type Snippet, untrack } from "svelte";
  import ChoiceRows from "./config/ChoiceRows.svelte";
  import DisplayChoice from "./config/DisplayChoice.svelte";
  import FilterChips from "./config/FilterChips.svelte";
  import LinksEditor from "./config/LinksEditor.svelte";
  import ListChoice from "./config/ListChoice.svelte";
  import ViewChoice from "./config/ViewChoice.svelte";

  let {
    widget,
    phone = false,
    onchange,
  }: {
    widget: Pick<HomeWidgetBody, "type" | "config">;
    /** From the phone's editor: works widgets also choose posters or rows. */
    phone?: boolean;
    onchange: (config: HomeWidgetConfigBody) => void;
  } = $props();

  const WIDE =
    "w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-2 [--track:var(--bg)]";
  const DIVIDER_TITLE_LENGTH = 60;
  /** Writing is applied once it pauses, one step to undo rather than one a key. */
  const TYPING_PAUSE_MS = 600;

  const type = $derived(widget.type);
  const def = $derived(HOME_WIDGETS[type]);
  const config = $derived<HomeWidgetConfigBody>(widget.config ?? {});
  const change = (part: HomeWidgetConfigBody) =>
    onchange({ ...$state.snapshot(config), ...part });

  const displays = $derived<HomeWidgetDisplay[]>([
    ...(type === "toWatch" ? ["featured" as const] : []),
    "posters",
    ...(phone ? ["rows" as const] : []),
  ]);
  const choosesDisplay = $derived(
    type === "toWatch" || (phone && PHONE_DISPLAY_TYPES.includes(type)),
  );

  function setDisplay(display: HomeWidgetDisplay) {
    const { display: _, ...rest } = $state.snapshot(config);
    // Off a phone, "posters" stays unsaid: the size turns them into rows.
    onchange(phone || display === "featured" ? { ...rest, display } : rest);
  }

  const TYPE_ICONS: Record<MediaType, IconName> = {
    MOVIE: "clapperboard",
    SERIES: "tv",
    ANIME: "star",
  };
  const mediaTypes = MEDIA_TYPE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
    icon: TYPE_ICONS[option.value],
  }));
  const domains = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter((d) => !DOMAINS[d].comingSoon && isDomainEnabled(d))
      .map((d) => ({
        value: d,
        label: DOMAINS[d].label,
        icon: DOMAINS[d].icon,
      })),
  );

  // Lists sort by their own dates; works by when they were added, and
  // "progress" is a game's playtime or a book's page.
  const SORT_LABELS = $derived<Partial<Record<HomeWidgetSort, () => string>>>(
    type === "myLists"
      ? {
          recent: m.lists_sort_updated,
          created: m.lists_sort_created,
          size: m.lists_sort_count,
          title: m.common_name,
        }
      : {
          recent: m.library_sort_added,
          title: m.common_title,
          progress:
            type === "gamesPlaying" ? m.game_playtime : m.home_config_progress,
        },
  );
  const sorts = $derived(
    (def.sorts ?? []).map((value) => ({
      value,
      label: SORT_LABELS[value]?.() ?? value,
    })),
  );
  const sort = $derived(config.sort ?? def.sorts?.[0] ?? "recent");
  /** Up to here they stand side by side, in the panel as on a phone. */
  const SIDE_BY_SIDE = 3;

  const stored = $derived(config.text ?? "");
  let text = $state(untrack(() => stored));
  let sent = untrack(() => stored);
  let pause: ReturnType<typeof setTimeout> | undefined;

  // Undone from the editor's bar: the field follows.
  $effect(() => {
    if (stored === sent) return;
    sent = stored;
    text = stored;
  });

  function sendText() {
    clearTimeout(pause);
    const next = type === "dividerHorizontal" ? text.trim() : text;
    if (next === sent || next.length > HOME_LAYOUT_LIMITS.noteLength) return;
    sent = next;
    change({ text: next });
  }
  $effect(() => {
    if (text === sent) return;
    pause = setTimeout(sendText, TYPING_PAUSE_MS);
    return () => clearTimeout(pause);
  });
  onDestroy(sendText);
</script>

{#snippet part(title: string, control: Snippet)}
  <div>
    <h4 class="text-dim mb-2 text-sm font-semibold">{title}</h4>
    {@render control()}
  </div>
{/snippet}

<div class="grid gap-5">
  {#if choosesDisplay}
    {#snippet display()}
      <DisplayChoice
        choices={displays}
        value={config.display ?? "posters"}
        onchange={setDisplay} />
    {/snippet}
    {@render part(m.home_config_display_legend(), display)}
  {/if}

  {#if type === "toWatch" || type === "tonightPick"}
    {#snippet types()}
      <FilterChips
        options={mediaTypes}
        values={(config.mediaTypes ?? []) as MediaType[]}
        onchange={(values) => change({ mediaTypes: values })} />
    {/snippet}
    {@render part(m.home_config_only(), types)}
  {:else if type === "activity" || type === "favorites"}
    {#snippet kept()}
      <FilterChips
        options={domains}
        values={config.domains ?? []}
        onchange={(values) => change({ domains: values })} />
    {/snippet}
    {@render part(m.home_config_only(), kept)}
  {:else if type === "quickLinks"}
    <LinksEditor
      links={config.links ?? DEFAULT_QUICK_LINKS}
      onchange={(links) => change({ links })} />
  {:else if type === "listContent"}
    <ListChoice
      listId={config.listId}
      onchange={(listId) => change({ listId })} />
  {:else if type === "savedView"}
    <ViewChoice
      viewId={config.viewId}
      onchange={(viewId) => change({ viewId })} />
  {:else if type === "friendsPodium"}
    {#snippet scope()}
      <SegmentedControl
        class={WIDE}
        label={m.home_config_scope_legend()}
        options={[
          { value: "friends", label: m.common_friends() },
          { value: "global", label: m.gamification_leaderboard_tab_global() },
        ]}
        value={config.scope ?? "friends"}
        onChange={(value) => change({ scope: value })} />
    {/snippet}
    {#snippet period()}
      <SegmentedControl
        class={WIDE}
        label={m.home_config_period_legend()}
        options={leaderboardPeriodOptions()}
        value={config.period ?? "month"}
        onChange={(value) => change({ period: value })} />
    {/snippet}
    {@render part(m.home_config_scope_legend(), scope)}
    {@render part(m.home_config_period_legend(), period)}
  {:else if type === "dividerHorizontal"}
    <label class="block">
      <span class="text-dim mb-2 block text-sm font-semibold">
        {m.common_title()}
      </span>
      <input
        type="text"
        class="input bg-bg"
        name="divider"
        maxlength={DIVIDER_TITLE_LENGTH}
        bind:value={text} />
      <span class="text-dim mt-2 block text-sm">{m.home_divider_hint()}</span>
    </label>
  {:else if type === "note"}
    <NoteEditor
      bind:value={text}
      label={def.title()}
      placeholder={m.home_note_placeholder()}
      maxLength={HOME_LAYOUT_LIMITS.noteLength} />
  {/if}

  {#if sorts.length > 0}
    {#snippet order()}
      {#if sorts.length > SIDE_BY_SIDE}
        <ChoiceRows
          label={m.common_sort_by()}
          options={sorts}
          value={sort}
          onchange={(value) => change({ sort: value })} />
      {:else}
        <SegmentedControl
          class={WIDE}
          label={m.common_sort_by()}
          options={sorts}
          value={sort}
          onChange={(value) => change({ sort: value })} />
      {/if}
    {/snippet}
    {@render part(m.common_sort_by(), order)}
  {/if}

  <!-- Sharing a list with editors is a social feature. -->
  {#if type === "myLists" && appConfig.socialEnabled}
    <div
      class="bg-bg flex min-h-12 items-center justify-between gap-3 rounded-[14px] px-3.5 py-2">
      <span>{m.home_config_lists_shared()}</span>
      <Switch
        label={m.home_config_lists_shared()}
        checked={!config.ownOnly}
        onChange={(shared) => change({ ownOnly: !shared })} />
    </div>
  {/if}
</div>

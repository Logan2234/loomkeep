<script lang="ts">
  import { leaderboardPeriodOptions } from "#lib/constants/leaderboard-labels.js";
  import type {
    HomeWidgetBody,
    HomeWidgetConfigBody,
  } from "#lib/api/generated/contracts.js";
  import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  // A widget's own settings, beyond its size and place. Edits a copy: the
  // layout only changes on "Appliquer", and the page itself only once the
  // editor saves.
  import Combobox from "#lib/ui/Combobox.svelte";
  import NoteEditor from "#lib/library/NoteEditor.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { DEFAULT_QUICK_LINKS } from "#lib/home/quick-links.js";
  import { PHONE_DISPLAY_TYPES } from "#lib/home/phone-layout.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { type MediaType } from "@loomkeep/shared/enums";
  import {
    HOME_LAYOUT_LIMITS,
    type HomeWidgetDisplay,
    type HomeWidgetSort,
    type HomeWidgetType,
    type LeaderboardPeriod,
    type LeaderboardScope,
  } from "@loomkeep/shared/contracts";
  import { untrack } from "svelte";
  import DomainsConfig from "./config/DomainsConfig.svelte";
  import ListContentConfig from "./config/ListContentConfig.svelte";
  import QuickLinksConfig from "./config/QuickLinksConfig.svelte";
  import SavedViewConfig from "./config/SavedViewConfig.svelte";

  let {
    widget,
    phone = false,
    onapply,
    onclose,
  }: {
    widget: HomeWidgetBody;
    /** From the phone's editor: works widgets also choose posters or rows. */
    phone?: boolean;
    onapply: (config: HomeWidgetConfigBody) => void;
    onclose: () => void;
  } = $props();

  const DIVIDER_TITLE_LENGTH = 60;
  const def = $derived(HOME_WIDGETS[widget.type]);
  const stored = untrack(() => widget.config ?? {});
  let links = $state(stored.links ?? DEFAULT_QUICK_LINKS);
  let listId = $state(stored.listId);
  let viewId = $state(stored.viewId);
  let text = $state(stored.text ?? "");
  let domains = $state(stored.domains ?? []);
  let mediaTypes = $state<MediaType[]>(stored.mediaTypes ?? []);
  let scope = $state<LeaderboardScope>(stored.scope ?? "friends");
  let period = $state<LeaderboardPeriod>(stored.period ?? "month");
  let sort = $state<HomeWidgetSort>(
    stored.sort ?? untrack(() => def.sorts?.[0] ?? "recent"),
  );
  let ownOnly = $state(stored.ownOnly ?? false);
  let display = $state<HomeWidgetDisplay>(stored.display ?? "posters");
  const featurable = $derived(isUiV2() && widget.type === "toWatch");
  const choosesDisplay = $derived(
    featurable || (phone && PHONE_DISPLAY_TYPES.includes(widget.type)),
  );

  // What each kind keeps of the form: only the fields it reads.
  const CONFIG_OF: Partial<Record<HomeWidgetType, () => HomeWidgetConfigBody>> =
    {
      quickLinks: () => ({ links }),
      note: () => ({ text }),
      dividerHorizontal: () => ({ text: text.trim() }),
      listContent: () => ({ listId }),
      savedView: () => ({ viewId }),
      activity: () => ({ domains }),
      favorites: () => ({ domains }),
      toWatch: () => ({ mediaTypes }),
      tonightPick: () => ({ mediaTypes }),
      friendsPodium: () => ({ scope, period }),
      myLists: () => ({ sort, ownOnly }),
      gamesPlaying: () => ({ sort }),
      booksReading: () => ({ sort }),
      musicToListen: () => ({ sort }),
      podcastsToListen: () => ({ sort }),
    };

  function apply() {
    const config = CONFIG_OF[widget.type]?.() ?? {};
    // Off a phone, "posters" stays unsaid: the size turns them into rows.
    const chosen = choosesDisplay && (phone || display === "featured");
    onapply(chosen ? { ...config, display } : config);
    onclose();
  }

  const DISPLAYS = $derived<SelectOption<HomeWidgetDisplay>[]>([
    ...(featurable
      ? [
          {
            value: "featured" as const,
            label: m.home_config_display_featured(),
          },
        ]
      : []),
    { value: "posters", label: m.home_config_display_posters() },
    ...(phone
      ? [{ value: "rows" as const, label: m.home_config_display_rows() }]
      : []),
  ]);

  const MEDIA_TYPES = MEDIA_TYPE_OPTIONS;
  const SCOPES: SelectOption<LeaderboardScope>[] = [
    { value: "friends", label: m.common_friends() },
    { value: "global", label: m.gamification_leaderboard_tab_global() },
  ];
  const PERIODS = leaderboardPeriodOptions();
  const LIST_SCOPES: SelectOption<"all" | "own">[] = [
    { value: "all", label: m.home_config_lists_all() },
    { value: "own", label: m.home_config_lists_own() },
  ];

  // Lists sort by their own dates; works by when they were added, and
  // "progress" is a game's playtime or a book's page.
  const SORT_LABELS = $derived<Partial<Record<HomeWidgetSort, () => string>>>(
    widget.type === "myLists"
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
            widget.type === "gamesPlaying"
              ? m.game_playtime
              : m.book_reading_progress,
        },
  );
  const sorts = $derived(
    (def.sorts ?? []).map((value) => ({
      value,
      label: SORT_LABELS[value]?.() ?? value,
    })),
  );
</script>

{#snippet legend(text: string)}
  <p
    class="text-dim v2:text-sm v2:tracking-normal v2:normal-case mb-2 text-xs font-semibold tracking-wide uppercase">
    {text}
  </p>
{/snippet}

<Modal title={m.home_editor_configure({ name: def.title() })} wide {onclose}>
  <div class="space-y-5">
    {#if choosesDisplay}
      <div>
        {@render legend(m.home_config_display_legend())}
        <SegmentedControl
          label={m.home_config_display_legend()}
          options={DISPLAYS}
          value={display}
          onChange={(v) => (display = v)} />
      </div>
    {/if}
    {#if widget.type === "quickLinks"}
      <QuickLinksConfig bind:links />
    {:else if widget.type === "listContent"}
      <ListContentConfig bind:listId />
    {:else if widget.type === "savedView"}
      <SavedViewConfig bind:viewId />
    {:else if widget.type === "activity" || widget.type === "favorites"}
      <DomainsConfig bind:domains />
    {:else if widget.type === "toWatch" || widget.type === "tonightPick"}
      <Combobox
        label={m.home_config_media_types_legend()}
        multiselect
        options={MEDIA_TYPES}
        values={mediaTypes}
        onChange={(values) => (mediaTypes = values as MediaType[])} />
    {:else if widget.type === "friendsPodium"}
      <div>
        {@render legend(m.home_config_scope_legend())}
        <SegmentedControl
          label={m.home_config_scope_legend()}
          options={SCOPES}
          value={scope}
          onChange={(v) => (scope = v)} />
      </div>
      <div>
        {@render legend(m.home_config_period_legend())}
        <SegmentedControl
          label={m.home_config_period_legend()}
          options={PERIODS}
          value={period}
          onChange={(v) => (period = v)} />
      </div>
    {:else if widget.type === "dividerHorizontal"}
      <label class="block">
        <span class="mb-1.5 block font-semibold">{m.common_title()}</span>
        <input
          type="text"
          class="input"
          name="divider"
          maxlength={DIVIDER_TITLE_LENGTH}
          bind:value={text} />
        <span class="text-dim mt-1.5 block text-sm">
          {m.home_divider_hint()}
        </span>
      </label>
    {:else if widget.type === "note" && isUiV2()}
      <NoteEditor
        bind:value={text}
        label={def.title()}
        placeholder={m.home_note_placeholder()}
        maxLength={HOME_LAYOUT_LIMITS.noteLength} />
    {:else if widget.type === "note"}
      <label class="block">
        <span class="sr-only">{def.title()}</span>
        <textarea
          class="input min-h-40 resize-y"
          name="note"
          maxlength={HOME_LAYOUT_LIMITS.noteLength}
          placeholder={m.home_note_placeholder()}
          bind:value={text}></textarea>
      </label>
      <p class="timecode text-micro -mt-3.5 text-right">
        {text.length} / {HOME_LAYOUT_LIMITS.noteLength}
      </p>
    {/if}
    {#if sorts.length > 0}
      <div>
        {@render legend(m.common_sort_by())}
        <!-- Four orders don't fit side by side on a phone. -->
        <SegmentedControl
          label={m.common_sort_by()}
          options={sorts}
          value={sort}
          onChange={(v) => (sort = v)}
          class="max-w-full flex-wrap" />
      </div>
    {/if}
    <!-- Sharing a list with editors is a social feature. -->
    {#if widget.type === "myLists" && appConfig.socialEnabled}
      <div>
        {@render legend(m.lists_title())}
        <SegmentedControl
          label={m.lists_title()}
          options={LIST_SCOPES}
          value={ownOnly ? "own" : "all"}
          onChange={(v) => (ownOnly = v === "own")}
          class="max-w-full flex-wrap" />
      </div>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={(widget.type === "listContent" && !listId) ||
          (widget.type === "savedView" && !viewId) ||
          text.length > HOME_LAYOUT_LIMITS.noteLength}
        onclick={apply}>
        {m.common_apply()}
      </button>
    </div>
  {/snippet}
</Modal>

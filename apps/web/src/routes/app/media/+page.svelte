<script lang="ts">
  import {
    workPath,
    isDormant,
    isGhost,
    progressPercent,
  } from "@loomkeep/shared/rules";
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";

  import { recordFrom } from "#lib/ui/object.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { EMBEDDED_SEARCH_LIMIT } from "#lib/constants/search.js";

  import { page } from "$app/state";
  import {
    getLibraryPile,
    getLibraryStatusCounts,
    listLibrary,
  } from "#lib/api/client.js";
  import {
    bulkDeleteLibraryEntries,
    bulkUpdateLibraryEntries,
    updateLibraryEntry,
  } from "#lib/api/library.js";
  import type {
    LibraryLoadParams,
    PileLoadParams,
  } from "#lib/library/library-filters.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { notePreview } from "#lib/chat/chat-markdown.js";
  import LibraryBrowser from "#lib/library/LibraryBrowser.svelte";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import MediaSearchPanel from "#lib/search/MediaSearchPanel.svelte";
  import SagasModeSwitch, {
    sagasMode,
  } from "#lib/sagas/SagasModeSwitch.svelte";
  import SagasView from "./components/SagasView.svelte";
  import {
    MEDIA_OWNERSHIP_SOURCES,
    MEDIA_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    MEDIA_STATUS_META,
    MEDIA_STATUS_ORDER,
    mediaFilterLabel,
    LIBRARY_UNPICKED_STATUSES,
  } from "#lib/constants/status-labels.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRating,
    formatRuntime,
  } from "#lib/ui/format.js";
  import {
    ownershipText,
    type LibraryBulkActions,
    type LibraryColumn,
    type LibraryItemView,
    COMMON_LIBRARY_SORTS,
  } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import { type MediaType, Domain } from "@loomkeep/shared/enums";
  import {
    MEDIA_BULK_STATUSES,
    type MediaSortKey,
    type MediaFilterStatus,
  } from "@loomkeep/shared/contracts";

  const STATUS_OPTIONS = MEDIA_STATUS_ORDER.map((value) => ({
    value,
    label: mediaFilterLabel(value),
  }));

  const STATUS_LABELS: Partial<Record<MediaFilterStatus, string>> = recordFrom(
    MEDIA_STATUS_ORDER,
    mediaFilterLabel,
  );

  const SORTS = [
    { label: m.media_sort_watched(), value: "recent" },
    { label: COMMON_LIBRARY_SORTS.added, value: "added" },
    { label: COMMON_LIBRARY_SORTS.title, value: "title" },
    { label: COMMON_LIBRARY_SORTS.rating, value: "rating" },
    { label: m.stats_progression(), value: "progress" },
    { label: COMMON_LIBRARY_SORTS.finished, value: "finished" },
    { label: COMMON_LIBRARY_SORTS.started, value: "started" },
    { label: COMMON_LIBRARY_SORTS.status, value: "status" },
  ] satisfies SelectOption<MediaSortKey>[];

  const mediaHref = (entry: LibraryEntryDto) =>
    workPath({
      domain: "MEDIA",
      type: entry.mediaItem.type,
      sourceId: entry.mediaItem.sourceId,
    });

  const setFavorite = (entry: LibraryEntryDto, next: boolean) =>
    updateLibraryEntry(entry.id, { favorite: next });

  const episodeCount = (count: number) =>
    count === 1
      ? m.media_episode_count_one({ count })
      : m.media_season_episode_count({ count });

  const itemView = (entry: LibraryEntryDto): LibraryItemView => ({
    upcoming: entry.mediaItem.upcoming,
    href: mediaHref(entry),
    title: entry.mediaItem.title,
    subtitle: MEDIA_TYPE_LABEL[entry.mediaItem.type],
    imageUrl: entry.mediaItem.coverUrl,
    status: {
      value: entry.status,
      ...MEDIA_STATUS_META[entry.status],
      ...(entry.mediaItem.upcoming ? { label: m.media_upcoming() } : {}),
    },
    ownership: entry.ownershipStatus,
    ownershipSource: entry.ownershipSource,
    reviewTarget: { type: "MEDIA", id: entry.mediaItem.id },
    rating: entry.rating,
    favorite: entry.favorite,
    progress: entry.progress
      ? {
          percent: progressPercent(entry.progress),
          label: `${entry.progress.watchedEpisodes} / ${entry.progress.totalEpisodes} ${m.media_episode_short()}`,
        }
      : null,
    length: entry.progress?.totalEpisodes
      ? episodeCount(entry.progress.totalEpisodes)
      : entry.mediaItem.runtimeMin
        ? formatRuntime(entry.mediaItem.runtimeMin)
        : null,
    position: entry.progress?.watchedEpisodes
      ? {
          text: m.media_episode_position({
            watched: entry.progress.watchedEpisodes,
            total: entry.progress.totalEpisodes,
          }),
          short: `${entry.progress.watchedEpisodes}/${entry.progress.totalEpisodes}`,
        }
      : null,
    onHold: isGhost(entry) ? "ghost" : isDormant(entry) ? "paused" : null,
    finishedAt: entry.finishedAt,
    releaseYear: entry.mediaItem.releaseYear,
  });

  const COLUMNS: LibraryColumn<LibraryEntryDto>[] = [
    { key: "title", kind: "title", label: m.common_title(), sort: "title" },
    { key: "status", kind: "status", label: m.common_status(), sort: "status" },
    {
      key: "progress",
      kind: "progress",
      label: m.common_progress(),
      sort: "progress",
    },
    {
      key: "rating",
      kind: "rating",
      label: m.library_rating(),
      sort: "rating",
      numeric: true,
    },
    {
      key: "ownership",
      kind: "text",
      ownership: true,
      label: m.ownership_title(),
      value: (e) =>
        ownershipText(
          MEDIA_OWNERSHIP_STATUS_OPTIONS,
          e.ownershipStatus,
          e.ownershipSource,
        ),
    },
    {
      key: "watched",
      kind: "text",
      label: m.library_col_watched(),
      sort: "recent",
      value: (e) =>
        e.lastWatchedAt
          ? formatDate(e.lastWatchedAt, DATE_MEDIUM_OPTIONS)
          : null,
    },
    {
      key: "added",
      kind: "text",
      label: m.library_col_added(),
      sort: "added",
      value: (e) => formatDate(e.createdAt, DATE_MEDIUM_OPTIONS),
    },
    {
      key: "started",
      kind: "text",
      label: m.library_col_started(),
      sort: "started",
      defaultHidden: true,
      value: (e) =>
        e.startedAt ? formatDate(e.startedAt, DATE_MEDIUM_OPTIONS) : null,
    },
    {
      key: "notes",
      kind: "text",
      label: m.library_col_notes(),
      defaultHidden: true,
      truncate: true,
      value: (e) => notePreview(e.notes),
    },
  ];

  const BULK: LibraryBulkActions = {
    statusOptions: MEDIA_BULK_STATUSES.map((value) => ({
      value,
      label: MEDIA_STATUS_META[value].label,
    })),
    ownershipOptions: MEDIA_OWNERSHIP_STATUS_OPTIONS,
    ownershipSources: MEDIA_OWNERSHIP_SOURCES,
    update: (dto) =>
      bulkUpdateLibraryEntries(
        dto as Parameters<typeof bulkUpdateLibraryEntries>[0],
      ),
    remove: bulkDeleteLibraryEntries,
  };

  const mode = $derived(sagasMode(page.url));

  const load = (params: LibraryLoadParams) =>
    listLibrary({
      query: params.query,
      favorite: params.favoritesOnly,
      loan: params.loan ?? undefined,
      onMyServices: params.onMyServices,
      statuses: params.statuses as MediaFilterStatus[],
      types: params.extra as MediaType[],
      sort: params.sort as MediaSortKey,
      order: params.order,
      page: params.page,
    });

  const pileFilters = (params: PileLoadParams) => ({
    query: params.query,
    favorite: params.favoritesOnly,
    loan: params.loan ?? undefined,
    onMyServices: params.onMyServices,
    statuses: params.statuses as MediaFilterStatus[],
    types: params.extra as MediaType[],
  });

  const loadPile = (params: PileLoadParams) =>
    getLibraryPile(pileFilters(params));

  const loadStatusCounts = (params: PileLoadParams) =>
    getLibraryStatusCounts(pileFilters(params));
</script>

{#snippet modeSwitch()}
  <SagasModeSwitch />
{/snippet}

{#if mode === "sagas"}
  <SagasView {modeSwitch} />
{:else}
  <LibraryBrowser
    icon="tv"
    title={m.common_Media()}
    subtitle={(n) =>
      n === 1
        ? m.media_library_count_one({ count: n })
        : m.media_library_count_many({ count: n })}
    noun={m.library_title_one()}
    domain={Domain.MEDIA}
    {load}
    {loadPile}
    {loadStatusCounts}
    keyOf={(e) => e.id}
    statusOptions={STATUS_OPTIONS}
    unpickedStatuses={LIBRARY_UNPICKED_STATUSES.MEDIA}
    sorts={SORTS}
    defaultSort="recent"
    {itemView}
    columns={COLUMNS}
    bulk={BULK}
    {setFavorite}>
    {#snippet headerActions()}
      {@render modeSwitch()}
    {/snippet}
    {#snippet catalogPreview(query: string, onResults: (n: number) => void)}
      <MediaSearchPanel {query} limit={EMBEDDED_SEARCH_LIMIT} {onResults} />
    {/snippet}
    {#snippet card(
      entry: LibraryEntryDto,
      onToggleFavorite: (next: boolean) => void,
    )}
      <PosterCard
        href={mediaHref(entry)}
        src={entry.mediaItem.coverUrl}
        title={entry.mediaItem.title}
        favorite={entry.favorite}
        progress={entry.progress && {
          percent: progressPercent(entry.progress),
          paused: isDormant(entry) || isGhost(entry),
        }}
        {onToggleFavorite}>
        {#snippet meta()}
          {#if entry.progress}
            <span class="timecode text-[0.7rem]">
              {entry.progress.watchedEpisodes} / {entry.progress.totalEpisodes}
              {m.media_episode_short()}
              {#if isGhost(entry)}
                <span class="text-dim inline-flex items-center gap-1">
                  · <Icon
                    name="ghost"
                    class="h-3 w-3" />{m.media_status_ghost()}
                </span>
              {:else if isDormant(entry)}
                <span class="text-dim">{m.media_paused_suffix()}</span>
              {/if}
            </span>
          {:else}
            <span class="timecode text-[0.7rem]">
              {entry.mediaItem.upcoming
                ? m.media_upcoming()
                : STATUS_LABELS[entry.status]}{#if entry.rating !== null}
                · ★ {formatRating(entry.rating)}{/if}
            </span>
          {/if}
        {/snippet}
      </PosterCard>
    {/snippet}
  </LibraryBrowser>
{/if}

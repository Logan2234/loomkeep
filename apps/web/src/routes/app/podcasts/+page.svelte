<script lang="ts">
  import type { PodcastEntryDto } from "#lib/api/generated/contracts.js";
  import {
    bulkDeletePodcastEntries,
    bulkUpdatePodcastEntries,
    getPodcastStatusCounts,
    listPodcasts,
    updatePodcastEntry,
  } from "#lib/api/podcasts.js";
  import { EMBEDDED_SEARCH_LIMIT } from "#lib/constants/search.js";
  import {
    LIBRARY_UNPICKED_STATUSES,
    PODCAST_STATUS_LABELS,
    PODCAST_STATUS_META,
    PODCAST_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
  import {
    COMMON_LIBRARY_SORTS,
    type LibraryBulkActions,
    type LibraryColumn,
    type LibraryItemView,
  } from "#lib/library/library-view.js";
  import type {
    LibraryLoadParams,
    PileLoadParams,
  } from "#lib/library/library-filters.svelte.js";
  import { notePreview } from "#lib/chat/chat-markdown.js";
  import LibraryBrowser from "#lib/library/LibraryBrowser.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import EarlyAccessBanner from "#lib/premium/EarlyAccessBanner.svelte";
  import PodcastSearchPanel from "#lib/search/PodcastSearchPanel.svelte";
  import type { SelectOption } from "#lib/types/select-option.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRating,
  } from "#lib/ui/format.js";
  import { labeledOptions } from "#lib/ui/options.js";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import type { PodcastSortKey } from "@loomkeep/shared/contracts";
  import { Domain, type PodcastStatus } from "@loomkeep/shared/enums";
  import { workPath } from "@loomkeep/shared/rules";

  const STATUS_OPTIONS = labeledOptions(
    PODCAST_STATUS_LABELS,
    PODCAST_STATUS_ORDER,
  );

  const SORTS = [
    { label: COMMON_LIBRARY_SORTS.added, value: "added" },
    { label: COMMON_LIBRARY_SORTS.title, value: "title" },
    { label: m.podcast_author(), value: "author" },
    { label: COMMON_LIBRARY_SORTS.rating, value: "rating" },
    { label: m.podcast_latest_episode(), value: "latest" },
    { label: COMMON_LIBRARY_SORTS.started, value: "started" },
    { label: m.music_sort_listened(), value: "finished" },
    { label: COMMON_LIBRARY_SORTS.status, value: "status" },
  ] satisfies SelectOption<PodcastSortKey>[];

  const hrefOf = (entry: PodcastEntryDto) =>
    workPath({ domain: "PODCASTS", sourceId: entry.podcast.sourceId });

  const toListen = ({ episodesToListen: count }: PodcastEntryDto) => {
    if (count === 0) return null;
    return count === 1
      ? m.podcast_to_listen_one({ count })
      : m.podcast_to_listen_many({ count });
  };

  const itemView = (entry: PodcastEntryDto): LibraryItemView => ({
    href: hrefOf(entry),
    title: entry.podcast.title,
    subtitle: entry.podcast.author,
    imageUrl: entry.podcast.coverUrl,
    squareImage: true,
    status: { value: entry.status, ...PODCAST_STATUS_META[entry.status] },
    ownership: "NONE",
    ownershipSource: null,
    reviewTarget: { type: "PODCAST", id: entry.podcast.id },
    rating: entry.rating,
    favorite: entry.favorite,
    progress: null,
    length: null,
    position: null,
    onHold: null,
    byline: toListen(entry) ?? entry.podcast.author,
    finishedAt: entry.finishedAt,
    releaseYear: null,
  });

  const dateColumn = (
    key: string,
    label: string,
    sort: PodcastSortKey,
    dateOf: (entry: PodcastEntryDto) => string | null,
    defaultHidden = false,
  ): LibraryColumn<PodcastEntryDto> => ({
    key,
    kind: "text",
    label,
    sort,
    defaultHidden,
    value: (entry) => {
      const date = dateOf(entry);
      return date && formatDate(date, DATE_MEDIUM_OPTIONS);
    },
  });

  const COLUMNS: LibraryColumn<PodcastEntryDto>[] = [
    { key: "title", kind: "title", label: m.common_title(), sort: "title" },
    { key: "status", kind: "status", label: m.common_status(), sort: "status" },
    {
      key: "rating",
      kind: "rating",
      label: m.library_rating(),
      sort: "rating",
      numeric: true,
    },
    dateColumn("added", m.library_col_added(), "added", (e) => e.createdAt),
    dateColumn(
      "started",
      m.library_col_started(),
      "started",
      (e) => e.startedAt,
      true,
    ),
    dateColumn(
      "listened",
      m.library_col_listened(),
      "finished",
      (e) => e.finishedAt,
      true,
    ),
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
    statusOptions: STATUS_OPTIONS,
    ownershipOptions: [],
    ownershipSources: {},
    update: (dto) =>
      bulkUpdatePodcastEntries(
        dto as Parameters<typeof bulkUpdatePodcastEntries>[0],
      ),
    remove: bulkDeletePodcastEntries,
  };

  const filtersOf = (params: PileLoadParams) => ({
    query: params.query,
    favorite: params.favoritesOnly,
    statuses: params.statuses as PodcastStatus[],
  });

  const load = (params: LibraryLoadParams) =>
    listPodcasts({
      ...filtersOf(params),
      sort: params.sort as PodcastSortKey,
      order: params.order,
      page: params.page,
    });
</script>

<LibraryBrowser
  icon="podcast"
  title={m.common_Podcasts()}
  subtitle={(count) =>
    count === 1
      ? m.podcast_library_count_one({ count })
      : m.podcast_library_count_many({ count })}
  noun={m.common_podcast()}
  domain={Domain.PODCASTS}
  {load}
  loadStatusCounts={(params) => getPodcastStatusCounts(filtersOf(params))}
  keyOf={(e) => e.id}
  statusOptions={STATUS_OPTIONS}
  unpickedStatuses={LIBRARY_UNPICKED_STATUSES.PODCASTS}
  sorts={SORTS}
  defaultSort="added"
  {itemView}
  columns={COLUMNS}
  bulk={BULK}
  setFavorite={(entry, favorite) => updatePodcastEntry(entry.id, { favorite })}>
  {#snippet notice()}
    <EarlyAccessBanner
      storageKey={STORAGE_KEYS.podcastsEarlyAccessDismissed}
      class="mb-4 md:mb-6">
      {m.podcast_early_access_banner()}
    </EarlyAccessBanner>
  {/snippet}
  {#snippet catalogPreview(query: string, onResults: (n: number) => void)}
    <PodcastSearchPanel {query} limit={EMBEDDED_SEARCH_LIMIT} {onResults} />
  {/snippet}
  {#snippet card(
    entry: PodcastEntryDto,
    onToggleFavorite: (next: boolean) => void,
  )}
    <PosterCard
      href={hrefOf(entry)}
      src={entry.podcast.coverUrl}
      title={entry.podcast.title}
      favorite={entry.favorite}
      square
      {onToggleFavorite}>
      {#snippet meta()}
        {#if entry.podcast.author}
          <span class="text-dim block truncate text-xs">
            {entry.podcast.author}
          </span>
        {/if}
        <span class="timecode text-[0.7rem]">
          {toListen(entry) ??
            PODCAST_STATUS_LABELS[entry.status]}{#if entry.rating !== null}
            · ★ {formatRating(entry.rating)}{/if}
        </span>
      {/snippet}
    </PosterCard>
  {/snippet}
</LibraryBrowser>

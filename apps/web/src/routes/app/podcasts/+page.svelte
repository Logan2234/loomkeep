<script lang="ts">
  import { page } from "$app/state";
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
    bulkActions,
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
    formatNumber,
    formatRuntime,
  } from "#lib/ui/format.js";
  import { labeledOptions } from "#lib/ui/options.js";
  import type { PodcastSortKey } from "@loomkeep/shared/contracts";
  import { Domain, type PodcastStatus } from "@loomkeep/shared/enums";
  import BacklogFigure from "./components/BacklogFigure.svelte";
  import { workPath } from "@loomkeep/shared/rules";

  const STATUS_OPTIONS = labeledOptions(
    PODCAST_STATUS_LABELS,
    PODCAST_STATUS_ORDER,
  );

  const SORTS = [
    { label: m.podcast_sort_waiting(), value: "waiting" },
    { label: m.podcast_sort_waiting_time(), value: "waitingTime" },
    { label: m.podcast_sort_activity(), value: "activity" },
    { label: COMMON_LIBRARY_SORTS.added, value: "added" },
    { label: COMMON_LIBRARY_SORTS.title, value: "title" },
    { label: m.podcast_author(), value: "author" },
    { label: COMMON_LIBRARY_SORTS.rating, value: "rating" },
    { label: m.podcast_latest_episode(), value: "latest" },
    { label: COMMON_LIBRARY_SORTS.started, value: "started" },
    { label: COMMON_LIBRARY_SORTS.finished, value: "finished" },
    { label: COMMON_LIBRARY_SORTS.status, value: "status" },
  ] satisfies SelectOption<PodcastSortKey>[];

  const hrefOf = (entry: PodcastEntryDto) =>
    workPath({ domain: "PODCASTS", sourceId: entry.podcast.sourceId });

  // Sorted by time, a card says the time: its cover has the count already.
  const byTime = $derived(page.url.searchParams.get("sort") === "waitingTime");

  const toListen = (entry: PodcastEntryDto) => {
    const { episodesToListen: count, waitingMin } = entry;
    if (count === 0) return null;
    if (byTime && waitingMin) {
      return m.pile_to_listen({ amount: formatRuntime(waitingMin) });
    }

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
    onHold: false,
    waiting: entry.episodesToListen,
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
    {
      key: "waiting",
      kind: "text",
      label: m.podcast_col_waiting(),
      sort: "waiting",
      numeric: true,
      value: (e) =>
        e.episodesToListen > 0 ? formatNumber(e.episodesToListen) : null,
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
      m.library_col_finished(),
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

  const BULK = bulkActions({
    statusOptions: STATUS_OPTIONS,
    ownershipOptions: [],
    ownershipSources: {},
    update: bulkUpdatePodcastEntries,
    remove: bulkDeletePodcastEntries,
  });

  const filtersOf = (params: PileLoadParams<"PODCASTS", PodcastStatus>) => ({
    query: params.query,
    favorite: params.favoritesOnly,
    statuses: params.statuses,
    backlog: params.extra ?? undefined,
  });

  const load = (
    params: LibraryLoadParams<"PODCASTS", PodcastStatus, PodcastSortKey>,
  ) =>
    listPodcasts({
      ...filtersOf(params),
      sort: params.sort,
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
  defaultSort="waiting"
  {itemView}
  columns={COLUMNS}
  bulk={BULK}
  setFavorite={(entry, favorite) => updatePodcastEntry(entry.id, { favorite })}>
  {#snippet headerFigure(filters)}
    <BacklogFigure {filters} />
  {/snippet}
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
</LibraryBrowser>

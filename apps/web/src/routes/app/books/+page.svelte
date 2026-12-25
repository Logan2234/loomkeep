<script lang="ts">
  import { workPath, isSessionPaused } from "@loomkeep/shared/rules";
  import type { BookEntryDto } from "#lib/api/generated/contracts.js";
  import { labeledOptions } from "#lib/ui/options.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { EMBEDDED_SEARCH_LIMIT } from "#lib/constants/search.js";

  import { page } from "$app/state";
  import {
    bulkDeleteBookEntries,
    bulkUpdateBookEntries,
    updateBookEntry,
  } from "#lib/api/books.js";
  import {
    getBooksPile,
    getBookStatusCounts,
    listBooks,
  } from "#lib/api/client.js";
  import type {
    LibraryLoadParams,
    PileLoadParams,
  } from "#lib/library/library-filters.svelte.js";
  import { notePreview } from "#lib/chat/chat-markdown.js";
  import LibraryBrowser from "#lib/library/LibraryBrowser.svelte";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import ReadingGoalChip from "#lib/books/ReadingGoalChip.svelte";
  import SagasModeSwitch, {
    sagasMode,
  } from "#lib/sagas/SagasModeSwitch.svelte";
  import BookSearchPanel from "#lib/search/BookSearchPanel.svelte";
  import BookSagasView from "./components/BookSagasView.svelte";
  import {
    BOOK_OWNERSHIP_SOURCES,
    BOOK_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    BOOK_STATUS_LABELS,
    BOOK_STATUS_META,
    BOOK_STATUS_ORDER,
    LIBRARY_UNPICKED_STATUSES,
  } from "#lib/constants/status-labels.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
    formatRating,
  } from "#lib/ui/format.js";
  import {
    ownershipText,
    bulkActions,
    type LibraryColumn,
    type LibraryItemView,
    COMMON_LIBRARY_SORTS,
  } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain } from "@loomkeep/shared/enums";
  import {
    type BookSortKey,
    type BookFilterStatus,
    SESSION_FILTER_PAUSED,
  } from "@loomkeep/shared/contracts";

  const STATUS_OPTIONS = [
    ...labeledOptions(BOOK_STATUS_LABELS, BOOK_STATUS_ORDER),
    { label: m.media_status_paused(), value: SESSION_FILTER_PAUSED },
  ] satisfies SelectOption<BookFilterStatus>[];

  function pct(entry: BookEntryDto): number {
    if (!entry.book.pageCount) return 0;
    if (entry.status === "READ") return 100;
    return Math.min(
      100,
      Math.round((entry.currentPage / entry.book.pageCount) * 100),
    );
  }

  const SORTS = [
    { label: COMMON_LIBRARY_SORTS.added, value: "added" },
    { label: COMMON_LIBRARY_SORTS.title, value: "title" },
    { label: m.book_author(), value: "author" },
    { label: COMMON_LIBRARY_SORTS.rating, value: "rating" },
    { label: m.book_page_count(), value: "pages" },
    { label: m.book_reading_progress(), value: "progress" },
    { label: COMMON_LIBRARY_SORTS.finished, value: "finished" },
    { label: COMMON_LIBRARY_SORTS.started, value: "started" },
    { label: COMMON_LIBRARY_SORTS.status, value: "status" },
  ] satisfies SelectOption<BookSortKey>[];

  const setFavorite = (entry: BookEntryDto, next: boolean) =>
    updateBookEntry(entry.id, { favorite: next });

  const itemView = (entry: BookEntryDto): LibraryItemView => ({
    href: workPath({ domain: "BOOKS", sourceId: entry.book.sourceId }),
    title: entry.book.title,
    subtitle: entry.book.authors.join(", ") || null,
    imageUrl: entry.book.coverUrl,
    status: { value: entry.status, ...BOOK_STATUS_META[entry.status] },
    ownership: entry.ownershipStatus,
    ownershipSource: entry.ownershipSource,
    reviewTarget: { type: "BOOK", id: entry.book.id },
    rating: entry.rating,
    favorite: entry.favorite,
    progress: entry.book.pageCount
      ? {
          percent: pct(entry),
          label: `${entry.currentPage} / ${entry.book.pageCount} ${m.book_pages_lower()}`,
        }
      : null,
    length: entry.book.pageCount
      ? m.pile_pages({ count: formatNumber(entry.book.pageCount) })
      : null,
    position: entry.currentPage
      ? {
          text: entry.book.pageCount
            ? m.book_page_position({
                page: entry.currentPage,
                total: entry.book.pageCount,
              })
            : m.book_page_reached({ page: entry.currentPage }),
          short: entry.book.pageCount
            ? `${entry.currentPage}/${entry.book.pageCount}`
            : m.book_page_reached({ page: entry.currentPage }),
        }
      : null,
    onHold: isSessionPaused(entry, "READING") ? "paused" : null,
    finishedAt: entry.finishedAt,
    releaseYear: entry.book.releaseYear,
  });

  const COLUMNS: LibraryColumn<BookEntryDto>[] = [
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
          BOOK_OWNERSHIP_STATUS_OPTIONS,
          e.ownershipStatus,
          e.ownershipSource,
        ),
    },
    {
      key: "finished",
      kind: "text",
      label: m.library_col_finished(),
      sort: "finished",
      value: (e) =>
        e.finishedAt ? formatDate(e.finishedAt, DATE_MEDIUM_OPTIONS) : null,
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

  const BULK = bulkActions({
    statusOptions: STATUS_OPTIONS,
    ownershipOptions: BOOK_OWNERSHIP_STATUS_OPTIONS,
    ownershipSources: BOOK_OWNERSHIP_SOURCES,
    update: bulkUpdateBookEntries,
    remove: bulkDeleteBookEntries,
  });

  const load = (
    params: LibraryLoadParams<"BOOKS", BookFilterStatus, BookSortKey>,
  ) =>
    listBooks({
      query: params.query,
      favorite: params.favoritesOnly,
      loan: params.loan ?? undefined,
      freeToRead: params.extra,
      statuses: params.statuses,
      sort: params.sort,
      order: params.order,
      page: params.page,
    });

  const pileFilters = (params: PileLoadParams<"BOOKS", BookFilterStatus>) => ({
    query: params.query,
    favorite: params.favoritesOnly,
    loan: params.loan ?? undefined,
    freeToRead: params.extra,
    statuses: params.statuses,
  });

  const loadPile = (params: PileLoadParams<"BOOKS", BookFilterStatus>) =>
    getBooksPile(pileFilters(params));

  const loadStatusCounts = (
    params: PileLoadParams<"BOOKS", BookFilterStatus>,
  ) => getBookStatusCounts(pileFilters(params));

  const mode = $derived(sagasMode(page.url));
</script>

{#snippet modeSwitch()}
  <SagasModeSwitch />
{/snippet}

{#if mode === "sagas"}
  <BookSagasView {modeSwitch} />
{:else}
  <LibraryBrowser
    icon="book"
    title={m.common_Books()}
    subtitle={(n) =>
      n === 1
        ? m.book_library_count_one({ count: n })
        : m.book_library_count_many({ count: n })}
    noun={m.common_book()}
    domain={Domain.BOOKS}
    {load}
    {loadPile}
    {loadStatusCounts}
    keyOf={(e) => e.id}
    statusOptions={STATUS_OPTIONS}
    unpickedStatuses={LIBRARY_UNPICKED_STATUSES.BOOKS}
    sorts={SORTS}
    defaultSort="added"
    {itemView}
    columns={COLUMNS}
    bulk={BULK}
    {setFavorite}>
    {#snippet headerActions()}
      <div class="flex items-center gap-2">
        <div class="v2:order-last"><ReadingGoalChip /></div>
        {@render modeSwitch()}
      </div>
    {/snippet}
    {#snippet catalogPreview(query: string, onResults: (n: number) => void)}
      <BookSearchPanel {query} limit={EMBEDDED_SEARCH_LIMIT} {onResults} />
    {/snippet}
    {#snippet card(
      entry: BookEntryDto,
      onToggleFavorite: (next: boolean) => void,
    )}
      <PosterCard
        href={workPath({ domain: "BOOKS", sourceId: entry.book.sourceId })}
        src={entry.book.coverUrl}
        title={entry.book.title}
        favorite={entry.favorite}
        progress={entry.book.pageCount
          ? {
              percent: pct(entry),
              paused: isSessionPaused(entry, "READING"),
            }
          : null}
        {onToggleFavorite}>
        {#snippet meta()}
          {#if entry.book.pageCount}
            <span class="timecode text-[0.7rem]">
              {entry.currentPage} / {entry.book.pageCount}
              {m.book_pages_lower()}
              {#if isSessionPaused(entry, "READING")}
                {m.media_paused_suffix()}
              {/if}
            </span>
          {:else}
            <span class="timecode text-[0.7rem]">
              {BOOK_STATUS_LABELS[entry.status]}{#if entry.rating !== null}
                · ★ {formatRating(
                  entry.rating,
                )}{/if}{#if isSessionPaused(entry, "READING")}
                {m.media_paused_suffix()}{/if}
            </span>
          {/if}
        {/snippet}
      </PosterCard>
    {/snippet}
  </LibraryBrowser>
{/if}

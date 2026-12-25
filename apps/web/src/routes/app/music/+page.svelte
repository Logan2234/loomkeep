<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { MusicEntryDto } from "#lib/api/generated/contracts.js";
  import { labeledOptions } from "#lib/ui/options.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import { EMBEDDED_SEARCH_LIMIT } from "#lib/constants/search.js";

  import {
    getMusicPile,
    getMusicStatusCounts,
    listMusic,
  } from "#lib/api/client.js";
  import {
    bulkDeleteMusicEntries,
    bulkUpdateMusicEntries,
    updateMusicEntry,
  } from "#lib/api/music.js";
  import type {
    LibraryLoadParams,
    PileLoadParams,
  } from "#lib/library/library-filters.svelte.js";
  import { notePreview } from "#lib/chat/chat-markdown.js";
  import LibraryBrowser from "#lib/library/LibraryBrowser.svelte";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import MusicSearchPanel from "#lib/search/MusicSearchPanel.svelte";
  import { page } from "$app/state";
  import MusicViewSwitch, {
    musicView,
  } from "#lib/music/MusicViewSwitch.svelte";
  import MusicArtistsView from "./components/MusicArtistsView.svelte";
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import {
    MUSIC_OWNERSHIP_SOURCES,
    MUSIC_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    LIBRARY_UNPICKED_STATUSES,
    MUSIC_STATUS_LABELS,
    MUSIC_STATUS_META,
    MUSIC_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRating,
  } from "#lib/ui/format.js";
  import {
    ownershipText,
    type LibraryBulkActions,
    type LibraryColumn,
    type LibraryItemView,
    COMMON_LIBRARY_SORTS,
  } from "#lib/library/library-view.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain, type MusicStatus } from "@loomkeep/shared/enums";
  import {
    type MusicAlbumType,
    type MusicSortKey,
  } from "@loomkeep/shared/contracts";

  const STATUS_OPTIONS = labeledOptions(
    MUSIC_STATUS_LABELS,
    MUSIC_STATUS_ORDER,
  );

  const SORTS = [
    { label: COMMON_LIBRARY_SORTS.added, value: "added" },
    { label: COMMON_LIBRARY_SORTS.title, value: "title" },
    { label: m.music_artist(), value: "artist" },
    { label: COMMON_LIBRARY_SORTS.rating, value: "rating" },
    { label: m.music_sort_listened(), value: "finished" },
    { label: COMMON_LIBRARY_SORTS.started, value: "started" },
    { label: m.music_sort_released(), value: "released" },
    { label: COMMON_LIBRARY_SORTS.status, value: "status" },
  ] satisfies SelectOption<MusicSortKey>[];

  const setFavorite = (entry: MusicEntryDto, next: boolean) =>
    updateMusicEntry(entry.id, { favorite: next });

  const itemView = (entry: MusicEntryDto): LibraryItemView => ({
    href: workPath({ domain: "MUSIC", sourceId: entry.album.sourceId }),
    title: entry.album.title,
    subtitle: entry.album.artists.join(", ") || null,
    imageUrl: entry.album.coverUrl,
    squareImage: true,
    badge:
      entry.album.albumType && entry.album.albumType !== "Album"
        ? albumTypeLabel(entry.album.albumType)
        : undefined,
    status: { value: entry.status, ...MUSIC_STATUS_META[entry.status] },
    ownership: entry.ownershipStatus,
    ownershipSource: entry.ownershipSource,
    reviewTarget: { type: "MUSIC", id: entry.album.id },
    rating: entry.rating,
    favorite: entry.favorite,
    progress: null,
    length: null,
    position: null,
    onHold: null,
    byline: entry.album.artists.join(", ") || null,
    finishedAt: entry.finishedAt,
    releaseYear: entry.album.releaseYear,
  });

  const COLUMNS: LibraryColumn<MusicEntryDto>[] = [
    { key: "title", kind: "title", label: m.common_title(), sort: "title" },
    { key: "status", kind: "status", label: m.common_status(), sort: "status" },
    {
      key: "type",
      kind: "text",
      label: m.music_release_type(),
      value: (e) =>
        e.album.albumType ? albumTypeLabel(e.album.albumType) : null,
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
          MUSIC_OWNERSHIP_STATUS_OPTIONS,
          e.ownershipStatus,
          e.ownershipSource,
        ),
    },
    {
      key: "listened",
      kind: "text",
      label: m.library_col_listened(),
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

  const BULK: LibraryBulkActions = {
    statusOptions: STATUS_OPTIONS,
    ownershipOptions: MUSIC_OWNERSHIP_STATUS_OPTIONS,
    ownershipSources: MUSIC_OWNERSHIP_SOURCES,
    update: (dto) =>
      bulkUpdateMusicEntries(
        dto as Parameters<typeof bulkUpdateMusicEntries>[0],
      ),
    remove: bulkDeleteMusicEntries,
  };

  const load = (params: LibraryLoadParams) =>
    listMusic({
      query: params.query,
      favorite: params.favoritesOnly,
      loan: params.loan ?? undefined,
      statuses: params.statuses as MusicStatus[],
      albumTypes: params.extra as MusicAlbumType[],
      sort: params.sort as MusicSortKey,
      order: params.order,
      page: params.page,
    });

  const pileFilters = (params: PileLoadParams) => ({
    query: params.query,
    favorite: params.favoritesOnly,
    loan: params.loan ?? undefined,
    statuses: params.statuses as MusicStatus[],
    albumTypes: params.extra as MusicAlbumType[],
  });

  const loadPile = (params: PileLoadParams) =>
    getMusicPile(pileFilters(params));

  const loadStatusCounts = (params: PileLoadParams) =>
    getMusicStatusCounts(pileFilters(params));

  const view = $derived(musicView(page.url));
</script>

{#snippet viewSwitch()}
  <MusicViewSwitch />
{/snippet}

{#if view === "artists"}
  <MusicArtistsView modeSwitch={viewSwitch} />
{:else}
  <LibraryBrowser
    icon="music"
    title={m.common_Music()}
    subtitle={(n) =>
      n === 1
        ? m.music_library_count_one({ count: n })
        : m.music_library_count_many({ count: n })}
    noun={m.common_album()}
    domain={Domain.MUSIC}
    {load}
    {loadPile}
    {loadStatusCounts}
    keyOf={(e) => e.id}
    statusOptions={STATUS_OPTIONS}
    unpickedStatuses={LIBRARY_UNPICKED_STATUSES.MUSIC}
    sorts={SORTS}
    defaultSort="added"
    {itemView}
    columns={COLUMNS}
    bulk={BULK}
    {setFavorite}>
    {#snippet headerActions()}
      {@render viewSwitch()}
    {/snippet}
    {#snippet catalogPreview(query: string, onResults: (n: number) => void)}
      <MusicSearchPanel {query} limit={EMBEDDED_SEARCH_LIMIT} {onResults} />
    {/snippet}
    {#snippet card(
      entry: MusicEntryDto,
      onToggleFavorite: (next: boolean) => void,
    )}
      {@const albumType = entry.album.albumType}
      {#snippet typeBadge()}
        <span
          class="rounded-full bg-black/60 px-1.5 py-0.5 text-[0.6rem] font-bold text-white">
          {albumTypeLabel(albumType!)}
        </span>
      {/snippet}
      <PosterCard
        href={workPath({ domain: "MUSIC", sourceId: entry.album.sourceId })}
        src={entry.album.coverUrl}
        title={entry.album.title}
        favorite={entry.favorite}
        square
        badge={albumType && albumType !== "Album" ? typeBadge : undefined}
        {onToggleFavorite}>
        {#snippet meta()}
          {#if entry.album.artists.length > 0}
            <span class="text-dim block truncate text-xs">
              {entry.album.artists.join(", ")}
            </span>
          {/if}
          <span class="timecode text-[0.7rem]">
            {MUSIC_STATUS_LABELS[entry.status]}{#if entry.rating !== null}
              · ★ {formatRating(entry.rating)}{/if}
          </span>
        {/snippet}
      </PosterCard>
    {/snippet}
  </LibraryBrowser>
{/if}

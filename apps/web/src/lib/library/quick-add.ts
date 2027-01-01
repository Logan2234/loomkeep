import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
import { labeledOptions } from "#lib/ui/options.js";

import { type SelectOption } from "#lib/types/select-option.js";

import {
  bulkUpdateLibraryEntries,
  deleteBookEntry,
  deleteGameEntry,
  deleteLibraryEntry,
  deleteMusicEntry,
  deletePodcastEntry,
  getBookDetail,
  getGameDetail,
  getMediaDetail,
  getMusicDetail,
  getPodcastDetail,
  updateBookEntry,
  updateGameEntry,
  updateLibraryEntry,
  updateMusicEntry,
  updatePodcastEntry,
  upsertBookEntry,
  upsertGameEntry,
  upsertLibraryEntry,
  upsertMusicEntry,
  upsertPodcastEntry,
} from "#lib/api/client.js";
import { keys } from "#lib/api/keys.js";
import {
  BOOK_STATUS_LABELS,
  GAME_STATUS_LABELS,
  MEDIA_STATUS_META,
  MUSIC_STATUS_LABELS,
  PODCAST_STATUS_LABELS,
} from "#lib/constants/status-labels.js";
import { m } from "#lib/paraglide/messages.js";
import { presentParts } from "#lib/ui/format.js";
import type { ListItemTargetType } from "@loomkeep/shared/contracts";
import type {
  BookStatus,
  EntryStatus,
  GameStatus,
  MediaType,
  MusicStatus,
  PodcastStatus,
} from "@loomkeep/shared/enums";
import { type WorkPage, isAnimeUnaired } from "@loomkeep/shared/rules";

interface QuickAddView {
  upcoming?: boolean;
  title: string;
  coverUrl: string | null;
  /** Kind, year and creator, as far as the source knows them. */
  meta: string[];
  entryId: string | null;
  /** The cached work id lists point at; null until the work is tracked. */
  itemId: string | null;
  /** The same id, known too for a work stored but not tracked. */
  targetId: string | null;
  status: string | null;
  /** Reading progress, for a book already on the shelf. */
  progress: string | null;
}

export interface QuickAddDomain {
  listType: ListItemTargetType;
  /** Without "dropped" nor "paused": nobody adds a work to put it aside. */
  statuses: SelectOption[];
  /** Every status the domain has, for an entry already in another one. */
  labels: Record<string, string>;
  /** What picking "completed" does beyond the status, when it does more. */
  completedHint: string | null;
  key: readonly unknown[];
  fetch: () => Promise<unknown>;
  view: (detail: unknown) => QuickAddView;
  add: (
    detail: unknown,
    status: string,
  ) => Promise<{ entryId: string; itemId: string }>;
  setStatus: (entryId: string, status: string) => Promise<unknown>;
  remove: (entryId: string) => Promise<unknown>;
}

/** A domain on its own types, which its detail and statuses are checked by. */
interface TypedDomain<Detail, Status extends string> extends Omit<
  QuickAddDomain,
  "statuses" | "fetch" | "view" | "add" | "setStatus"
> {
  statuses: SelectOption<Status>[];
  fetch: () => Promise<Detail>;
  view: (detail: Detail) => QuickAddView;
  add: (
    detail: Detail,
    status: Status,
  ) => Promise<{ entryId: string; itemId: string }>;
  setStatus: (entryId: string, status: Status) => Promise<unknown>;
}

// The panel shows any domain without knowing which. It only hands back what
// the domain gave it: its fetched detail, one of its statuses.
function untyped<Detail, Status extends string>(
  domain: TypedDomain<Detail, Status>,
): QuickAddDomain {
  return {
    ...domain,
    view: (detail) => domain.view(detail as Detail),
    add: (detail, status) => domain.add(detail as Detail, status as Status),
    setStatus: (entryId, status) => domain.setStatus(entryId, status as Status),
  };
}

// A series is "seen" once its aired episodes are: the bulk endpoint marks
// them, as the library's bulk "Terminé" does. A plain status patch wouldn't.
function setMediaStatus(entryId: string, status: EntryStatus) {
  return status === "COMPLETED"
    ? bulkUpdateLibraryEntries({ ids: [entryId], status: "COMPLETED" })
    : updateLibraryEntry(entryId, { status });
}

function mediaDomain(type: MediaType, id: string): QuickAddDomain {
  return untyped<Awaited<ReturnType<typeof getMediaDetail>>, EntryStatus>({
    listType: "MEDIA",
    statuses: [
      { value: "PLANNED", label: m.media_status_planned() },
      ...(type === "MOVIE"
        ? []
        : [
            {
              value: "WATCHING" as const,
              label: m.library_status_in_progress(),
            },
          ]),
      { value: "COMPLETED", label: m.quick_add_seen() },
    ],
    labels: Object.fromEntries(
      Object.entries(MEDIA_STATUS_META).map(([k, v]) => [k, v.label]),
    ),
    completedHint: type === "MOVIE" ? null : m.quick_add_series_seen_hint(),
    key: keys.media.detail(type, id),
    fetch: () => getMediaDetail(type, id),
    view: (d) => {
      return {
        title: d.title,
        coverUrl: d.coverUrl,
        meta: presentParts(MEDIA_TYPE_LABEL[type], d.year),
        entryId: d.entry?.id ?? null,
        itemId: d.entry?.mediaItem.id ?? null,
        targetId: d.entry?.mediaItem.id ?? d.commentTargetId,
        status: d.entry?.status ?? null,
        upcoming:
          d.movieRelease?.upcoming ||
          (type === "ANIME" && isAnimeUnaired(d.airingStatus)),
        progress: null,
      };
    },
    add: async (d, status) => {
      const entry = await upsertLibraryEntry({
        source: d.source,
        sourceId: d.sourceId,
        type: d.type,
        status: status === "WATCHING" ? "WATCHING" : "PLANNED",
      });
      if (status === "COMPLETED") await setMediaStatus(entry.id, status);
      return { entryId: entry.id, itemId: entry.mediaItem.id };
    },
    setStatus: setMediaStatus,
    remove: deleteLibraryEntry,
  });
}

function gameDomain(id: string): QuickAddDomain {
  return untyped({
    listType: "GAME",
    statuses: labeledOptions<GameStatus>(GAME_STATUS_LABELS, [
      "BACKLOG",
      "PLAYING",
      "ONGOING",
      "COMPLETED",
    ]),
    labels: GAME_STATUS_LABELS,
    completedHint: null,
    key: keys.games.detail("igdb", id),
    fetch: () => getGameDetail("igdb", id),
    view: (d) => {
      return {
        title: d.title,
        coverUrl: d.coverUrl,
        meta: presentParts(m.common_game(), d.year, d.developers[0]),
        entryId: d.entry?.id ?? null,
        itemId: d.entry?.game.id ?? null,
        targetId: d.entry?.game.id ?? d.commentTargetId,
        status: d.entry?.status ?? null,
        upcoming: d.upcoming,
        progress: null,
      };
    },
    add: async (d, status) => {
      const entry = await upsertGameEntry({
        source: d.source,
        sourceId: d.sourceId,
        status,
      });
      return { entryId: entry.id, itemId: entry.game.id };
    },
    setStatus: (entryId, status) => updateGameEntry(entryId, { status }),
    remove: deleteGameEntry,
  });
}

function bookDomain(id: string): QuickAddDomain {
  return untyped({
    listType: "BOOK",
    statuses: labeledOptions<BookStatus>(BOOK_STATUS_LABELS, [
      "TO_READ",
      "READING",
      "READ",
    ]),
    labels: BOOK_STATUS_LABELS,
    completedHint: null,
    // No edition: the key the book page itself starts from.
    key: keys.books.detail("open_library", id, undefined),
    fetch: () => getBookDetail("open_library", id),
    view: (d) => {
      const pages = d.entry?.referencePageCount ?? d.pageCount;
      return {
        title: d.title,
        coverUrl: d.coverUrl,
        meta: presentParts(m.common_book(), d.year, d.authors[0]),
        entryId: d.entry?.id ?? null,
        itemId: d.entry?.book.id ?? null,
        targetId: d.entry?.book.id ?? d.commentTargetId,
        status: d.entry?.status ?? null,
        progress:
          d.entry?.status === "READING" && pages
            ? m.quick_add_book_progress({
                page: d.entry.currentPage,
                total: pages,
              })
            : null,
      };
    },
    add: async (d, status) => {
      const entry = await upsertBookEntry({
        source: d.source,
        sourceId: d.sourceId,
        status,
        editionKey: d.editionKey,
        referencePageCount: d.pageCount,
      });
      return { entryId: entry.id, itemId: entry.book.id };
    },
    setStatus: (entryId, status) => updateBookEntry(entryId, { status }),
    remove: deleteBookEntry,
  });
}

function musicDomain(id: string): QuickAddDomain {
  return untyped({
    listType: "MUSIC",
    statuses: labeledOptions<MusicStatus>(MUSIC_STATUS_LABELS, [
      "TO_LISTEN",
      "LISTENING",
      "LISTENED",
    ]),
    labels: MUSIC_STATUS_LABELS,
    completedHint: null,
    key: keys.music.detail("musicbrainz", id),
    fetch: () => getMusicDetail("musicbrainz", id),
    view: (d) => {
      return {
        title: d.title,
        coverUrl: d.coverUrl,
        meta: presentParts(m.music_album(), d.year, d.artists[0]),
        entryId: d.entry?.id ?? null,
        itemId: d.entry?.album.id ?? null,
        targetId: d.entry?.album.id ?? d.commentTargetId,
        status: d.entry?.status ?? null,
        progress: null,
      };
    },
    add: async (d, status) => {
      const entry = await upsertMusicEntry({
        source: d.source,
        sourceId: d.sourceId,
        status,
      });
      return { entryId: entry.id, itemId: entry.album.id };
    },
    setStatus: (entryId, status) => updateMusicEntry(entryId, { status }),
    remove: deleteMusicEntry,
  });
}

function podcastDomain(id: string): QuickAddDomain {
  return untyped({
    listType: "PODCAST",
    statuses: labeledOptions<PodcastStatus>(PODCAST_STATUS_LABELS, [
      "TO_LISTEN",
      "LISTENING",
      "LISTENED",
    ]),
    labels: PODCAST_STATUS_LABELS,
    completedHint: null,
    key: keys.podcasts.detail("podcast_index", id),
    fetch: () => getPodcastDetail("podcast_index", id),
    view: (d) => {
      return {
        title: d.title,
        coverUrl: d.coverUrl,
        meta: presentParts(m.podcast_kind(), d.author),
        entryId: d.entry?.id ?? null,
        itemId: d.entry?.podcast.id ?? null,
        targetId: d.entry?.podcast.id ?? d.commentTargetId,
        status: d.entry?.status ?? null,
        progress: null,
      };
    },
    add: async (d, status) => {
      const entry = await upsertPodcastEntry({
        source: d.source,
        sourceId: d.sourceId,
        status,
      });
      return { entryId: entry.id, itemId: entry.podcast.id };
    },
    setStatus: (entryId, status) => updatePodcastEntry(entryId, { status }),
    remove: deletePodcastEntry,
  });
}

export function quickAddDomain(target: WorkPage): QuickAddDomain {
  switch (target.domain) {
    case "MEDIA":
      return mediaDomain(target.type, target.sourceId);
    case "GAMES":
      return gameDomain(target.sourceId);
    case "BOOKS":
      return bookDomain(target.sourceId);
    case "MUSIC":
      return musicDomain(target.sourceId);
    case "PODCASTS":
      return podcastDomain(target.sourceId);
  }
}

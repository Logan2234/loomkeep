import { m } from "#lib/paraglide/messages.js";
import {
  type MediaFilterStatus,
  type SavedViewDomain,
} from "@loomkeep/shared/contracts";
import {
  type BookStatus,
  type EntryStatus,
  type GameStatus,
  type MusicStatus,
  type PodcastStatus,
} from "@loomkeep/shared/enums";

export const MEDIA_STATUS_META: Record<
  EntryStatus,
  { label: string; cls: string }
> = {
  PLANNED: {
    get label() {
      return m.media_status_planned();
    },
    cls: "bg-surface-2 text-dim",
  },
  WATCHING: {
    get label() {
      return m.library_status_in_progress();
    },
    cls: "bg-accent text-accent-fg",
  },
  REWATCHING: {
    get label() {
      return m.media_status_rewatching();
    },
    cls: "border border-accent text-accent",
  },
  UP_TO_DATE: {
    get label() {
      return m.media_status_caught_up();
    },
    cls: "border border-success text-success",
  },
  COMPLETED: {
    get label() {
      return m.library_status_completed();
    },
    cls: "bg-success/15 text-success",
  },
  DROPPED: {
    get label() {
      return m.library_status_dropped();
    },
    cls: "border border-danger text-danger",
  },
};

export const MEDIA_STATUS_DESC: Record<EntryStatus, string> = {
  get PLANNED() {
    return m.media_status_planned_hint();
  },
  get WATCHING() {
    return m.media_status_watching_hint();
  },
  get REWATCHING() {
    return m.media_status_rewatching_hint();
  },
  get UP_TO_DATE() {
    return m.media_status_caught_up_hint();
  },
  get COMPLETED() {
    return m.media_status_completed_hint();
  },
  get DROPPED() {
    return m.library_status_dropped_description();
  },
};

export const BOOK_STATUS_LABELS: Record<BookStatus, string> = {
  get TO_READ() {
    return m.book_status_to_read();
  },
  get READING() {
    return m.book_status_reading();
  },
  get PAUSED() {
    return m.media_status_paused();
  },
  get READ() {
    return m.book_status_read();
  },
  get DROPPED() {
    return m.library_status_dropped();
  },
};

export const BOOK_STATUS_ORDER: BookStatus[] = [
  "TO_READ",
  "READING",
  "PAUSED",
  "READ",
  "DROPPED",
];

export const BOOK_STATUS_META: Record<
  BookStatus,
  { label: string; cls: string }
> = {
  TO_READ: {
    get label() {
      return m.book_status_to_read();
    },
    cls: "bg-surface-2 text-dim",
  },
  READING: {
    get label() {
      return m.book_status_reading();
    },
    cls: "bg-accent text-accent-fg",
  },
  PAUSED: {
    get label() {
      return m.media_status_paused();
    },
    cls: "bg-surface-2 text-soft",
  },
  READ: {
    get label() {
      return m.book_status_read();
    },
    cls: "bg-success/15 text-success",
  },
  DROPPED: {
    get label() {
      return m.library_status_dropped();
    },
    cls: "border border-danger text-danger",
  },
};

export const BOOK_STATUS_DESC: Record<BookStatus, string> = {
  get TO_READ() {
    return m.library_status_backlog_description();
  },
  get READING() {
    return m.book_status_reading_description();
  },
  get PAUSED() {
    return m.library_status_paused_description();
  },
  get READ() {
    return m.book_status_read_description();
  },
  get DROPPED() {
    return m.library_status_dropped_description();
  },
};

export const BOOK_STATUS_SEG_ACTIVE: Record<BookStatus, string> = {
  TO_READ: "bg-surface text-fg shadow-sm",
  READING: "bg-accent text-accent-fg",
  PAUSED: "bg-surface text-fg shadow-sm",
  READ: "bg-success/20 text-success",
  DROPPED: "text-danger shadow-[inset_0_0_0_1px_var(--color-danger)]",
};

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  get BACKLOG() {
    return m.game_status_backlog();
  },
  get PLAYING() {
    return m.game_status_playing();
  },
  get ONGOING() {
    return m.game_status_ongoing();
  },
  get PAUSED() {
    return m.media_status_paused();
  },
  get COMPLETED() {
    return m.library_status_completed();
  },
  get DROPPED() {
    return m.library_status_dropped();
  },
};

export const GAME_STATUS_ORDER: GameStatus[] = [
  "BACKLOG",
  "PLAYING",
  "ONGOING",
  "PAUSED",
  "COMPLETED",
  "DROPPED",
];

export const GAME_STATUS_META: Record<
  GameStatus,
  { label: string; cls: string }
> = {
  BACKLOG: {
    get label() {
      return m.game_status_backlog();
    },
    cls: "bg-surface-2 text-dim",
  },
  PLAYING: {
    get label() {
      return m.game_status_playing();
    },
    cls: "bg-accent text-accent-fg",
  },
  ONGOING: {
    get label() {
      return m.game_status_ongoing();
    },
    cls: "border border-accent text-accent",
  },
  PAUSED: {
    get label() {
      return m.media_status_paused();
    },
    cls: "bg-surface-2 text-soft",
  },
  COMPLETED: {
    get label() {
      return m.library_status_completed();
    },
    cls: "bg-success/15 text-success",
  },
  DROPPED: {
    get label() {
      return m.library_status_dropped();
    },
    cls: "border border-danger text-danger",
  },
};

export const GAME_STATUS_DESC: Record<GameStatus, string> = {
  get BACKLOG() {
    return m.library_status_backlog_description();
  },
  get PLAYING() {
    return m.game_status_playing_description();
  },
  get ONGOING() {
    return m.game_status_ongoing_description();
  },
  get PAUSED() {
    return m.library_status_paused_description();
  },
  get COMPLETED() {
    return m.game_status_completed_description();
  },
  get DROPPED() {
    return m.library_status_dropped_description();
  },
};

export const GAME_STATUS_SEG_ACTIVE: Record<GameStatus, string> = {
  BACKLOG: "bg-surface text-fg shadow-sm",
  PLAYING: "bg-accent text-accent-fg",
  ONGOING: "bg-accent text-accent-fg",
  PAUSED: "bg-surface text-fg shadow-sm",
  COMPLETED: "bg-success/20 text-success",
  DROPPED: "text-danger shadow-[inset_0_0_0_1px_var(--color-danger)]",
};

export const MUSIC_STATUS_LABELS: Record<MusicStatus, string> = {
  get TO_LISTEN() {
    return m.music_status_to_listen();
  },
  get LISTENING() {
    return m.music_status_listening();
  },
  get LISTENED() {
    return m.music_status_listened();
  },
  get DROPPED() {
    return m.library_status_dropped();
  },
};

export const MUSIC_STATUS_ORDER: MusicStatus[] = [
  "TO_LISTEN",
  "LISTENING",
  "LISTENED",
  "DROPPED",
];

export const MUSIC_STATUS_META: Record<
  MusicStatus,
  { label: string; cls: string }
> = {
  TO_LISTEN: {
    get label() {
      return m.music_status_to_listen();
    },
    cls: "bg-surface-2 text-dim",
  },
  LISTENING: {
    get label() {
      return m.music_status_listening();
    },
    cls: "bg-accent text-accent-fg",
  },
  LISTENED: {
    get label() {
      return m.music_status_listened();
    },
    cls: "bg-success/15 text-success",
  },
  DROPPED: {
    get label() {
      return m.library_status_dropped();
    },
    cls: "border border-danger text-danger",
  },
};

export const MUSIC_STATUS_DESC: Record<MusicStatus, string> = {
  get TO_LISTEN() {
    return m.music_status_to_listen_description();
  },
  get LISTENING() {
    return m.music_status_listening_description();
  },
  get LISTENED() {
    return m.music_status_listened_description();
  },
  get DROPPED() {
    return m.library_status_dropped_description();
  },
};

export const MUSIC_STATUS_SEG_ACTIVE: Record<MusicStatus, string> = {
  TO_LISTEN: "bg-surface text-fg shadow-sm",
  LISTENING: "bg-accent text-accent-fg",
  LISTENED: "bg-success/20 text-success",
  DROPPED: "text-danger shadow-[inset_0_0_0_1px_var(--color-danger)]",
};

/**
 * The same steps as an album, not the same words: a podcast is followed for
 * years, and "to listen to" already says how many episodes wait.
 */
export const PODCAST_STATUS_LABELS: Record<PodcastStatus, string> = {
  get TO_LISTEN() {
    return m.podcast_status_to_listen();
  },
  get LISTENING() {
    return m.podcast_status_listening();
  },
  get LISTENED() {
    return m.podcast_status_listened();
  },
  get DROPPED() {
    return m.podcast_status_dropped();
  },
};
export const PODCAST_STATUS_ORDER: PodcastStatus[] = MUSIC_STATUS_ORDER;
export const PODCAST_STATUS_META: Record<
  PodcastStatus,
  { label: string; cls: string }
> = {
  TO_LISTEN: {
    get label() {
      return PODCAST_STATUS_LABELS.TO_LISTEN;
    },
    cls: MUSIC_STATUS_META.TO_LISTEN.cls,
  },
  LISTENING: {
    get label() {
      return PODCAST_STATUS_LABELS.LISTENING;
    },
    cls: MUSIC_STATUS_META.LISTENING.cls,
  },
  LISTENED: {
    get label() {
      return PODCAST_STATUS_LABELS.LISTENED;
    },
    cls: MUSIC_STATUS_META.LISTENED.cls,
  },
  DROPPED: {
    get label() {
      return PODCAST_STATUS_LABELS.DROPPED;
    },
    cls: MUSIC_STATUS_META.DROPPED.cls,
  },
};
export const PODCAST_STATUS_SEG_ACTIVE: Record<PodcastStatus, string> =
  MUSIC_STATUS_SEG_ACTIVE;

export const PODCAST_STATUS_DESC: Record<PodcastStatus, string> = {
  get TO_LISTEN() {
    return m.podcast_status_to_listen_description();
  },
  get LISTENING() {
    return m.podcast_status_listening_description();
  },
  get LISTENED() {
    return m.podcast_status_listened_description();
  },
  get DROPPED() {
    return m.podcast_status_dropped_description();
  },
};

export const MEDIA_STATUS_ORDER = [
  "WATCHING",
  "REWATCHING",
  "PLANNED",
  "UP_TO_DATE",
  "COMPLETED",
  "DORMANT",
  "GHOST",
  "DROPPED",
] as const satisfies readonly MediaFilterStatus[];

export function mediaFilterLabel(status: MediaFilterStatus): string {
  if (status === "DORMANT") return m.media_status_paused();
  if (status === "GHOST") return m.media_status_ghost();
  return MEDIA_STATUS_META[status].label;
}

/**
 * What a library's works view shows while no status pill is picked: what's
 * still ahead. The finished and dropped show once their own pill is picked.
 */
export const LIBRARY_UNPICKED_STATUSES = {
  MEDIA: [
    "WATCHING",
    "REWATCHING",
    "PLANNED",
    "DORMANT",
    "GHOST",
  ] satisfies MediaFilterStatus[],
  GAMES: ["BACKLOG", "PLAYING", "ONGOING", "PAUSED"] satisfies GameStatus[],
  BOOKS: ["TO_READ", "READING", "PAUSED"] satisfies BookStatus[],
  MUSIC: ["TO_LISTEN", "LISTENING"] satisfies MusicStatus[],
  PODCASTS: ["TO_LISTEN", "LISTENING"] satisfies PodcastStatus[],
} satisfies Record<SavedViewDomain, string[]>;

import type {
  BookSagaMemberDto,
  GameSagaMemberDto,
  MusicDiscographyAlbumDto,
  SagaMemberDto,
} from "#lib/api/generated/contracts.js";
import {
  BOOK_STATUS_META,
  GAME_STATUS_META,
  MEDIA_STATUS_META,
  MUSIC_STATUS_META,
} from "#lib/constants/status-labels.js";
import { gameReleaseLabel } from "#lib/games/game-release.js";
import { m } from "#lib/paraglide/messages.js";
import { formatDate, joinMeta } from "#lib/ui/format.js";
import type {
  LibrarySagaDto,
  LibrarySagasDto,
} from "@loomkeep/shared/contracts";
import type {
  BookStatus,
  EntryStatus,
  GameStatus,
  MusicStatus,
} from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";

/**
 * One work of a saga as the saga block and the sagas view draw it, whatever
 * its domain: each domain maps its own DTO onto this.
 */
export interface SagaMemberView {
  id: string;
  title: string;
  coverUrl: string | null;
  href: string;
  /** Year, format… or the release date of an announced work. */
  meta: string;
  /** Its own number in the saga (a book's volume); null to count in order. */
  position: number | null;
  upcoming: boolean;
  /** Counts in the progress: finished (or caught up). */
  seen: boolean;
  /** A work given up on is no longer "next". */
  dropped: boolean;
  segmentClass: string;
  badge:
    | { domain: "MEDIA"; status: EntryStatus }
    | { domain: "BOOKS"; status: BookStatus }
    | { domain: "GAMES"; status: GameStatus }
    | { domain: "MUSIC"; status: MusicStatus }
    | null;
}

export interface LibrarySagaView {
  key: string;
  title: string;
  /** What the saga is made of ("Films", "Animés"), when it can vary. */
  kind: string | null;
  members: SagaMemberView[];
  next: SagaMemberView | null;
  seen: number;
  released: number;
  finishedAt: string | null;
}

export interface LibrarySagasView {
  inProgress: LibrarySagaView[];
  waiting: LibrarySagaView[];
  finished: LibrarySagaView[];
}

/** What a saga says and does in its domain's words: watched, read, completed. */
export interface SagaFinishing {
  progress: (counts: { seen: number; total: number }) => string;
  /** The action on every work already out. */
  label: string;
  /** The status it gives them. */
  status: string;
  /** False when there was nothing to mark (a season with no episode yet). */
  finish: (member: SagaMemberView) => Promise<boolean>;
}

type SagaWords = Omit<SagaFinishing, "finish">;

const progressIn =
  (one: SagaFinishing["progress"], many: SagaFinishing["progress"]) =>
  (counts: { seen: number; total: number }) =>
    (counts.seen > 1 ? many : one)(counts);

export const mediaSagaWords = (): SagaWords => ({
  progress: progressIn(m.media_saga_progress_one, m.media_saga_progress_many),
  label: m.media_saga_finish_all(),
  status: MEDIA_STATUS_META.COMPLETED.label,
});

export const bookSagaWords = (): SagaWords => ({
  progress: progressIn(m.book_saga_progress_one, m.book_saga_progress_many),
  label: m.book_saga_finish_all(),
  status: BOOK_STATUS_META.READ.label,
});

export const gameSagaWords = (): SagaWords => ({
  progress: progressIn(m.game_saga_progress_one, m.game_saga_progress_many),
  label: m.game_saga_finish_all(),
  status: GAME_STATUS_META.COMPLETED.label,
});

/** The works out but not finished: what "mark all" is about. */
export const sagaUnfinished = (members: SagaMemberView[]) =>
  members.filter((x) => !x.upcoming && !x.seen);

/** The work a saga leads to: what comes next, or the last of a finished one. */
export const sagaFocus = (saga: LibrarySagaView): SagaMemberView =>
  saga.next ?? saga.members.at(-1)!;

const STATUS_META: Record<string, Record<string, { label: string }>> = {
  MEDIA: MEDIA_STATUS_META,
  BOOKS: BOOK_STATUS_META,
  GAMES: GAME_STATUS_META,
  MUSIC: MUSIC_STATUS_META,
};

/** A member's status in words, null when it isn't in the library. */
export const sagaMemberStatus = ({ badge }: SagaMemberView): string | null =>
  badge && STATUS_META[badge.domain][badge.status].label;

/** How many posters a fan holds. */
export const SAGA_FAN_SIZE = 5;

/**
 * The posters fanned out: those around the work the saga leads to, moved just
 * enough to hold the one being pointed at.
 */
export function fanWindow(
  members: SagaMemberView[],
  focusId: string,
  pointedId: string | null,
): SagaMemberView[] {
  const indexOf = (id: string) => members.findIndex((x) => x.id === id);
  const lastStart = Math.max(0, members.length - SAGA_FAN_SIZE);
  let start = Math.min(
    lastStart,
    Math.max(0, indexOf(focusId) - Math.floor(SAGA_FAN_SIZE / 2)),
  );

  const pointed = pointedId === null ? -1 : indexOf(pointedId);
  if (pointed >= 0 && pointed < start) start = pointed;
  if (pointed >= start + SAGA_FAN_SIZE) start = pointed - SAGA_FAN_SIZE + 1;

  return members.slice(start, start + SAGA_FAN_SIZE);
}

/** A domain's sagas, as the sagas view lists them. */
export function librarySagasView<M>(
  sagas: LibrarySagasDto<M>,
  member: (x: M) => SagaMemberView,
  kind: (saga: LibrarySagaDto<M>) => string | null = () => null,
): LibrarySagasView {
  const view = (saga: LibrarySagaDto<M>): LibrarySagaView => ({
    key: saga.key,
    title: saga.title,
    kind: kind(saga),
    members: saga.members.map(member),
    next: saga.next ? member(saga.next) : null,
    seen: saga.seen,
    released: saga.released,
    finishedAt: saga.finishedAt,
  });
  return {
    inProgress: sagas.inProgress.map(view),
    waiting: sagas.waiting.map(view),
    finished: sagas.finished.map(view),
  };
}

// ── Films and anime ──

const SEGMENT_COLORS: Record<EntryStatus, string> = {
  COMPLETED: "bg-success",
  UP_TO_DATE: "bg-success",
  WATCHING: "bg-accent",
  REWATCHING: "bg-success",
  PLANNED: "bg-dim/55",
  DROPPED: "bg-danger",
};

/** A saga segment's fill: the work's status, faint when not tracked. */
const sagaSegmentClass = (x: SagaMemberDto) =>
  x.status
    ? SEGMENT_COLORS[x.status]
    : x.upcoming
      ? "border-border border border-dashed"
      : "bg-surface-2";

const sagaMemberHref = (x: SagaMemberDto) =>
  workPath({ domain: "MEDIA", type: x.type, sourceId: x.sourceId });

/** The year, or the release date of an announced work. */
const sagaMemberMeta = (x: SagaMemberDto) =>
  x.upcoming
    ? m.media_saga_upcoming_on({
        date: x.releaseDate ? formatDate(x.releaseDate) : "—",
      })
    : joinMeta(x.year !== null ? String(x.year) : null);

export const mediaSagaMember = (x: SagaMemberDto): SagaMemberView => ({
  id: x.sourceId,
  title: x.title,
  coverUrl: x.coverUrl,
  href: sagaMemberHref(x),
  meta: sagaMemberMeta(x),
  position: null,
  upcoming: x.upcoming,
  // So does a work still airing that you're caught up on, or one seen again.
  seen:
    x.status === "COMPLETED" ||
    x.status === "UP_TO_DATE" ||
    x.status === "REWATCHING",
  dropped: x.status === "DROPPED",
  segmentClass: sagaSegmentClass(x),
  badge: x.status ? { domain: "MEDIA", status: x.status } : null,
});

// ── Books ──

const BOOK_SEGMENT_COLORS: Record<BookStatus, string> = {
  READ: "bg-success",
  READING: "bg-accent",
  PAUSED: "bg-accent/45",
  TO_READ: "bg-dim/55",
  DROPPED: "bg-danger",
};

export const bookSagaMember = (x: BookSagaMemberDto): SagaMemberView => ({
  id: x.sourceId,
  title: x.title,
  coverUrl: x.coverUrl,
  href: workPath({ domain: "BOOKS", sourceId: x.sourceId }),
  meta: x.year !== null ? String(x.year) : "",
  position: x.position,
  upcoming: false,
  seen: x.status === "READ",
  dropped: x.status === "DROPPED",
  segmentClass: x.status ? BOOK_SEGMENT_COLORS[x.status] : "bg-surface-2",
  badge: x.status ? { domain: "BOOKS", status: x.status } : null,
});

// ── Games ──

const GAME_SEGMENT_COLORS: Record<GameStatus, string> = {
  COMPLETED: "bg-success",
  PLAYING: "bg-accent",
  ONGOING: "bg-accent",
  PAUSED: "bg-accent/45",
  BACKLOG: "bg-dim/55",
  DROPPED: "bg-danger",
};

export const gameSagaMember = (x: GameSagaMemberDto): SagaMemberView => ({
  id: x.sourceId,
  title: x.title,
  coverUrl: x.coverUrl,
  href: workPath({ domain: "GAMES", sourceId: x.sourceId }),
  meta: x.upcoming
    ? (gameReleaseLabel(x.releaseDate, x.releaseDatePrecision) ??
      m.media_saga_upcoming())
    : x.year !== null
      ? String(x.year)
      : "",
  position: null,
  upcoming: x.upcoming,
  seen: x.status === "COMPLETED",
  dropped: x.status === "DROPPED",
  segmentClass: x.status
    ? GAME_SEGMENT_COLORS[x.status]
    : x.upcoming
      ? "border-border border border-dashed"
      : "bg-surface-2",
  badge: x.status ? { domain: "GAMES", status: x.status } : null,
});

// ── Music ──

const MUSIC_SEGMENT_COLORS: Record<MusicStatus, string> = {
  LISTENED: "bg-success",
  LISTENING: "bg-accent",
  TO_LISTEN: "bg-dim/55",
  DROPPED: "bg-danger",
};

/** A studio album of the discography card (MUS-32), drawn as a saga's member. */
export const musicDiscographyMember = (
  x: MusicDiscographyAlbumDto,
): SagaMemberView => ({
  id: x.sourceId,
  title: x.title,
  coverUrl: x.coverUrl,
  href: workPath({ domain: "MUSIC", sourceId: x.sourceId }),
  meta: x.year !== null ? String(x.year) : "",
  position: null,
  upcoming: false,
  seen: x.status === "LISTENED",
  dropped: x.status === "DROPPED",
  segmentClass: x.status ? MUSIC_SEGMENT_COLORS[x.status] : "bg-surface-2",
  badge: x.status ? { domain: "MUSIC", status: x.status } : null,
});

import type { EntryStatus, MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { MediaItemResponseDto } from "./media-item-response.dto";
import { MovieReplayResponseDto } from "./movie-replay-response.dto";
import { ProgressResponseDto } from "./progress-response.dto";

export class LibraryEntryResponseDto {
  id!: string;
  mediaItem!: MediaItemResponseDto;
  status!: EntryStatus;

  /** 0–10, half-points allowed. */
  rating!: number | null;
  notes!: string | null;
  favorite!: boolean;
  startedAt!: string | null;
  finishedAt!: string | null;

  /**
   * The first time it was seen to the end, null when nothing says when. Unlike
   * `finishedAt`, a series' new season leaves it alone.
   */
  firstFinishedAt!: string | null;

  /** When the entry was added to the library (ISO). */
  createdAt!: string;

  /** When the entry was last updated (ISO). */
  updatedAt!: string;

  /** Most recent viewing (max episode watch, else the movie's finishedAt); null if never. */
  lastWatchedAt!: string | null;

  /** Episode progress, only for series/anime. */
  progress!: ProgressResponseDto | null;

  /** How the user holds this title, if set (NONE = unset). */
  ownershipStatus!: MediaOwnershipStatus;

  /** Free-form detail for DIGITAL/STREAMING (e.g. "Netflix"); null otherwise. */
  ownershipSource!: string | null;

  /** A PHYSICAL copy currently lent to someone. */
  lentOut!: boolean;

  /** A loan runs: a PHYSICAL copy lent out, or a BORROWED one given a person or a date. */
  loanActive!: boolean;

  /** Who it was borrowed from (BORROWED) or lent to (lentOut); a private note. */
  loanPerson!: string | null;

  /** Since when the loan runs (YYYY-MM-DD). */
  loanSince!: string | null;

  /** Series/anime: left out of the new-episode push/email digest (still in the calendar). */
  episodeAlertsMuted!: boolean;
  movieReleaseAlertsEnabled?: boolean;

  /**
   * Being rewatched: a series shows as WATCHING with its progress counted
   * since the rewatch began, a movie shows as PLANNED.
   */
  rewatching!: boolean;

  /** When the rewatch under way began, null without one. */
  rewatchStartedAt!: string | null;

  /**
   * How many times it was seen to the end. A series keeps its count while a new
   * season is under way.
   */
  timesSeen!: number;

  /** Completed rewatches beyond the first viewing, most recent first. */
  replays!: MovieReplayResponseDto[];
}

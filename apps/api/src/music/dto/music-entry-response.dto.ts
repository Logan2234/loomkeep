import type { MusicOwnershipStatus, MusicStatus } from "@loomkeep/shared/enums";
import { AlbumRelistenResponseDto } from "./album-relisten-response.dto";
import { MusicItemResponseDto } from "./music-item-response.dto";

export class MusicEntryResponseDto {
  id!: string;
  album!: MusicItemResponseDto;
  status!: MusicStatus;

  /** 0–10, half-points allowed. */
  rating!: number | null;
  notes!: string | null;
  favorite!: boolean;
  startedAt!: string | null;
  /** The first listen; the later ones are `relistens`. */
  finishedAt!: string | null;

  /** The listens after the first one, most recent first. */
  relistens!: AlbumRelistenResponseDto[];

  /** MusicBrainz recording ids of the tracks starred on this album. Private. */
  favoriteTrackIds!: string[];

  /** When the entry was added to the library (ISO). */
  createdAt!: string;

  /** How the user holds this album, if set (NONE = unset). */
  ownershipStatus!: MusicOwnershipStatus;

  /** Free-form detail for DIGITAL/STREAMING (e.g. "Spotify"); null otherwise. */
  ownershipSource!: string | null;

  /** A PHYSICAL copy currently lent to someone. */
  lentOut!: boolean;

  /** A loan runs: a PHYSICAL copy lent out, or a BORROWED one given a person or a date. */
  loanActive!: boolean;

  /** Who it was borrowed from (BORROWED) or lent to (lentOut); a private note. */
  loanPerson!: string | null;

  /** Since when the loan runs (YYYY-MM-DD). */
  loanSince!: string | null;

  /** The user asked to be told when the album comes out. */
  releaseAlertsEnabled!: boolean;
}

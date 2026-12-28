import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";

/**
 * `GET /media/tracked`: every work of the media library, reduced to what
 * flags a catalogue search result as already tracked — its identity and its
 * effective status (derived from watch progress, as in the library list).
 */
export class TrackedMediaResponseDto {
  type!: MediaType;

  /** The catalogue id, same as `MediaItemResponseDto.sourceId`. */
  sourceId!: string;
  status!: EntryStatus;
}

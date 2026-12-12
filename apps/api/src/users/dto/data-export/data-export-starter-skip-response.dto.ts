import type { DataExportStarterSkip } from "../../../account/data-export.types";

export class DataExportStarterSkipResponseDto implements DataExportStarterSkip {
  /**
   * The kind of work: MOVIE, SERIES, ANIME, GAME or BOOK.
   * @example "MOVIE"
   */
  kind!: string;

  /**
   * Its id in its catalogue (TMDB, IGDB, Open Library).
   * @example "27205"
   */
  sourceId!: string;

  /**
   * When it was swiped "not seen".
   * @example "2026-06-01T12:00:00.000Z"
   */
  createdAt!: string;
}

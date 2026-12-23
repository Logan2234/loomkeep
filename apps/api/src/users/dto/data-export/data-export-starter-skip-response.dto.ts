/** A work swiped "not seen" on the starter deck (UX-09), never dealt again. */
export class DataExportStarterSkipResponseDto {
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

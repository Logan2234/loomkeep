/** How many starter deck lots of a domain the user played to the end. */
export class DataExportStarterLotsResponseDto {
  /**
   * The domain: MEDIA, GAMES or BOOKS.
   * @example "MEDIA"
   */
  domain!: string;

  /**
   * Lots of ten works played to the end.
   * @example 3
   */
  finished!: number;
}

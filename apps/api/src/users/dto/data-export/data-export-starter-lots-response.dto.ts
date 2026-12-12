import type { DataExportStarterLots } from "../../../account/data-export.types";

export class DataExportStarterLotsResponseDto implements DataExportStarterLots {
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

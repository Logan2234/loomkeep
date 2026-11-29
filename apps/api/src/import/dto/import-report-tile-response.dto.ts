import type { ImportReportTileId } from "@loomkeep/shared/contracts";

/** One figure of a committed import, which the client labels from its id. */
export class ImportReportTileResponseDto {
  id!: ImportReportTileId;
  value!: number;

  /** Media tiles only: titles imported without watch history. */
  watchlistCount?: number;
}

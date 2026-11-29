import { ImportReportTileResponseDto } from "./import-report-tile-response.dto";

/** Outcome of a committed import. */
export class ImportReportResponseDto {
  /** True when the run first wiped the user's library (destructive replace). */
  overwrite!: boolean;
  tiles!: ImportReportTileResponseDto[];
}

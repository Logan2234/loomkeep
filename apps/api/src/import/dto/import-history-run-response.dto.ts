import { ImportRunResponseDto } from "./import-last-run-response.dto";

/** An import attempt retained in the account's personal audit history. */
export class ImportHistoryRunResponseDto extends ImportRunResponseDto {
  /** Stable identifier for rendering and pagination. */
  id!: string;

  /** Whether this run replaced the existing library for its domain first. */
  overwrite!: boolean;
  startedAt!: string;
}

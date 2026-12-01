import type { ImportSource } from "@loomkeep/shared/contracts";
import type { Domain } from "@loomkeep/shared/enums";
import { ImportReportTileResponseDto } from "./import-report-tile-response.dto";

/** The user's most recent import attempt, whatever its outcome. */
export class ImportRunResponseDto {
  sourceId!: ImportSource;

  /** Null on rows written before the column existed — see ImportRun. */
  domain!: Domain | null;

  /** "SUCCESS" or "FAILURE", mirroring ImportRun.status. */
  status!: string;

  /** Items actually written (the user's kept selection). */
  itemCount!: number;

  /** The committed report's figures; null on failure and on old runs. */
  tiles!: ImportReportTileResponseDto[] | null;

  /** Old runs only: their figures as text, from before tiles were kept. */
  summary!: string | null;

  /** ISO-8601 instant. */
  finishedAt!: string;
}

/**
 * Response of `GET /import/last-run`. Wrapped rather than nullable at the top
 * level so the endpoint always answers with an object — "never imported" is a
 * state the UI renders, not an empty body it has to guess at.
 */
export class ImportLastRunResponseDto {
  run!: ImportRunResponseDto | null;
}

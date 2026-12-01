import type { Domain } from "@loomkeep/shared/enums";
import type { DataExportLoan } from "../../../account/data-export.types";

export class DataExportLoanResponseDto implements DataExportLoan {
  /**
   * The library the entry belongs to.
   * @example "BOOKS"
   */
  domain!: Domain;

  /**
   * The work lent or borrowed.
   * @example "Dune"
   */
  title!: string;

  /**
   * LENT or BORROWED.
   * @example "LENT"
   */
  direction!: DataExportLoan["direction"];

  /**
   * Who it was lent to or borrowed from.
   * @example "Léa"
   */
  person!: string | null;

  /**
   * Since when, as a date.
   * @example "2026-09-01"
   */
  since!: string | null;

  /**
   * When it came back, if it did.
   * @example "2026-10-01T18:00:00.000Z"
   */
  returnedAt!: string | null;
}

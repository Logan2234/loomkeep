import { BookSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A book as returned by a live catalogue search (not persisted). */
export class BookSummaryResponseDto {
  // BookSource has a single member today — see games' equivalent DTO for why
  // this needs an explicit hint rather than relying on the swagger plugin.
  @ApiProperty({ enum: BookSource })
  source!: BookSource;

  sourceId!: string;
  title!: string;

  /** Author names, when known. */
  authors!: string[];

  /** First publication year, when known. */
  year!: number | null;
  coverUrl!: string | null;

  /**
   * 18+ title. Restricted per-account like media, but Open Library carries no
   * maturity rating, so it is always false today — the plumbing stays in place
   * for the day a source exposes one.
   */
  isAdult!: boolean;
}

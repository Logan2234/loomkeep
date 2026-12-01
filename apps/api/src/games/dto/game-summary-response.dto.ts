import { GameSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A game as returned by a live catalogue search (not persisted). */
export class GameSummaryResponseDto {
  // GameSource has a single member today — TS collapses a one-key union to
  // its literal, so the swagger plugin's union-based enum detection (which
  // needs a real UnionType) can't see it and would otherwise emit `string`.
  @ApiProperty({ enum: GameSource })
  source!: GameSource;

  sourceId!: string;
  title!: string;

  /** First release year, when known. */
  year!: number | null;
  coverUrl!: string | null;

  /** 18+ title (IGDB "Erotic" theme). Restricted per-account, like media. */
  isAdult!: boolean;
}

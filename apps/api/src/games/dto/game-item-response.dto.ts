import { GameSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A persisted game referenced by at least one user (on-demand cache). */
export class GameItemResponseDto {
  id!: string;
  title!: string;
  coverUrl!: string | null;

  // See game-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: GameSource })
  canonicalSource!: GameSource;

  /** External ID in `canonicalSource`, used to address the game detail page. */
  sourceId!: string;

  /** Not out yet; absent once released. */
  upcoming?: boolean;

  /** Year it first came out; null when the catalogue has no date. */
  releaseYear!: number | null;
}

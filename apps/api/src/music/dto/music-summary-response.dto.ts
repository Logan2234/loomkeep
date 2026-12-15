import { MusicSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** An album as returned by a live catalogue search (not persisted). */
export class MusicSummaryResponseDto {
  // MusicSource has a single member today — see games' equivalent DTO for
  // why this needs an explicit hint rather than relying on the swagger plugin.
  @ApiProperty({ enum: MusicSource })
  source!: MusicSource;

  sourceId!: string;
  title!: string;

  /** Credited artist names, when known. */
  artists!: string[];

  /** First release year, when known. */
  year!: number | null;
  coverUrl!: string | null;

  /** Release-group primary type (Album/EP/Single…), when known. */
  albumType!: string | null;
}

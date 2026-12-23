import { MusicSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A persisted album referenced by at least one user (on-demand cache). */
export class MusicItemResponseDto {
  id!: string;
  title!: string;
  artists!: string[];
  coverUrl!: string | null;
  albumType!: string | null;

  @ApiProperty({ enum: MusicSource })
  canonicalSource!: MusicSource;

  /** External ID in `canonicalSource`, used to address the album detail page. */
  sourceId!: string;

  /** Year it first came out; null when the catalogue has no date. */
  releaseYear!: number | null;
}

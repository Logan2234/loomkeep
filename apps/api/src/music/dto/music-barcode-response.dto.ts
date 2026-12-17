import { MusicSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** The album a scanned disc belongs to (MUS-70). */
export class MusicBarcodeResponseDto {
  @ApiProperty({ enum: MusicSource })
  source!: MusicSource;

  /** The album's (release group's) MusicBrainz id. */
  sourceId!: string;

  /** The disc's format ("CD", "Vinyl", "Cassette"…); null when only a digital edition carries the code. */
  format!: string | null;
}

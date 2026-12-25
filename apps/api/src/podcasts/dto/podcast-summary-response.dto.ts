import { PodcastSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A show as returned by a live catalogue search (not persisted). */
export class PodcastSummaryResponseDto {
  // See music-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: PodcastSource })
  source!: PodcastSource;

  sourceId!: string;
  title!: string;

  /** Who makes it, as the feed says. */
  author!: string | null;
  coverUrl!: string | null;
}

import { PodcastSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A persisted show referenced by at least one user (on-demand cache). */
export class PodcastItemResponseDto {
  id!: string;
  title!: string;
  author!: string | null;
  coverUrl!: string | null;

  @ApiProperty({ enum: PodcastSource })
  canonicalSource!: PodcastSource;

  /** External ID in `canonicalSource`, used to address the show's page. */
  sourceId!: string;
}

import { WorkTargetType } from "@loomkeep/shared/enums";

import { ApiProperty } from "@nestjs/swagger";
/** A list item, or a review's target: any work, season or episode. */
export class ApiV1TargetResponseDto {
  /**
   * What the target is: a work (MEDIA, GAME, BOOK, MUSIC, PODCAST), a SEASON
   * or an EPISODE.
   * @example "MEDIA"
   */
  @ApiProperty({ enum: Object.values(WorkTargetType) })
  type!: WorkTargetType;

  /**
   * The target's id; for a work, its Loomkeep id.
   * @example "cm1q2w3e4r5t6y7u8i9o0p1a"
   */
  id!: string;

  /**
   * The target's title; null when it can't be resolved any more.
   * @example "Dune"
   */
  title!: string | null;

  /**
   * Poster or cover image, when there is one.
   * @example "https://covers.openlibrary.org/b/id/11481354-L.jpg"
   */
  imageUrl!: string | null;

  /**
   * Its page in the web app; null for a target without its own page (a
   * season, an episode).
   * @example "https://loomkeep.app/app/books/OL893415W"
   */
  url!: string | null;
}

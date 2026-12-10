import { CreatorSource } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorWorkResponseDto } from "./person-page-response.dto";

/** A game franchise's page: what it is. Its games come page by page, apart. */
export class FranchisePageResponseDto {
  @ApiProperty({ enum: CreatorSource })
  source!: CreatorSource;

  id!: string;
  name!: string;

  /** Its best known game's cover: IGDB has no picture of a franchise. */
  coverUrl!: string | null;

  /** Its games that have a page of their own: no DLC, edition or port. */
  gameCount!: number;

  /** Its most rated games, for a peek. */
  knownFor!: CreatorWorkResponseDto[];
}

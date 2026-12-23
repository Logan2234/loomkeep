import { CreatorSource, StudioKind } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import { CreatorWorkResponseDto } from "./person-page-response.dto";

/** A studio's page: who it is. Its catalogue comes page by page, apart. */
export class StudioPageResponseDto {
  @ApiProperty({ enum: CreatorSource })
  source!: CreatorSource;

  @ApiProperty({ enum: StudioKind })
  kind!: StudioKind;

  id!: string;
  name!: string;
  logoUrl!: string | null;
  description!: string | null;

  /** "New York City, New York". */
  headquarters!: string | null;

  /** ISO 3166-1 code ("US"). */
  country!: string | null;
  homepage!: string | null;

  /** The company that owns it, with a page of its own. */
  @ApiProperty({ type: CreatorRefResponseDto, nullable: true })
  parent!: CreatorRefResponseDto | null;

  /** Films credited to it (0 for a network or a game company). */
  movieCount!: number;
  seriesCount!: number;

  /** Games it developed that have a page of their own: no DLC, edition or port (0 for a TMDB studio). */
  developedCount!: number;
  publishedCount!: number;

  /** Null when the source doesn't say (always for TMDB). */
  foundedYear!: number | null;

  /** Its most voted titles, for a peek. */
  knownFor!: CreatorWorkResponseDto[];
}

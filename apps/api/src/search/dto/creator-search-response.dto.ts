import {
  CreatorGroupKey,
  CreatorSearchKind,
  CreatorSource,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

/** A person, a studio or a franchise `GET /search/creators` found. */
export class CreatorSearchHitResponseDto {
  @ApiProperty({ enum: CreatorSource })
  source!: CreatorSource;

  id!: string;

  @ApiProperty({ enum: CreatorSearchKind })
  kind!: CreatorSearchKind;

  name!: string;

  /** A photo for a person, a logo for a studio; none for a franchise. */
  imageUrl!: string | null;

  /**
   * At most three covers: a franchise's most rated games, or what a TMDB
   * person is known for. Empty otherwise.
   */
  covers!: string[];

  /** A TMDB person's main trade. */
  @ApiProperty({ enum: CreatorGroupKey, nullable: true })
  role!: CreatorGroupKey | null;

  /** What a person or an author is known for, at most two titles. */
  knownFor!: string[];

  /** A studio's country, ISO 3166-1 alpha-2. */
  country!: string | null;

  /** An IGDB company that developed games. */
  developer!: boolean;

  /** An IGDB company that published games. */
  publisher!: boolean;

  /**
   * Matches the name well enough to show above the works. The others are
   * namesakes and lesser-known matches, for when no work matches.
   */
  strong!: boolean;
}

export class CreatorSearchResultResponseDto {
  /** Strong matches first. */
  items!: CreatorSearchHitResponseDto[];
}

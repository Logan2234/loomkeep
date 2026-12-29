import {
  StarterCardKind,
  type StarterCardKind as StarterCardKindType,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A work dealt by the starter deck (UX-09). */
export class StarterCardResponseDto {
  /** What kind of work it is, which also says its catalogue. */
  @ApiProperty({ enum: Object.values(StarterCardKind) })
  kind!: StarterCardKindType;

  /** Its id in its catalogue (TMDB, IGDB, Open Library…). */
  sourceId!: string;

  title!: string;

  year!: number | null;

  coverUrl!: string | null;

  /** A book's first author, an album's artist or who makes a podcast, else null. */
  creator!: string | null;
}

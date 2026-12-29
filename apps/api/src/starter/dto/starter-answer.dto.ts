import {
  StarterCardKind,
  type StarterCardKind as StarterCardKindType,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

const STARTER_ANSWERS = ["SEEN", "WANT", "SKIP"] as const;
export type StarterAnswer = (typeof STARTER_ANSWERS)[number];

/** A card of the starter deck, by its catalogue id. */
export class StarterCardBody {
  @ApiProperty({ enum: Object.values(StarterCardKind) })
  @IsIn(Object.values(StarterCardKind))
  kind!: StarterCardKindType;

  @IsString()
  @MaxLength(64)
  sourceId!: string;
}

/**
 * The user's answer to a card: seen (finished, or followed for a podcast), to watch, or not seen (never
 * dealt again).
 */
export class StarterAnswerBody extends StarterCardBody {
  @ApiProperty({ enum: STARTER_ANSWERS })
  @IsIn(STARTER_ANSWERS)
  answer!: StarterAnswer;

  /** Only with SEEN: the work goes in as a favourite too. */
  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

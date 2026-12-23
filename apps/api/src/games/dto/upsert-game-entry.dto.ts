import { ENTRY_NOTES_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { GameSource, GameStatus } from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { IsRating } from "../../common/rating-step.validator";

/** Body for creating/updating a library entry from a catalogue game. */
export class UpsertGameEntryDto {
  @IsIn(Object.values(GameSource))
  source!: GameSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(GameStatus))
  status?: GameStatus;

  @IsOptional()
  @IsRating()
  rating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(ENTRY_NOTES_MAX_LENGTH)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

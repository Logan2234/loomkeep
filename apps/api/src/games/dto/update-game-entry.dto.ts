import {
  ENTRY_NOTES_MAX_LENGTH,
  GAME_PLATFORM_MAX_LENGTH,
  LOAN_PERSON_MAX_LENGTH,
  OWNERSHIP_SOURCE_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import { GameOwnershipStatus, GameStatus } from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { IsRatingStep } from "../../common/rating-step.validator";

/** Body for patching an existing game library entry. */
export class UpdateGameEntryDto {
  @IsOptional()
  @IsIn(Object.values(GameStatus))
  status?: GameStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  @IsRatingStep()
  rating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(ENTRY_NOTES_MAX_LENGTH)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;

  /** Total time played, in minutes. */
  @IsOptional()
  @IsInt()
  @Min(0)
  // Over a century of play: anything above is a typo, and past 2^31 the
  // Int column refused it with a 500.
  @Max(60_000_000)
  playtimeMinutes?: number;

  @IsOptional()
  @IsDateString()
  startedAt?: string | null;

  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;

  @IsOptional()
  @IsIn(Object.values(GameOwnershipStatus))
  ownershipStatus?: GameOwnershipStatus;

  @IsOptional()
  @IsString()
  @MaxLength(OWNERSHIP_SOURCE_MAX_LENGTH)
  ownershipSource?: string | null;

  /** See the entry's `lentOut`; only kept while the copy is PHYSICAL. */
  @IsOptional()
  @IsBoolean()
  lentOut?: boolean;

  /** true: the running loan comes back; false: undoes that (the undo toast). */
  @IsOptional()
  @IsBoolean()
  loanReturned?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(LOAN_PERSON_MAX_LENGTH)
  loanPerson?: string | null;

  /** YYYY-MM-DD, not in the future. */
  @IsOptional()
  @IsDateString({ strict: true })
  loanSince?: string | null;

  /** One of the game's platforms; null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(GAME_PLATFORM_MAX_LENGTH)
  platform?: string | null;

  @IsOptional()
  @IsBoolean()
  releaseAlertsEnabled?: boolean;
}

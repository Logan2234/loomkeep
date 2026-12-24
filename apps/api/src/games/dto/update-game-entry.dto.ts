import { GAME_PLATFORM_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { GameOwnershipStatus, GameStatus } from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { UpdateEntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for patching an existing game library entry. */
export class UpdateGameEntryDto extends UpdateEntryBaseDto {
  @IsOptional()
  @IsIn(Object.values(GameStatus))
  status?: GameStatus;

  /** Total time played, in minutes. */
  @IsOptional()
  @IsInt()
  @Min(0)
  // Over a century of play: anything above is a typo, and past 2^31 the
  // Int column refused it with a 500.
  @Max(60_000_000)
  playtimeMinutes?: number;

  @IsOptional()
  @IsIn(Object.values(GameOwnershipStatus))
  ownershipStatus?: GameOwnershipStatus;

  /** One of the game's platforms; null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(GAME_PLATFORM_MAX_LENGTH)
  platform?: string | null;

  @IsOptional()
  @IsBoolean()
  releaseAlertsEnabled?: boolean;
}

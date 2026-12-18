import {
  ENTRY_NOTES_MAX_LENGTH,
  OWNERSHIP_SOURCE_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import {
  MusicOwnershipStatus,
  MusicSource,
  MusicStatus,
} from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { IsRatingStep } from "../../common/rating-step.validator";

/** Body for creating/updating a library entry from a catalogue album. */
export class UpsertMusicEntryDto {
  @IsIn(Object.values(MusicSource))
  source!: MusicSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(MusicStatus))
  status?: MusicStatus;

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

  /** How the album is owned: a scanned disc arrives owned (MUS-70). */
  @IsOptional()
  @IsIn(Object.values(MusicOwnershipStatus))
  ownershipStatus?: MusicOwnershipStatus;

  /** The disc's format ("CD", "VINYL"…), or a service for a digital copy. */
  @IsOptional()
  @IsString()
  @MaxLength(OWNERSHIP_SOURCE_MAX_LENGTH)
  ownershipSource?: string | null;
}

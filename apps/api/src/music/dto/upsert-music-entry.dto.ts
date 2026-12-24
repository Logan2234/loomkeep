import { OWNERSHIP_SOURCE_MAX_LENGTH } from "@loomkeep/shared/contracts";
import {
  MusicOwnershipStatus,
  MusicSource,
  MusicStatus,
} from "@loomkeep/shared/enums";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for creating/updating a library entry from a catalogue album. */
export class UpsertMusicEntryDto extends EntryBaseDto {
  @IsIn(Object.values(MusicSource))
  source!: MusicSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(MusicStatus))
  status?: MusicStatus;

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

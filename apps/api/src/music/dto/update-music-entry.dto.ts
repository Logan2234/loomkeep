import { MusicOwnershipStatus, MusicStatus } from "@loomkeep/shared/enums";
import { IsBoolean, IsIn, IsOptional } from "class-validator";
import { UpdateEntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for patching an existing music library entry. */
export class UpdateMusicEntryDto extends UpdateEntryBaseDto {
  @IsOptional()
  @IsIn(Object.values(MusicStatus))
  status?: MusicStatus;

  @IsOptional()
  @IsIn(Object.values(MusicOwnershipStatus))
  ownershipStatus?: MusicOwnershipStatus;

  @IsOptional()
  @IsBoolean()
  releaseAlertsEnabled?: boolean;
}

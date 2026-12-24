import { EntryStatus, MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { IsBoolean, IsIn, IsOptional } from "class-validator";
import { UpdateEntryBaseDto } from "../../work/dto/entry-base.dto";

export class UpdateEntryDto extends UpdateEntryBaseDto {
  @IsOptional()
  @IsIn(Object.values(EntryStatus))
  status?: EntryStatus;

  @IsOptional()
  @IsBoolean()
  episodeAlertsMuted?: boolean;

  @IsOptional()
  @IsBoolean()
  movieReleaseAlertsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  rewatching?: boolean;

  @IsOptional()
  @IsIn(Object.values(MediaOwnershipStatus))
  ownershipStatus?: MediaOwnershipStatus;
}

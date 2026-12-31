import { EntryStatus, MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";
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

  /**
   * With `rewatching`: the viewing that prompted the rewatch, its first one.
   * Left out, the rewatch starts now, with nothing seen again yet.
   */
  @IsOptional()
  @IsString()
  rewatchFromWatchId?: string;

  @IsOptional()
  @IsIn(Object.values(MediaOwnershipStatus))
  ownershipStatus?: MediaOwnershipStatus;
}

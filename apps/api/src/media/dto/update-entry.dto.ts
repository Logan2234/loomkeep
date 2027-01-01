import { EntryStatus, MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";
import { UpdateEntryBaseDto } from "../../work/dto/entry-base.dto";

export class UpdateEntryDto extends UpdateEntryBaseDto {
  /** REWATCHING starts a rewatch, as `rewatching` does. */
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

  /**
   * With `rewatching` false, on a series: the rewatch is done, whatever was
   * skipped, and counts. Left out, it is given up and doesn't.
   */
  @IsOptional()
  @IsBoolean()
  rewatchDone?: boolean;

  @IsOptional()
  @IsIn(Object.values(MediaOwnershipStatus))
  ownershipStatus?: MediaOwnershipStatus;
}

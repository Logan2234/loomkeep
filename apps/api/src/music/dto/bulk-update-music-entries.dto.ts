import { MusicOwnershipStatus, MusicStatus } from "@loomkeep/shared/enums";
import { IsIn, IsOptional } from "class-validator";
import { BulkUpdateEntriesBaseBody } from "../../work/dto/bulk-entries.dto";

/** A bulk change: the target, plus exactly one of the actions. */
export class BulkUpdateMusicEntriesBody extends BulkUpdateEntriesBaseBody {
  @IsOptional()
  @IsIn(Object.values(MusicStatus))
  status?: MusicStatus;

  @IsOptional()
  @IsIn(Object.values(MusicOwnershipStatus))
  ownershipStatus?: MusicOwnershipStatus;
}

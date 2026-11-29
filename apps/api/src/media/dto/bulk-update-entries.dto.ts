import { MEDIA_BULK_STATUSES } from "@loomkeep/shared/contracts";
import { MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { IsIn, IsOptional } from "class-validator";
import { BulkUpdateEntriesBaseBody } from "../../work/dto/bulk-entries.dto";

/** A bulk change: the target, plus exactly one of the actions. */
export class BulkUpdateEntriesBody extends BulkUpdateEntriesBaseBody {
  @IsOptional()
  @IsIn(MEDIA_BULK_STATUSES)
  status?: (typeof MEDIA_BULK_STATUSES)[number];

  @IsOptional()
  @IsIn(Object.values(MediaOwnershipStatus))
  ownershipStatus?: MediaOwnershipStatus;
}

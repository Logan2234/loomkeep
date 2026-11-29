import { GameOwnershipStatus, GameStatus } from "@loomkeep/shared/enums";
import { IsIn, IsOptional } from "class-validator";
import { BulkUpdateEntriesBaseBody } from "../../work/dto/bulk-entries.dto";

/** A bulk change: the target, plus exactly one of the actions. */
export class BulkUpdateGameEntriesBody extends BulkUpdateEntriesBaseBody {
  @IsOptional()
  @IsIn(Object.values(GameStatus))
  status?: GameStatus;

  @IsOptional()
  @IsIn(Object.values(GameOwnershipStatus))
  ownershipStatus?: GameOwnershipStatus;
}

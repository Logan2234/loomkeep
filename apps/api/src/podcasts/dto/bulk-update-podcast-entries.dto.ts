import { PodcastStatus } from "@loomkeep/shared/enums";
import { OmitType } from "@nestjs/swagger";
import { IsIn, IsOptional } from "class-validator";
import { BulkUpdateEntriesBaseBody } from "../../work/dto/bulk-entries.dto";

/** A bulk change: the target, plus exactly one of the actions. */
export class BulkUpdatePodcastEntriesBody extends OmitType(
  BulkUpdateEntriesBaseBody,
  ["ownershipSource"] as const,
) {
  @IsOptional()
  @IsIn(Object.values(PodcastStatus))
  status?: PodcastStatus;
}

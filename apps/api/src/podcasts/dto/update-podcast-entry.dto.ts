import { PodcastStatus } from "@loomkeep/shared/enums";
import { IsDateString, IsIn, IsOptional } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for patching an existing podcast library entry. */
export class UpdatePodcastEntryDto extends EntryBaseDto {
  @IsOptional()
  @IsIn(Object.values(PodcastStatus))
  status?: PodcastStatus;

  @IsOptional()
  @IsDateString()
  startedAt?: string | null;

  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;
}

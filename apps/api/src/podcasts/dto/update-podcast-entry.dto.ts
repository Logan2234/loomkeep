import { PodcastStatus } from "@loomkeep/shared/enums";
import { IsBoolean, IsDateString, IsIn, IsOptional } from "class-validator";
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

  /** Tell the user of the episodes out from now on, in their release summary. */
  @IsOptional()
  @IsBoolean()
  episodeAlertsEnabled?: boolean;
}

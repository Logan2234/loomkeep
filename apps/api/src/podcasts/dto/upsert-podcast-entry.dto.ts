import { PodcastSource, PodcastStatus } from "@loomkeep/shared/enums";
import { IsIn, IsOptional, IsString } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for creating/updating a library entry from a catalogue show. */
export class UpsertPodcastEntryDto extends EntryBaseDto {
  @IsIn(Object.values(PodcastSource))
  source!: PodcastSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(PodcastStatus))
  status?: PodcastStatus;
}

import { OmitType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
} from "../../work/dto/list-entries-query.dto";

export class PodcastEntriesQueryDto extends ListEntriesQueryDto {
  @IsOptional()
  @IsString()
  backlog?: string;
}

/** Every filter but the backlog's own: it is what the figure is about. */
export class PodcastBacklogQueryDto extends OmitType(
  ListEntriesQueryDto,
  PAGING_KEYS,
) {}

export class PodcastStatusCountsQueryDto extends OmitType(
  PodcastEntriesQueryDto,
  [...PAGING_KEYS, "status"] as const,
) {}

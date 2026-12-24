import { OmitType } from "@nestjs/swagger";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
} from "../../work/dto/list-entries-query.dto";

export class PodcastStatusCountsQueryDto extends OmitType(ListEntriesQueryDto, [
  ...PAGING_KEYS,
  "status",
] as const) {}

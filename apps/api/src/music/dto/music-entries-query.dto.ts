import { OmitType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
  ToQueryArray,
} from "../../work/dto/list-entries-query.dto";

export class MusicEntriesQueryDto extends ListEntriesQueryDto {
  @IsOptional()
  @ToQueryArray()
  @IsString({ each: true })
  type?: string[];
}

export class MusicPileQueryDto extends OmitType(
  MusicEntriesQueryDto,
  PAGING_KEYS,
) {}

export class MusicStatusCountsQueryDto extends OmitType(MusicPileQueryDto, [
  "status",
] as const) {}

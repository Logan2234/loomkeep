import { OmitType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
  ToQueryArray,
} from "../../work/dto/list-entries-query.dto";

export class MediaEntriesQueryDto extends ListEntriesQueryDto {
  @IsOptional()
  @ToQueryArray()
  @IsString({ each: true })
  type?: string[];

  @IsOptional()
  @IsString()
  services?: string;
}

export class MediaPileQueryDto extends OmitType(
  MediaEntriesQueryDto,
  PAGING_KEYS,
) {}

export class MediaStatusCountsQueryDto extends OmitType(MediaPileQueryDto, [
  "status",
] as const) {}

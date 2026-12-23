import { OmitType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
  ToQueryArray,
} from "../../work/dto/list-entries-query.dto";

export class GameEntriesQueryDto extends ListEntriesQueryDto {
  @IsOptional()
  @ToQueryArray()
  @IsString({ each: true })
  platform?: string[];
}

export class GamePileQueryDto extends OmitType(
  GameEntriesQueryDto,
  PAGING_KEYS,
) {}

export class GameStatusCountsQueryDto extends OmitType(GamePileQueryDto, [
  "status",
] as const) {}

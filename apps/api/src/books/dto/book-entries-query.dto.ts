import { OmitType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import {
  ListEntriesQueryDto,
  PAGING_KEYS,
} from "../../work/dto/list-entries-query.dto";

export class BookEntriesQueryDto extends ListEntriesQueryDto {
  @IsOptional()
  @IsString()
  free?: string;
}

export class BookPileQueryDto extends OmitType(
  BookEntriesQueryDto,
  PAGING_KEYS,
) {}

export class BookStatusCountsQueryDto extends OmitType(BookPileQueryDto, [
  "status",
] as const) {}

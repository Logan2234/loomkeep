import { MAX_REFERENCE_PAGE_COUNT } from "@loomkeep/shared/contracts";
import { BookSource, BookStatus } from "@loomkeep/shared/enums";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for creating/updating a library entry from a catalogue book. */
export class UpsertBookEntryDto extends EntryBaseDto {
  @IsIn(Object.values(BookSource))
  source!: BookSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(BookStatus))
  status?: BookStatus;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  editionKey?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_REFERENCE_PAGE_COUNT)
  referencePageCount?: number | null;
}

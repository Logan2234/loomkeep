import {
  MAX_PAGE_NUMBER,
  MAX_REFERENCE_PAGE_COUNT,
} from "@loomkeep/shared/contracts";
import { BookOwnershipStatus, BookStatus } from "@loomkeep/shared/enums";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { UpdateEntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for patching an existing book library entry. */
export class UpdateBookEntryDto extends UpdateEntryBaseDto {
  @IsOptional()
  @IsIn(Object.values(BookStatus))
  status?: BookStatus;

  /** Current reading position, in pages; no further than the edition's page count. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PAGE_NUMBER)
  currentPage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  editionKey?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_REFERENCE_PAGE_COUNT)
  referencePageCount?: number | null;

  @IsOptional()
  @IsIn(Object.values(BookOwnershipStatus))
  ownershipStatus?: BookOwnershipStatus;
}
